import { Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Acceso, ContratoGimnasio, Gimnasio, Lector, PlanPlataforma, Suscripcion,
} from '../entities';
import { FiltroHistorialDto } from './access.dto';
import { clasificar, pagoDelGimnasio, pagoPorVisita } from '../common/tarifas';
import { HOY_SQL, MES_SQL, diaLocalSql, mesLocalSql } from '../common/fechas';

/** Minutos que se queda en promedio un socio; sirve para estimar quien sigue dentro. */
export const ESTANCIA_MINUTOS = 90;

/**
 * Cuantas veces salio el socio. Una salida puede cerrar varias entradas a
 * la vez (todas llevan la misma hora_salida), por eso se cuentan las horas
 * de salida distintas y no las filas.
 */
function contarSalidas(entradas: { horaSalida: Date | null }[]): number {
  return new Set(entradas.filter((a) => a.horaSalida).map((a) => new Date(a.horaSalida!).getTime())).size;
}

/** Salidas que puede registrar un socio en un dia. */
export const MAX_SALIDAS_DIA = 2;

/**
 * Prueba gratis (una sola para todos los usuarios nuevos):
 * 10 dias para usar la app y, dentro de esos 10, hasta 2 dias distintos
 * con entrada a gimnasios (pueden ser cualquier dia, no tienen que ser seguidos).
 * El limite de entradas se revisa aqui en el servidor para que no se pueda
 * brincar desde la app.
 */
export const DIAS_PRUEBA = 10;
export const DIAS_ENTRADA_PRUEBA = 2;

export interface DatosPrueba {
  /** 'completa' mientras la prueba siga vigente; null si no tiene o ya vencio. */
  tipo: 'completa' | null;
  diasRestantes: number;
  diasEntradaUsados: number;
  diasEntradaRestantes: number;
}

interface Respuesta {
  permitido: boolean;
  motivo?: string;
  cliente?: string;
  gimnasio?: string;
  plan?: string;
  visitasRestantesHoy?: number;
  /** Dias que le quedan al socio este mes (null = sin limite). */
  diasRestantesMes?: number | null;
  /** true si ya habia entrado y salido hoy de este gimnasio y volvio a entrar. */
  reingreso?: boolean;
  /** Lo que se le cobra al socio por esta entrada (reingreso = 50%). */
  montoCobrado?: number;
  /** Hora en que se registro la salida. */
  horaSalida?: Date;
}

/** Plan con el que entra el socio: su suscripcion o su prueba de visita. */
interface PlanDelSocio {
  nombre: string;
  nivel: number;
  visitasPorMes: number | null;
  prueba: boolean;
  /** Solo en la prueba: dias de entrada que le quedan. */
  diasEntradaRestantes?: number;
}

@Injectable()
export class AccessService {
  constructor(
    @InjectRepository(Acceso) private accesos: Repository<Acceso>,
    @InjectRepository(Lector) private lectores: Repository<Lector>,
    @InjectRepository(Suscripcion) private suscripciones: Repository<Suscripcion>,
    @InjectRepository(PlanPlataforma) private planes: Repository<PlanPlataforma>,
    @InjectRepository(Gimnasio) private gimnasios: Repository<Gimnasio>,
    @InjectRepository(ContratoGimnasio) private contratos: Repository<ContratoGimnasio>,
  ) {}

  private async registrar(
    idGimnasio: number,
    idLector: number,
    codigo: string,
    resultado: 'permitido' | 'denegado' | 'reingreso',
    motivo?: string,
    idCliente?: number,
    pago?: number,
  ) {
    await this.accesos.save(
      this.accesos.create({
        idGimnasio,
        idLector,
        idCliente: idCliente ?? null,
        codigoLeido: codigo,
        resultado,
        motivo: motivo ?? null,
        pagoGimnasio: pago ?? null,
      }),
    );
  }

