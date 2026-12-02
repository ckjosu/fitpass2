import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { FiltroAdminDto } from './admin.dto';
import { DIAS_PRUEBA } from '../access/access.service';
import { clasificar } from '../common/tarifas';

/**
 * Administracion de Gymred (solo rol admin): aprobar gimnasios nuevos,
 * suspenderlos, resolver solicitudes de baja y buscar socios.
 */
@Injectable()
export class AdminService {
  constructor(private ds: DataSource) {}

  /** Numeros de arriba de la pantalla de administracion. */
  async resumen() {
    const [g] = await this.ds.query(
      `SELECT SUM(situacion = 'pendiente') AS pendientes, SUM(situacion = 'activo') AS activos,
              SUM(situacion = 'suspendido') AS suspendidos FROM gimnasios`,
    );
    const [b] = await this.ds.query(`SELECT COUNT(*) AS n FROM solicitudes_baja WHERE situacion = 'pendiente'`);
    const [s] = await this.ds.query(
      `SELECT COUNT(DISTINCT id_cliente) AS n FROM suscripciones WHERE situacion = 'activa' AND fecha_fin >= CURDATE()`,
    );
    const [c] = await this.ds.query(`SELECT COUNT(*) AS n FROM usuarios WHERE rol = 'cliente'`);
    return {
      gimnasiosPendientes: Number(g.pendientes || 0),
      gimnasiosActivos: Number(g.activos || 0),
      gimnasiosSuspendidos: Number(g.suspendidos || 0),
      bajasPendientes: Number(b.n || 0),
      sociosConPlan: Number(s.n || 0),
      clientesRegistrados: Number(c.n || 0),
    };
  }

  async gimnasios(f: FiltroAdminDto) {
    const params: any[] = [];
    let sql = `SELECT g.id, g.nombre, g.situacion, g.categoria, g.calle, g.colonia, g.ciudad, g.estado,
                      g.latitud, g.longitud, g.telefono, g.capacidad_maxima AS capacidadMaxima, g.creado_en AS creadoEn,
                      u.nombre AS dueno, u.email AS correoDueno, u.telefono AS telefonoDueno,
                      c.precio_por_visita AS precioPorVisita,
                      (SELECT COUNT(*) FROM accesos a WHERE a.id_gimnasio = g.id AND a.resultado = 'permitido') AS visitas,
                      (SELECT COUNT(*) FROM solicitudes_baja sb WHERE sb.id_gimnasio = g.id AND sb.situacion = 'pendiente') AS bajaPendiente
               FROM gimnasios g
               JOIN usuarios u ON u.id = g.id_dueno
               LEFT JOIN contratos_gimnasio c ON c.id_gimnasio = g.id AND c.situacion = 'vigente'
               WHERE 1 = 1`;
    if (f.situacion && f.situacion !== 'todos') {
      sql += ' AND g.situacion = ?';
      params.push(f.situacion);
    }
    if (f.buscar?.trim()) {
      sql += ' AND (g.nombre LIKE ? OR u.nombre LIKE ? OR u.email LIKE ? OR g.ciudad LIKE ?)';
      const b = `%${f.buscar.trim()}%`;
      params.push(b, b, b, b);
    }
    sql += ` ORDER BY FIELD(g.situacion, 'pendiente', 'activo', 'suspendido'), g.creado_en DESC`;
    const filas = await this.ds.query(sql, params);
    for (const g of filas) {
      const c = await clasificar(this.ds.manager, g.id);
      g.clase = c.clase;
      g.visitas = Number(g.visitas);
      g.bajaPendiente = Number(g.bajaPendiente) > 0;
      g.precioPorVisita = g.precioPorVisita === null ? null : Number(g.precioPorVisita);
      g.latitud = g.latitud === null ? null : Number(g.latitud);
      g.longitud = g.longitud === null ? null : Number(g.longitud);
    }
    return filas;
  }

  /** Aprobar (activo), rechazar o suspender (suspendido), o regresar a revision. */
  async cambiarSituacion(id: number, situacion: 'activo' | 'suspendido' | 'pendiente') {
    const r = await this.ds.query('UPDATE gimnasios SET situacion = ? WHERE id = ?', [situacion, id]);
    if (!r.affectedRows) throw new NotFoundException('Ese gimnasio no existe');
    // Si se reactiva y su afiliacion quedo suspendida, se vuelve a poner vigente.
    if (situacion === 'activo') {
      await this.ds.query(
        `UPDATE contratos_gimnasio SET situacion = 'vigente', fecha_fin = NULL
         WHERE id_gimnasio = ? AND situacion = 'suspendido'`,
        [id],
      );
    }
    return { id, situacion };
  }

