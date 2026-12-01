import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { FiltroSociosDto } from './socios.dto';
import { DIAS_PRUEBA, ESTANCIA_MINUTOS } from '../access/access.service';
import { HOY_SQL, diaLocalSql } from '../common/fechas';

/**
 * Gestor de usuarios del panel. El dueno ve a los socios que han venido a
 * su gimnasio: quien es nuevo, quien sigue dentro y quien dejo de venir.
 * Los socios son de Gymred, asi que aqui no se borran ni se editan; el
 * dueno solo puede cerrar la salida de alguien que olvido escanear.
 */
@Injectable()
export class SociosService {
  constructor(private ds: DataSource) {}

  /** Minutos que una entrada sin salida cuenta como "dentro". */
  private readonly dentroMin = ESTANCIA_MINUTOS * 2;

  async lista(idGimnasio: number, f: FiltroSociosDto) {
    const filas = await this.ds.query(
      `SELECT u.id, u.nombre, u.email, u.telefono,
              MIN(a.registrado_en) AS primeraVisita,
              MAX(a.registrado_en) AS ultimaVisita,
              SUM(a.resultado = 'permitido') AS visitas,
              SUM(a.resultado = 'permitido' AND a.registrado_en >= DATE_FORMAT(CURDATE(), '%Y-%m-01')) AS visitasMes,
              SUM(a.resultado = 'reingreso') AS reingresos,
              MAX(a.hora_salida IS NULL AND ${diaLocalSql('a.registrado_en')} = ${HOY_SQL}
                  AND a.registrado_en >= DATE_SUB(NOW(), INTERVAL ? MINUTE)) AS dentro,
              (SELECT p.nombre FROM suscripciones s JOIN planes_plataforma p ON p.id = s.id_plan
                WHERE s.id_cliente = u.id AND s.situacion = 'activa' AND s.fecha_fin >= CURDATE()
                ORDER BY s.fecha_fin DESC LIMIT 1) AS plan,
              u.prueba_tipo AS pruebaTipo, u.prueba_inicio AS pruebaInicio
       FROM accesos a
       JOIN usuarios u ON u.id = a.id_cliente
       WHERE a.id_gimnasio = ? AND a.resultado IN ('permitido','reingreso')
       GROUP BY u.id, u.nombre, u.email, u.telefono, u.prueba_tipo, u.prueba_inicio
       ORDER BY ultimaVisita DESC`,
      [this.dentroMin, idGimnasio],
    );

    const inicioMes = new Date();
    inicioMes.setUTCDate(1);
    inicioMes.setUTCHours(0, 0, 0, 0);
    const hace30 = Date.now() - 30 * 86400000;

    let socios = filas.map((r: any) => {
      const primera = new Date(r.primeraVisita);
      const ultima = new Date(r.ultimaVisita);
      return {
        id: Number(r.id),
        nombre: r.nombre,
        email: r.email,
        telefono: r.telefono,
        plan: r.plan || this.nombrePrueba(r.pruebaTipo, r.pruebaInicio),
        primeraVisita: primera,
        ultimaVisita: ultima,
        visitas: Number(r.visitas || 0),
        visitasMes: Number(r.visitasMes || 0),
        reingresos: Number(r.reingresos || 0),
        nuevo: primera >= inicioMes,
        dentro: Number(r.dentro || 0) === 1,
        inactivo: ultima.getTime() < hace30,
      };
    });

    const resumen = {
      total: socios.length,
      nuevos: socios.filter((s: any) => s.nuevo).length,
      dentro: socios.filter((s: any) => s.dentro).length,
      inactivos: socios.filter((s: any) => s.inactivo).length,
    };

    if (f.filtro === 'nuevos') socios = socios.filter((s: any) => s.nuevo);
    if (f.filtro === 'dentro') socios = socios.filter((s: any) => s.dentro);
    if (f.filtro === 'inactivos') socios = socios.filter((s: any) => s.inactivo);
    if (f.buscar) {
      const b = f.buscar.trim().toLowerCase();
      socios = socios.filter((s: any) =>
        s.nombre.toLowerCase().includes(b) || (s.email || '').toLowerCase().includes(b));
    }

    return { resumen, socios };
  }

  async detalle(idGimnasio: number, idCliente: number) {
    const { socios } = await this.lista(idGimnasio, {});
    const socio = socios.find((s: any) => s.id === idCliente);
    if (!socio) throw new NotFoundException('Ese socio no ha venido a tu gimnasio');

    const visitas = await this.ds.query(
      `SELECT id, resultado, registrado_en AS entrada, hora_salida AS salida, pago_gimnasio AS pago
       FROM accesos
       WHERE id_gimnasio = ? AND id_cliente = ? AND resultado IN ('permitido','reingreso')
       ORDER BY registrado_en DESC LIMIT 30`,
      [idGimnasio, idCliente],
    );
    return {
      socio,
      visitas: visitas.map((v: any) => ({
        id: Number(v.id),
        tipo: v.resultado === 'reingreso' ? 'reingreso' : 'entrada',
        entrada: v.entrada,
        salida: v.salida,
        pago: v.pago === null ? null : Number(v.pago),
      })),
    };
  }

  /** Cierra la entrada abierta de hoy (por si el socio no escaneo al salir). */
  async registrarSalida(idGimnasio: number, idCliente: number) {
    const r = await this.ds.query(
      `UPDATE accesos SET hora_salida = NOW()
       WHERE id_gimnasio = ? AND id_cliente = ? AND resultado IN ('permitido','reingreso')
         AND hora_salida IS NULL AND ${diaLocalSql('registrado_en')} = ${HOY_SQL}`,
      [idGimnasio, idCliente],
    );
    if (!r.affectedRows) throw new NotFoundException('Ese socio no tiene una entrada abierta hoy');
    return this.detalle(idGimnasio, idCliente);
  }

  private nombrePrueba(tipo: 'visita' | 'app' | null, inicio: Date | null): string | null {
    if (!tipo || !inicio) return null;
    const vigente = new Date(inicio).getTime() + DIAS_PRUEBA[tipo] * 86400000 > Date.now();
    return vigente ? (tipo === 'visita' ? 'Prueba (visita)' : 'Prueba (app)') : null;
  }
}