  /** Prueba del socio: dias que le quedan y cuantos dias de entrada lleva. */
  async pruebaDe(idCliente: number): Promise<DatosPrueba> {
    const nada: DatosPrueba = { tipo: null, diasRestantes: 0, diasEntradaUsados: 0, diasEntradaRestantes: 0 };
    const [u] = await this.accesos.manager.query(
      'SELECT prueba_tipo AS tipo, prueba_inicio AS inicio FROM usuarios WHERE id = ?',
      [idCliente],
    );
    if (!u?.tipo || !u?.inicio) return nada;
    const fin = new Date(u.inicio).getTime() + DIAS_PRUEBA * 86400000;
    const restante = fin - Date.now();
    if (restante <= 0) return nada;
    // Dias distintos (hora de Mexico) con entrada desde que empezo la prueba.
    // Un reingreso el mismo dia no cuenta como otro dia.
    const [r] = await this.accesos.manager.query(
      `SELECT COUNT(DISTINCT ${diaLocalSql('registrado_en')}) AS dias FROM accesos
       WHERE id_cliente = ? AND resultado = 'permitido' AND registrado_en >= ?`,
      [idCliente, u.inicio],
    );
    const usados = Number(r?.dias || 0);
    return {
      tipo: 'completa',
      diasRestantes: Math.ceil(restante / 86400000),
      diasEntradaUsados: usados,
      diasEntradaRestantes: Math.max(0, DIAS_ENTRADA_PRUEBA - usados),
    };
  }

  /**
   * Con que plan entra el socio. Primero su suscripcion; si no tiene, su
   * prueba gratis (entra como Plus, maximo 2 dias de entrada).
   */
  private async planDelSocio(idCliente: number): Promise<PlanDelSocio | { motivo: string }> {
    const hoy = new Date().toISOString().slice(0, 10);
    const suscripcion = await this.suscripciones
      .createQueryBuilder('s')
      .where('s.id_cliente = :c', { c: idCliente })
      .andWhere("s.situacion = 'activa'")
      .andWhere('s.fecha_fin >= :hoy', { hoy })
      .orderBy('s.fecha_fin', 'DESC')
      .getOne();
    if (suscripcion) {
      const plan = await this.planes.findOne({ where: { id: suscripcion.idPlan } });
      return { nombre: plan.nombre, nivel: plan.nivel, visitasPorMes: plan.visitasPorMes || null, prueba: false };
    }

    const prueba = await this.pruebaDe(idCliente);
    if (prueba.tipo) {
      return { nombre: 'Prueba', nivel: 2, visitasPorMes: null, prueba: true, diasEntradaRestantes: prueba.diasEntradaRestantes };
    }
    return { motivo: 'Sin suscripcion vigente' };
  }

  /** Revisa que el codigo sea de una pantalla activa y que no haya vencido. */
  private async pantallaDe(codigo: string) {
    const pantalla = await this.lectores.findOne({ where: { codigoActual: codigo } });
    if (!pantalla || !pantalla.activo) {
      return { error: 'Ese codigo no es de ninguna pantalla de acceso' } as const;
    }
    if (!pantalla.codigoVenceEn || pantalla.codigoVenceEn < new Date()) {
      return { pantalla, error: 'El codigo ya vencio, vuelve a escanear la pantalla' } as const;
    }
    return { pantalla } as const;
  }

  private async nombres(idCliente: number, idGimnasio: number) {
    const gimnasio = await this.gimnasios.findOne({ where: { id: idGimnasio } });
    const [cliente] = await this.accesos.manager.query('SELECT nombre FROM usuarios WHERE id = ?', [idCliente]);
    return { cliente: cliente?.nombre, gimnasio: gimnasio?.nombre };
  }

  /** Entradas de hoy del socio (primera entrada y reingresos), de la mas nueva a la mas vieja. */
  private entradasDeHoy(idCliente: number) {
    return this.accesos
      .createQueryBuilder('a')
      .where('a.id_cliente = :c', { c: idCliente })
      .andWhere("a.resultado IN ('permitido','reingreso')")
      .andWhere(`${diaLocalSql('a.registrado_en')} = ${HOY_SQL}`)
      .orderBy('a.registrado_en', 'DESC')
      .addOrderBy('a.id', 'DESC')
      .getMany();
  }

