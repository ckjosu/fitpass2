import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL, BajaAdmin, FinanzasMes, GimnasioAdmin, ResumenAdmin, SocioAdmin } from './api.config';

/** Llamadas de la sección de Administración (la API las rechaza si no eres admin). */
@Injectable({ providedIn: 'root' })
export class AdminService {
  private http = inject(HttpClient);

  resumen(): Observable<ResumenAdmin> {
    return this.http.get<ResumenAdmin>(`${API_URL}/admin/resumen`);
  }

  gimnasios(situacion: string, buscar = ''): Observable<GimnasioAdmin[]> {
    let params = new HttpParams().set('situacion', situacion);
    if (buscar.trim()) params = params.set('buscar', buscar.trim());
    return this.http.get<GimnasioAdmin[]>(`${API_URL}/admin/gimnasios`, { params });
  }

  cambiarSituacion(id: number, situacion: 'activo' | 'suspendido' | 'pendiente') {
    return this.http.put(`${API_URL}/admin/gimnasios/${id}/situacion`, { situacion });
  }

  bajas(situacion: string): Observable<BajaAdmin[]> {
    return this.http.get<BajaAdmin[]>(`${API_URL}/admin/bajas`, { params: { situacion } });
  }

  resolverBaja(id: number, decision: 'aprobada' | 'rechazada') {
    return this.http.put(`${API_URL}/admin/bajas/${id}`, { decision });
  }

  socios(buscar: string): Observable<SocioAdmin[]> {
    return this.http.get<SocioAdmin[]>(`${API_URL}/admin/socios`, { params: { buscar } });
  }

  finanzas(anio: number, mes: number): Observable<FinanzasMes> {
    return this.http.get<FinanzasMes>(`${API_URL}/contrato/fitnex/${anio}/${mes}`);
  }

  cerrarMes(anio: number, mes: number) {
    return this.http.post<{ mensaje: string; liquidaciones: number }>(`${API_URL}/contrato/cierre/${anio}/${mes}`, {});
  }
}
