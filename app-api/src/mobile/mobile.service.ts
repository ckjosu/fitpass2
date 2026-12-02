import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Gimnasio, Pago, PlanPlataforma, Resena, Suscripcion } from '../entities';
import { ContratarPlanDto, PruebaDto, ResenaDto } from './mobile.dto';
import { AccessService, DIAS_ENTRADA_PRUEBA, DIAS_PRUEBA } from '../access/access.service';
import { clasificar } from '../common/tarifas';
import { HOY_SQL, MES_SQL, diaLocalSql, mesLocalSql } from '../common/fechas';
import { InventoryService } from '../inventory/inventory.service';

/** 'bajo' -> 1, 'medio/alto' -> 2; cualquier otro valor -> null. */
function nivelDeCategoria(c?: string): number | null {
  const v = (c || '').toLowerCase().replace(/[\s_-]/g, '/');
  if (v === 'bajo') return 1;
  if (v === 'medio/alto' || v === 'medio' || v === 'alto') return 2;
  return null;
}

@Injectable()
export class MobileService {
  constructor(
    @InjectRepository(PlanPlataforma) private planes: Repository<PlanPlataforma>,
    @InjectRepository(Suscripcion) private suscripciones: Repository<Suscripcion>,
    @InjectRepository(Pago) private pagos: Repository<Pago>,
    @InjectRepository(Resena) private resenas: Repository<Resena>,
    @InjectRepository(Gimnasio) private gimnasiosRepo: Repository<Gimnasio>,
    private dataSource: DataSource,
    private accesos: AccessService,
    private inventario_: InventoryService,
  ) {}

  planesDisponibles() {
    return this.planes.find({ where: { activo: true }, order: { precioMensual: 'ASC' } });
  }

  /** Catalogo de gimnasios afiliados, opcionalmente ordenado por cercania. */
  async gimnasios(f: { buscar?: string; categoria?: string; lat?: number; lng?: number }) {
    const params: any[] = [];
    let distancia = 'NULL';
    if (f.lat !== undefined && f.lng !== undefined) {
      // Distancia aproximada en km (suficiente para ordenar el listado).
      distancia = `ROUND(111.045 * SQRT(POW(g.latitud - ?, 2) + POW((g.longitud - ?) * COS(RADIANS(?)), 2)), 2)`;
      params.push(f.lat, f.lng, f.lat);
    }

    let sql = `
      SELECT g.id, g.nombre, g.descripcion, g.calle, g.colonia, g.ciudad, g.categoria,
             g.latitud, g.longitud,
             ${distancia} AS distancia_km,
             (SELECT url FROM fotos_gimnasio f WHERE f.id_gimnasio = g.id
              ORDER BY f.portada DESC, f.orden ASC LIMIT 1) AS foto,
             ROUND(COALESCE((SELECT AVG(calificacion) FROM resenas r WHERE r.id_gimnasio = g.id), 0), 1) AS calificacion
      FROM gimnasios g
      JOIN contratos_gimnasio c ON c.id_gimnasio = g.id AND c.situacion = 'vigente'
      WHERE g.situacion = 'activo'`;

    if (f.buscar) {
      sql += ` AND (g.nombre LIKE ? OR g.colonia LIKE ? OR g.ciudad LIKE ?)`;
      params.push(`%${f.buscar}%`, `%${f.buscar}%`, `%${f.buscar}%`);
    }
    // categoria puede ser el tipo de lugar (gimnasio, crossfit...) o la
    // clase: 'bajo' o 'medio/alto'. La clase se filtra despues de clasificar.
    const filtroNivel = nivelDeCategoria(f.categoria);
    if (f.categoria && !filtroNivel) {
      sql += ` AND g.categoria = ?`;
      params.push(f.categoria);
    }
    sql += f.lat !== undefined ? ` ORDER BY distancia_km IS NULL, distancia_km ASC` : ` ORDER BY g.nombre ASC`;

    // Cada gimnasio lleva su clase (Esencial o Plus) para que la app sepa
    // si el plan del socio lo incluye: plan.nivel >= nivel del gimnasio.
    const filas = await this.dataSource.query(sql, params);
    for (const g of filas) {
      const c = await clasificar(this.dataSource.manager, g.id);
      g.clase = c.clase;
      g.nivel = c.nivel;
      g.tipo = c.nivel >= 2 ? 'medio/alto' : 'bajo';
    }
    return filtroNivel ? filas.filter((g: any) => g.nivel === filtroNivel) : filas;
  }