  /**
   * Entrada del socio. La app movil escanea el QR que muestra la pantalla
   * de la entrada y manda ese codigo aqui junto con su sesion.
   * Todo intento queda en la bitacora, se permita o no.
   */
  async entrar(idCliente: number, codigoLeido: string): Promise<Respuesta> {
    const codigo = codigoLeido.trim();

    // 1. El codigo tiene que ser de una pantalla real y no estar vencido
    const p = await this.pantallaDe(codigo);
    if (!p.pantalla) return { permitido: false, motivo: p.error };
    const pantalla = p.pantalla;
    const gym = pantalla.idGimnasio;
    if (p.error) {
      await this.registrar(gym, pantalla.id, codigo, 'denegado', 'El codigo de la pantalla ya vencio', idCliente);
      return { permitido: false, motivo: p.error };
    }

    // 2. Suscripcion vigente o prueba de visita
    const plan = await this.planDelSocio(idCliente);
    if ('motivo' in plan) {
      await this.registrar(gym, pantalla.id, codigo, 'denegado', plan.motivo, idCliente);
      return { permitido: false, motivo: plan.motivo };
    }

    // 3. El gimnasio debe seguir afiliado
    const afiliado = await this.contratos.findOne({
      where: { idGimnasio: gym, situacion: 'vigente' },
    });
    if (!afiliado) {
      await this.registrar(gym, pantalla.id, codigo, 'denegado',
        'Este gimnasio ya no esta afiliado', idCliente);
      return { permitido: false, motivo: 'Este gimnasio ya no esta afiliado', plan: plan.nombre };
    }

    // 4. El plan tiene que incluir este gimnasio:
    //    Esencial -> gimnasios Bajo
    //    Plus     -> Bajo y Medio/Alto
    const clase = await clasificar(this.accesos.manager, gym);
    if (plan.nivel < clase.nivel) {
      const motivo = `Tu plan ${plan.nombre} no incluye gimnasios ${clase.clase}`;
      await this.registrar(gym, pantalla.id, codigo, 'denegado', motivo, idCliente);
      return { permitido: false, motivo, plan: plan.nombre };
    }

    const diasUsados = await this.diasUsadosDelMes(idCliente);
    const diasRestantesMes = plan.visitasPorMes
      ? Math.max(0, plan.visitasPorMes - diasUsados)
      : null;
    const pagoCompleto = pagoPorVisita(afiliado.precioPorVisita, clase.tope);

    // 5. Un gimnasio por dia.
    //    - Si hoy ya entro a OTRO gimnasio, se le niega.
    //    - Si sigue dentro (no registro salida), primero tiene que salir.
    //    - Si ya entro y salio de ESTE gimnasio, es reingreso: no gasta otro
    //      dia y se cobra el 50% del precio por visita.
    const hoyEntradas = await this.entradasDeHoy(idCliente);
    if (hoyEntradas.length) {
      const otraEntrada = hoyEntradas.find((a) => a.idGimnasio !== gym);
      if (otraEntrada) {
        const otro = await this.gimnasios.findOne({ where: { id: otraEntrada.idGimnasio } });
        const motivo = `Hoy ya usaste tu dia en ${otro?.nombre || 'otro gimnasio'}`;
        await this.registrar(gym, pantalla.id, codigo, 'denegado', motivo, idCliente);
        return { permitido: false, motivo, plan: plan.nombre };
      }

      if (hoyEntradas.some((a) => !a.horaSalida)) {
        const motivo = 'Ya estas dentro, registra tu salida antes de volver a entrar';
        await this.registrar(gym, pantalla.id, codigo, 'denegado', motivo, idCliente);
        return { permitido: false, motivo, plan: plan.nombre };
      }

      // Maximo 2 salidas al dia: despues ya no puede volver a entrar hasta
      // manana (el dia se cuenta en hora de Mexico).
      const salidas = contarSalidas(hoyEntradas);
      if (salidas >= MAX_SALIDAS_DIA) {
        const motivo = `Llegaste al límite de ${MAX_SALIDAS_DIA} salidas hoy. Puedes entrar mañana.`;
        await this.registrar(gym, pantalla.id, codigo, 'denegado', motivo, idCliente);
        return { permitido: false, motivo, plan: plan.nombre };
      }

      const mitad = Math.round(pagoCompleto * 50) / 100;
      await this.registrar(gym, pantalla.id, codigo, 'reingreso', null, idCliente, mitad);
      return {
        permitido: true,
        reingreso: true,
        montoCobrado: mitad,
        ...(await this.nombres(idCliente, gym)),
        plan: plan.nombre,
        visitasRestantesHoy: 1,
        diasRestantesMes,
      };
    }

    // 6a. Prueba gratis: maximo 2 dias distintos con entrada.
    if (plan.prueba && !plan.diasEntradaRestantes) {
      const motivo = `Ya usaste tus ${DIAS_ENTRADA_PRUEBA} días de entrada de la prueba gratis. Contrata un plan para seguir entrando.`;
      await this.registrar(gym, pantalla.id, codigo, 'denegado', motivo, idCliente);
      return { permitido: false, motivo, plan: plan.nombre };
    }

    // 6b. Dias del mes segun el plan (Esencial 15, Plus 30)
    if (plan.visitasPorMes && diasUsados >= plan.visitasPorMes) {
      const motivo = `Ya usaste tus ${plan.visitasPorMes} dias del mes`;
      await this.registrar(gym, pantalla.id, codigo, 'denegado', motivo, idCliente);
      return { permitido: false, motivo, plan: plan.nombre };
    }

    // 7. Pase. Se guarda lo que vale esta visita para el gimnasio: su precio
    //    sin pasar el tope de su categoria. Al cierre del mes se revisa que
    //    el socio no pase su fondo.
    await this.registrar(gym, pantalla.id, codigo, 'permitido', null, idCliente, pagoCompleto);

    return {
      permitido: true,
      reingreso: false,
      montoCobrado: pagoCompleto,
      ...(await this.nombres(idCliente, gym)),
      plan: plan.nombre,
      // 1 = puede salir y volver a entrar hoy a este mismo gimnasio
      visitasRestantesHoy: 1,
      diasRestantesMes: diasRestantesMes === null ? null : diasRestantesMes - 1,
    };
  }