  async bajas(situacion = 'pendiente') {
    return this.ds.query(
      `SELECT sb.id, sb.id_gimnasio AS idGimnasio, g.nombre AS gimnasio, u.nombre AS dueno, u.email AS correoDueno,
              sb.motivo, sb.comentario, sb.situacion, sb.creado_en AS creadoEn, sb.resuelto_en AS resueltoEn
       FROM solicitudes_baja sb
       JOIN gimnasios g ON g.id = sb.id_gimnasio
       JOIN usuarios u ON u.id = g.id_dueno
       ${situacion === 'todas' ? '' : 'WHERE sb.situacion = ?'}
       ORDER BY sb.creado_en DESC`,
      situacion === 'todas' ? [] : [situacion],
    );
  }

  /** Aprobar una baja termina la afiliacion y quita el gimnasio de la app. */
  async resolverBaja(id: number, decision: 'aprobada' | 'rechazada') {
    const [sb] = await this.ds.query('SELECT id_gimnasio AS idGimnasio, situacion FROM solicitudes_baja WHERE id = ?', [id]);
    if (!sb) throw new NotFoundException('Esa solicitud no existe');
    if (sb.situacion !== 'pendiente') throw new BadRequestException('Esa solicitud ya se resolvió');
    await this.ds.transaction(async (m) => {
      await m.query('UPDATE solicitudes_baja SET situacion = ?, resuelto_en = NOW() WHERE id = ?', [decision, id]);
      if (decision === 'aprobada') {
        await m.query(
          `UPDATE contratos_gimnasio SET situacion = 'terminado', fecha_fin = CURDATE()
           WHERE id_gimnasio = ? AND situacion = 'vigente'`,
          [sb.idGimnasio],
        );
        await m.query(`UPDATE gimnasios SET situacion = 'suspendido' WHERE id = ?`, [sb.idGimnasio]);
      }
    });
    return { id, decision };
  }

  /** Buscar socios para dar soporte. */
  async socios(buscar = '') {
    const b = `%${buscar.trim()}%`;
    const filas = await this.ds.query(
      `SELECT u.id, u.nombre, u.email, u.telefono, u.activo, u.creado_en AS creadoEn,
              u.prueba_tipo AS pruebaTipo, u.prueba_inicio AS pruebaInicio,
              (SELECT CONCAT(p.nombre, '|', s.fecha_fin) FROM suscripciones s JOIN planes_plataforma p ON p.id = s.id_plan
                WHERE s.id_cliente = u.id AND s.situacion = 'activa' AND s.fecha_fin >= CURDATE()
                ORDER BY s.fecha_fin DESC LIMIT 1) AS plan,
              (SELECT COUNT(*) FROM accesos a WHERE a.id_cliente = u.id AND a.resultado = 'permitido') AS visitas,
              (SELECT MAX(a.registrado_en) FROM accesos a WHERE a.id_cliente = u.id AND a.resultado = 'permitido') AS ultimaVisita
       FROM usuarios u
       WHERE u.rol = 'cliente' AND (u.nombre LIKE ? OR u.email LIKE ? OR u.telefono LIKE ?)
       ORDER BY u.creado_en DESC LIMIT 100`,
      [b, b, b],
    );
    return filas.map((r: any) => {
      const [plan, vence] = r.plan ? String(r.plan).split('|') : [null, null];
      const finPrueba = r.pruebaInicio ? new Date(r.pruebaInicio).getTime() + DIAS_PRUEBA * 86400000 : 0;
      return {
        id: Number(r.id),
        nombre: r.nombre,
        email: r.email,
        telefono: r.telefono,
        activo: !!Number(r.activo),
        creadoEn: r.creadoEn,
        plan,
        planVence: vence,
        enPrueba: !plan && finPrueba > Date.now(),
        visitas: Number(r.visitas),
        ultimaVisita: r.ultimaVisita,
      };
    });
  }
}