  async gimnasio(id: number) {
    const gimnasio = await this.gimnasiosRepo.findOne({
      where: { id },
      relations: ['horarios', 'fotos', 'servicios', 'amenidades'],
    });
    if (!gimnasio) throw new NotFoundException('Ese gimnasio no existe');

    const resenas = await this.dataSource.query(
      `SELECT r.calificacion, r.comentario, r.creado_en, u.nombre AS cliente,
              r.respuesta, r.respondido_en
       FROM resenas r JOIN usuarios u ON u.id = r.id_cliente
       WHERE r.id_gimnasio = ? ORDER BY r.creado_en DESC LIMIT 10`,
      [id],
    );
    const [prom] = await this.dataSource.query(
      `SELECT ROUND(COALESCE(AVG(calificacion),0),1) AS calificacion, COUNT(*) AS total
       FROM resenas WHERE id_gimnasio = ?`,
      [id],
    );

    const c = await clasificar(this.dataSource.manager, id);
    const o = await this.accesos.ocupacion(id);
    const clases = await this.dataSource.query(
      `SELECT c.id, c.nombre, c.instructor, c.descripcion, c.duracion_min AS duracionMin, c.cupo,
              GROUP_CONCAT(CONCAT(h.dia_semana, ' ', TIME_FORMAT(h.hora_inicio, '%H:%i'))
                           ORDER BY h.dia_semana, h.hora_inicio SEPARATOR ',') AS horarios
       FROM clases_gimnasio c
       LEFT JOIN clases_horario h ON h.id_clase = c.id
       WHERE c.id_gimnasio = ? AND c.activa = 1
       GROUP BY c.id ORDER BY c.nombre`,
      [id],
    );
    return {
      ...gimnasio,
      clase: c.clase,
      nivel: c.nivel,
      // Tipo de gimnasio: 'bajo' o 'medio/alto'
      tipo: c.nivel >= 2 ? 'medio/alto' : 'bajo',
      calificacion: Number(prom.calificacion),
      totalResenas: Number(prom.total),
      resenas,
      ocupacion: {
        dentroAhora: o.dentroAhora,
        capacidadMaxima: o.capacidadMaxima,
        porcentaje: o.porcentaje,
        nivel: o.nivel,
      },
      // horarios: lista de { dia: 1 (lunes) .. 7 (domingo), hora: 'HH:mm' }
      clases: clases.map((x: any) => ({
        id: x.id,
        nombre: x.nombre,
        instructor: x.instructor,
        descripcion: x.descripcion,
        duracionMin: Number(x.duracionMin),
        cupo: Number(x.cupo),
        horarios: x.horarios
          ? String(x.horarios).split(',').map((t: string) => {
              const [dia, hora] = t.split(' ');
              return { dia: Number(dia), hora };
            })
          : [],
      })),
    };
  }