  /** Cuantas salidas lleva hoy el socio. */
  async salidasHoy(idCliente: number): Promise<number> {
    return contarSalidas(await this.entradasDeHoy(idCliente));
  }

  /** Si el socio esta dentro de un gimnasio ahora (entrada de hoy sin salida). */
  async visitaActiva(idCliente: number) {
    const abierta = (await this.entradasDeHoy(idCliente)).find((a) => !a.horaSalida);
    if (!abierta) return { activa: false };
    const gimnasio = await this.gimnasios.findOne({ where: { id: abierta.idGimnasio } });
    return {
      activa: true,
      idGimnasio: abierta.idGimnasio,
      gimnasio: gimnasio?.nombre,
      horaEntrada: abierta.registradoEn,
      reingreso: abierta.resultado === 'reingreso',
    };
  }

  /**
   * Salida del socio. Escanea el mismo QR de la pantalla. Se cierra su
   * ultima entrada de hoy en ese gimnasio.
   */
  async salir(idCliente: number, codigoLeido: string): Promise<Respuesta> {
    const codigo = codigoLeido.trim();
    const p = await this.pantallaDe(codigo);
    if (!p.pantalla) return { permitido: false, motivo: p.error };
    if (p.error) return { permitido: false, motivo: p.error };
    const gym = p.pantalla.idGimnasio;

    const abierta = (await this.entradasDeHoy(idCliente)).find(
      (a) => a.idGimnasio === gym && !a.horaSalida,
    );
    const plan = await this.planDelSocio(idCliente);
    const nombrePlan = 'motivo' in plan ? undefined : plan.nombre;

    if (!abierta) {
      return {
        permitido: false,
        motivo: 'No tienes una entrada abierta hoy en este gimnasio',
        plan: nombrePlan,
      };
    }

    // Se cierran TODAS las entradas abiertas de hoy en este gimnasio, no
    // solo la ultima: antes de existir la salida se guardaban reingresos sin
    // cerrar y quedaban varias abiertas (por eso salian salidas seguidas sin
    // entrada y "ya estas dentro" despues de salir).
    // El "hora_salida IS NULL" tambien evita doble salida si escanea dos veces.
    // NOW() de la base, igual que registrado_en, para que las horas cuadren.
    const r = await this.accesos.manager.query(
      `UPDATE accesos SET hora_salida = NOW()
       WHERE id_cliente = ? AND id_gimnasio = ? AND resultado IN ('permitido','reingreso')
         AND hora_salida IS NULL AND ${diaLocalSql('registrado_en')} = ${HOY_SQL}`,
      [idCliente, gym],
    );
    if (!r.affectedRows) {
      return { permitido: false, motivo: 'No tienes una entrada abierta hoy en este gimnasio', plan: nombrePlan };
    }
    const cerrada = await this.accesos.findOne({ where: { id: abierta.id } });

    let diasRestantesMes: number | null = null;
    if (!('motivo' in plan) && plan.visitasPorMes) {
      diasRestantesMes = Math.max(0, plan.visitasPorMes - (await this.diasUsadosDelMes(idCliente)));
    }

    return {
      permitido: true,
      motivo: 'Salida registrada',
      ...(await this.nombres(idCliente, gym)),
      plan: nombrePlan,
      diasRestantesMes,
      horaSalida: cerrada?.horaSalida,
    };
  }

