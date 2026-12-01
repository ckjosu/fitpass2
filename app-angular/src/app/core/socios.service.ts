import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL, DetalleSocio, RespuestaSocios } from './api.config';

export type FiltroSocios = 'todos' | 'nuevos' | 'dentro' | 'inactivos';

@Injectable({ providedIn: 'root' })
export class SociosService {
  private http = inject(HttpClient);

  lista(gymId: number, filtro: FiltroSocios, buscar = ''): Observable<RespuestaSocios> {
    let params = new HttpParams().set('filtro', filtro);
    if (buscar.trim()) params = params.set('buscar', buscar.trim());
    return this.http.get<RespuestaSocios>(`${API_URL}/socios/${gymId}`, { params });
  }

  detalle(gymId: number, idCliente: number): Observable<DetalleSocio> {
    return this.http.get<DetalleSocio>(`${API_URL}/socios/${gymId}/${idCliente}`);
  }

  registrarSalida(gymId: number, idCliente: number): Observable<DetalleSocio> {
    return this.http.put<DetalleSocio>(`${API_URL}/socios/${gymId}/${idCliente}/salida`, {});
  }
}