  async miSuscripcion(idCliente: number, base?: string) {
    const hoy = new Date().toISOString().slice(0, 10);
    const suscripcion = await this.suscripciones
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.plan', 'p')
      .where('s.id_cliente = :c', { c: idCliente })
      .andWhere("s.situacion = 'activa'")
      .andWhere('s.fecha_fin >= :hoy', { hoy })
      .orderBy('s.fecha_fin', 'DESC')
      .getOne();

    const prueba = await this.accesos.pruebaDe(idCliente);
    const datosPrueba = {
      tipoPrueba: prueba.tipo,
      diasRestantesPrueba: prueba.diasRestantes,
      diasEntradaPruebaRestantes: prueba.diasEntradaRestantes,
      salidasHoy: await this.accesos.salidasHoy(idCliente),
      fotoUrl: base === undefined ? null : await this.fotoUrl(idCliente, base),
    };

    if (!suscripcion) return { activa: false, suscripcion: null, ...datosPrueba };

    // Se cuenta por DIA: 'mes' son los dias distintos con entrada y 'hoy'
    // es 1 si ya entro hoy (los reingresos no cuentan).
    const [visitas] = await this.dataSource.query(
      `SELECT
         MAX(${diaLocalSql('registrado_en')} = ${HOY_SQL}) AS hoy,
         COUNT(DISTINCT CASE WHEN ${mesLocalSql('registrado_en')} = ${MES_SQL}
               THEN ${diaLocalSql('registrado_en')} END) AS mes
       FROM accesos WHERE id_cliente = ? AND resultado='permitido'`,
      [idCliente],
    );

    return {
      activa: true,
      ...datosPrueba,
      suscripcion: {
        id: suscripcion.id,
        plan: suscripcion.plan,
        fechaInicio: suscripcion.fechaInicio,
        fechaFin: suscripcion.fechaFin,
        visitasHoy: Number(visitas.hoy || 0),
        visitasMes: Number(visitas.mes || 0),
        // Siempre se puede escanear mientras queden dias en el mes: si ya
        // entro hoy, el escaneo cuenta como reingreso al mismo gimnasio.
        visitasRestantesHoy:
          Number(visitas.hoy || 0) > 0 ||
          !suscripcion.plan.visitasPorMes ||
          Number(visitas.mes || 0) < suscripcion.plan.visitasPorMes
            ? 1
            : 0,
        // null = sin tope al mes
        visitasRestantesMes: suscripcion.plan.visitasPorMes
          ? Math.max(0, suscripcion.plan.visitasPorMes - Number(visitas.mes || 0))
          : null,
      },
    };
  }

  /** Ocupacion del gimnasio. Es una funcion del plan Plus. */
  async ocupacion(idCliente: number, idGimnasio: number) {
    const { suscripcion } = await this.miSuscripcion(idCliente);
    if (!suscripcion || suscripcion.plan.nivel < 2) {
      throw new ForbiddenException('La ocupacion en vivo es parte del plan Plus');
    }
    const o = await this.accesos.ocupacion(idGimnasio);
    return {
      dentroAhora: o.dentroAhora,
      capacidadMaxima: o.capacidadMaxima,
      porcentaje: o.porcentaje,
      nivel: o.nivel,
      horaPico: o.horaPico,
      porHora: o.porHora,
    };
  }

  /** Contrata un plan por 30 dias y registra el pago. */
  async contratar(idCliente: number, dto: ContratarPlanDto) {
    const plan = await this.planes.findOne({ where: { id: dto.idPlan, activo: true } });
    if (!plan) throw new NotFoundException('Ese plan no existe');

    return this.dataSource.transaction(async (m) => {
      await m.query(
        `UPDATE suscripciones SET situacion='cancelada'
         WHERE id_cliente = ? AND situacion='activa'`,
        [idCliente],
      );

      const inicio = new Date();
      const fin = new Date();
      fin.setDate(fin.getDate() + 30);

      const suscripcion = await m.save(
        m.create(Suscripcion, {
          idCliente,
          idPlan: plan.id,
          fechaInicio: inicio.toISOString().slice(0, 10),
          fechaFin: fin.toISOString().slice(0, 10),
          situacion: 'activa',
          renovacionAutomatica: true,
        }),
      );

      await m.save(
        m.create(Pago, {
          idSuscripcion: suscripcion.id,
          monto: plan.precioMensual,
          metodo: (dto.metodo as any) || 'tarjeta',
          referencia: `FP-${Date.now()}`,
          situacion: 'pagado',
        }),
      );

      return { mensaje: `Plan ${plan.nombre} activado`, suscripcion };
    });
  }

  /** Entrada del socio: escanea la pantalla del gimnasio. */
  entrar(idCliente: number, codigo: string) {
    return this.accesos.entrar(idCliente, codigo);
  }

  salir(idCliente: number, codigo: string) {
    return this.accesos.salir(idCliente, codigo);
  }

  visitaActiva(idCliente: number) {
    return this.accesos.visitaActiva(idCliente);
  }

  /** Direccion publica de la foto de perfil, o null si no tiene. */
  async fotoUrl(idCliente: number, base: string): Promise<string | null> {
    const [u] = await this.dataSource.query(
      'SELECT foto_actualizada AS fecha FROM usuarios WHERE id = ? AND foto_perfil IS NOT NULL',
      [idCliente],
    );
    if (!u) return null;
    // ?v= cambia cada vez que sube otra foto, asi la app no muestra la vieja.
    return `${base}/api/movil/foto-perfil/${idCliente}?v=${new Date(u.fecha).getTime()}`;
  }