  /** Dias distintos del mes en que el socio entro a algun gimnasio. */
  private async diasUsadosDelMes(idCliente: number): Promise<number> {
    const [fila] = await this.accesos.manager.query(
      `SELECT COUNT(DISTINCT ${diaLocalSql('registrado_en')}) AS dias
       FROM accesos
       WHERE id_cliente = ? AND resultado = 'permitido'
         AND ${mesLocalSql('registrado_en')} = ${MES_SQL}`,
      [idCliente],
    );
    return Number(fila?.dias || 0);
  }

  /** Cifras y grafica del dashboard. */
  async resumen(idGimnasio: number) {
    const gimnasio = await this.gimnasios.findOne({ where: { id: idGimnasio } });
    const afiliacion = await this.contratos.findOne({
      where: { idGimnasio, situacion: 'vigente' },
    });

    const [conteos] = await this.accesos.manager.query(
      `SELECT
         SUM(resultado='permitido' AND ${diaLocalSql('registrado_en')} = ${HOY_SQL})              AS accesos_hoy,
         SUM(resultado='denegado'  AND ${diaLocalSql('registrado_en')} = ${HOY_SQL})              AS denegados_hoy,
         SUM(resultado='permitido' AND ${mesLocalSql('registrado_en')} = ${MES_SQL})                              AS accesos_mes,
         COUNT(DISTINCT CASE WHEN resultado='permitido'
               AND ${mesLocalSql('registrado_en')} = ${MES_SQL} THEN id_cliente END)        AS clientes_mes
       FROM accesos WHERE id_gimnasio = ?`,
      [idGimnasio],
    );

    const porHora = await this.accesos.manager.query(
      `SELECT HOUR(registrado_en) AS hora, COUNT(*) AS visitas
       FROM accesos
       WHERE id_gimnasio = ? AND resultado='permitido' AND ${diaLocalSql('registrado_en')} = ${HOY_SQL}
       GROUP BY HOUR(registrado_en) ORDER BY hora`,
      [idGimnasio],
    );

    const ultimos = await this.accesos.manager.query(
      `SELECT a.id, a.registrado_en, a.resultado, a.motivo, a.codigo_leido,
              u.nombre AS cliente, l.numero_serie AS lector
       FROM accesos a
       LEFT JOIN usuarios u ON u.id = a.id_cliente
       LEFT JOIN lectores l ON l.id = a.id_lector
       WHERE a.id_gimnasio = ?
       ORDER BY a.registrado_en DESC LIMIT 8`,
      [idGimnasio],
    );

    const lectores = await this.lectores.find({ where: { idGimnasio } });

    const accesosMes = Number(conteos.accesos_mes || 0);
    const hoy = new Date();
    const precio = afiliacion ? afiliacion.precioPorVisita : null;
    const clase = await clasificar(this.accesos.manager, idGimnasio);
    const ganancia = await pagoDelGimnasio(
      this.accesos.manager, idGimnasio, hoy.getFullYear(), hoy.getMonth() + 1,
    );

    return {
      gimnasio: { id: gimnasio.id, nombre: gimnasio.nombre, situacion: gimnasio.situacion },
      accesosHoy: Number(conteos.accesos_hoy || 0),
      denegadosHoy: Number(conteos.denegados_hoy || 0),
      accesosMes,
      clientesMes: Number(conteos.clientes_mes || 0),
      // Lo que Gymred le debe al gimnasio por las visitas del mes.
      ingresoEstimadoMes: ganancia.montoNeto,
      pagoPorVisita: pagoPorVisita(precio, clase.tope),
      precioPorVisita: precio,
      clase: clase.clase,
      sociosNuevosMes: ganancia.sociosNuevos,
      porHora: porHora.map((r: any) => ({ hora: Number(r.hora), visitas: Number(r.visitas) })),
      ultimosAccesos: ultimos,
      lectores: lectores.map((l) => ({
        numeroSerie: l.numeroSerie,
        ubicacion: l.ubicacion,
        activo: l.activo,
        ultimaConexion: l.ultimaConexion,
      })),
    };
  }

  /**
   * Ocupacion y aforo. "Dentro ahora" son las entradas de hoy sin salida.
   * Si alguien no registro su salida, deja de contar despues de
   * ESTANCIA_MINUTOS x 2 minutos.
   */
  async ocupacion(idGimnasio: number) {
    const gimnasio = await this.gimnasios.findOne({ where: { id: idGimnasio } });

    const [ahora] = await this.accesos.manager.query(
      `SELECT COUNT(DISTINCT id_cliente) AS dentro FROM accesos
       WHERE id_gimnasio = ? AND resultado IN ('permitido','reingreso')
         AND hora_salida IS NULL
         AND registrado_en >= DATE_SUB(NOW(), INTERVAL ? MINUTE)`,
      [idGimnasio, ESTANCIA_MINUTOS * 2],
    );

    // Promedio de entradas por hora del mismo dia de la semana, ultimas 8 semanas.
    const porHora = await this.accesos.manager.query(
      `SELECT HOUR(registrado_en) AS hora,
              COUNT(*) / COUNT(DISTINCT DATE(registrado_en)) AS promedio
       FROM accesos
       WHERE id_gimnasio = ? AND resultado = 'permitido'
         AND DAYOFWEEK(registrado_en) = DAYOFWEEK(CURDATE())
         AND registrado_en >= DATE_SUB(CURDATE(), INTERVAL 56 DAY)
       GROUP BY HOUR(registrado_en) ORDER BY hora`,
      [idGimnasio],
    );

    const [hoy] = await this.accesos.manager.query(
      `SELECT COUNT(*) AS entradas FROM accesos
       WHERE id_gimnasio = ? AND resultado = 'permitido' AND ${diaLocalSql('registrado_en')} = ${HOY_SQL}`,
      [idGimnasio],
    );

    const capacidad = gimnasio?.capacidadMaxima || null;
    const dentro = Number(ahora.dentro || 0);
    const porcentaje = capacidad ? Math.min(100, Math.round((dentro / capacidad) * 100)) : null;
    const horas = porHora.map((r: any) => ({ hora: Number(r.hora), promedio: Number(Number(r.promedio).toFixed(1)) }));
    const pico = horas.reduce((a: any, b: any) => (!a || b.promedio > a.promedio ? b : a), null);

    return {
      capacidadMaxima: capacidad,
      dentroAhora: dentro,
      porcentaje,
      nivel: porcentaje === null ? 'sin_dato' : porcentaje < 40 ? 'tranquilo' : porcentaje < 75 ? 'moderado' : 'lleno',
      estanciaMinutos: ESTANCIA_MINUTOS,
      entradasHoy: Number(hoy.entradas || 0),
      horaPico: pico ? pico.hora : null,
      porHora: horas,
    };
  }

  async guardarCapacidad(idGimnasio: number, capacidad: number) {
    await this.gimnasios.update({ id: idGimnasio }, { capacidadMaxima: capacidad });
    return this.ocupacion(idGimnasio);
  }