  /** Guarda la foto de perfil (JPG o PNG, max 2 MB) en la base. */
  async subirFotoPerfil(idCliente: number, datos: Buffer, tipo: string, base: string) {
    await this.dataSource.query(
      'UPDATE usuarios SET foto_perfil = ?, foto_tipo = ?, foto_actualizada = UTC_TIMESTAMP() WHERE id = ?',
      [datos, tipo, idCliente],
    );
    return { fotoUrl: await this.fotoUrl(idCliente, base) };
  }

  /** Bytes de la foto de perfil para mostrarla. */
  async fotoPerfil(idCliente: number) {
    const [u] = await this.dataSource.query(
      'SELECT foto_perfil AS datos, foto_tipo AS tipo FROM usuarios WHERE id = ? AND foto_perfil IS NOT NULL',
      [idCliente],
    );
    if (!u) throw new NotFoundException('Ese usuario no tiene foto');
    return { datos: u.datos as Buffer, tipo: u.tipo || 'image/jpeg' };
  }

  /**
   * Activa la prueba gratis. Solo para usuarios nuevos: nunca tuvieron
   * suscripcion ni otra prueba. Es una sola: 10 dias de app con hasta
   * 2 dias de entrada a gimnasios. El campo tipo ya no importa.
   */
  async iniciarPrueba(idCliente: number, _dto?: PruebaDto) {
    const [u] = await this.dataSource.query(
      `SELECT prueba_tipo AS tipo,
              (SELECT COUNT(*) FROM suscripciones s WHERE s.id_cliente = u.id) AS suscripciones
       FROM usuarios u WHERE u.id = ?`,
      [idCliente],
    );
    if (!u) throw new NotFoundException('Usuario no encontrado');
    if (u.tipo) throw new BadRequestException('Ya usaste tu prueba gratis');
    if (Number(u.suscripciones) > 0) {
      throw new BadRequestException('La prueba gratis es solo para usuarios nuevos');
    }
    await this.dataSource.query(
      "UPDATE usuarios SET prueba_tipo = 'app', prueba_inicio = NOW() WHERE id = ?",
      [idCliente],
    );
    const prueba = await this.accesos.pruebaDe(idCliente);
    return {
      mensaje: `Prueba activada: ${DIAS_PRUEBA} dias de app con ${DIAS_ENTRADA_PRUEBA} dias de entrada a gimnasios`,
      tipoPrueba: prueba.tipo,
      diasRestantesPrueba: prueba.diasRestantes,
      diasEntradaPruebaRestantes: prueba.diasEntradaRestantes,
    };
  }

  /** Que equipo y actividades hay disponibles en ese gimnasio. */
  inventario(idGimnasio: number) {
    return this.inventario_.paraSocio(idGimnasio);
  }

  historial(idCliente: number) {
    return this.dataSource.query(
      `SELECT a.registrado_en, a.resultado, a.motivo, g.nombre AS gimnasio, a.hora_salida AS horaSalida
       FROM accesos a JOIN gimnasios g ON g.id = a.id_gimnasio
       WHERE a.id_cliente = ? ORDER BY a.registrado_en DESC LIMIT 50`,
      [idCliente],
    );
  }

  async resena(idCliente: number, idGimnasio: number, dto: ResenaDto) {
    const visito = await this.dataSource.query(
      `SELECT COUNT(*) AS n FROM accesos
       WHERE id_cliente = ? AND id_gimnasio = ? AND resultado='permitido'`,
      [idCliente, idGimnasio],
    );
    if (Number(visito[0].n) === 0) {
      throw new BadRequestException('Solo puedes calificar gimnasios que ya visitaste');
    }

    const existente = await this.resenas.findOne({ where: { idCliente, idGimnasio } });
    if (existente) {
      existente.calificacion = dto.calificacion;
      existente.comentario = dto.comentario;
      return this.resenas.save(existente);
    }
    return this.resenas.save(
      this.resenas.create({
        idCliente,
        idGimnasio,
        calificacion: dto.calificacion,
        comentario: dto.comentario,
      }),
    );
  }
}