  /** Historial con filtros y paginacion. */
  async historial(idGimnasio: number, f: FiltroHistorialDto) {
    const pagina = Number(f.pagina) > 0 ? Number(f.pagina) : 1;
    const porPagina = Number(f.porPagina) > 0 ? Math.min(Number(f.porPagina), 100) : 15;

    const qb = this.accesos
      .createQueryBuilder('a')
      .leftJoin('a.cliente', 'u')
      .select([
        'a.id AS id',
        'a.registrado_en AS registradoEn',
        'a.resultado AS resultado',
        'a.motivo AS motivo',
        'a.codigo_leido AS codigoLeido',
        'u.nombre AS cliente',
      ])
      .where('a.id_gimnasio = :g', { g: idGimnasio });

    if (f.desde) qb.andWhere('DATE(a.registrado_en) >= :desde', { desde: f.desde });
    if (f.hasta) qb.andWhere('DATE(a.registrado_en) <= :hasta', { hasta: f.hasta });
    if (f.resultado) qb.andWhere('a.resultado = :r', { r: f.resultado });
    if (f.buscar) qb.andWhere('(u.nombre LIKE :b OR a.codigo_leido LIKE :b)', { b: `%${f.buscar}%` });

    const total = await qb.getCount();
    const filas = await qb
      .orderBy('a.registrado_en', 'DESC')
      .limit(porPagina)
      .offset((pagina - 1) * porPagina)
      .getRawMany();

    return {
      total,
      pagina,
      porPagina,
      paginas: Math.max(1, Math.ceil(total / porPagina)),
      filas,
    };
  }

  /** Pantalla de reportes. */
  async reportes(idGimnasio: number, meses = 6) {
    const porMes = await this.accesos.manager.query(
      `SELECT DATE_FORMAT(registrado_en,'%Y-%m') AS periodo,
              SUM(resultado='permitido') AS permitidos,
              SUM(resultado='denegado')  AS denegados
       FROM accesos
       WHERE id_gimnasio = ? AND registrado_en >= DATE_SUB(CURDATE(), INTERVAL ? MONTH)
       GROUP BY periodo ORDER BY periodo`,
      [idGimnasio, meses],
    );

    const porDiaSemana = await this.accesos.manager.query(
      `SELECT DAYOFWEEK(registrado_en) AS dia, COUNT(*) AS visitas
       FROM accesos
       WHERE id_gimnasio = ? AND resultado='permitido'
         AND registrado_en >= DATE_SUB(CURDATE(), INTERVAL 60 DAY)
       GROUP BY dia ORDER BY dia`,
      [idGimnasio],
    );

    const topClientes = await this.accesos.manager.query(
      `SELECT u.nombre AS cliente, COUNT(*) AS visitas
       FROM accesos a JOIN usuarios u ON u.id = a.id_cliente
       WHERE a.id_gimnasio = ? AND a.resultado='permitido'
         AND a.registrado_en >= DATE_SUB(CURDATE(), INTERVAL 60 DAY)
       GROUP BY u.id, u.nombre ORDER BY visitas DESC LIMIT 5`,
      [idGimnasio],
    );

    const motivos = await this.accesos.manager.query(
      `SELECT motivo, COUNT(*) AS veces
       FROM accesos
       WHERE id_gimnasio = ? AND resultado='denegado' AND motivo IS NOT NULL
         AND registrado_en >= DATE_SUB(CURDATE(), INTERVAL 60 DAY)
       GROUP BY motivo ORDER BY veces DESC`,
      [idGimnasio],
    );

    const nombres = ['', 'Domingo', 'Lunes', 'Martes', 'Miercoles', 'Jueves', 'Viernes', 'Sabado'];

    return {
      porMes: porMes.map((r: any) => ({
        periodo: r.periodo,
        permitidos: Number(r.permitidos),
        denegados: Number(r.denegados),
      })),
      porDiaSemana: porDiaSemana.map((r: any) => ({
        dia: nombres[Number(r.dia)],
        visitas: Number(r.visitas),
      })),
      topClientes: topClientes.map((r: any) => ({ cliente: r.cliente, visitas: Number(r.visitas) })),
      motivosDenegacion: motivos.map((r: any) => ({ motivo: r.motivo, veces: Number(r.veces) })),
    };
  }
}
