import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription, switchMap } from 'rxjs';
import { FiltroSocios, SociosService } from '../../core/socios.service';
import { AuthService } from '../../core/auth.service';
import { DetalleSocio, RespuestaSocios } from '../../core/api.config';
import { mensajeDeError } from '../../core/auth.interceptor';

/**
 * Socios (gestor de usuarios).
 * El dueño ve a los socios que han venido a su gimnasio: quién es nuevo,
 * quién sigue dentro y quién dejó de venir. Si alguien olvidó escanear
 * al salir, aquí se le registra la salida.
 */
@Component({
  selector: 'fp-members',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './members.component.html',
  styleUrl: './members.component.scss',
})
export class MembersComponent implements OnInit, OnDestroy {
  private socios = inject(SociosService);
  private auth = inject(AuthService);
  private sub?: Subscription;

  gymId = 0;
  cargando = true;
  error = '';
  exito = '';
  datos: RespuestaSocios | null = null;

  filtro: FiltroSocios = 'todos';
  buscar = '';

  detalle: DetalleSocio | null = null;
  cargandoDetalle = false;
  cerrando = false;

  readonly filtros: { valor: FiltroSocios; etiqueta: string }[] = [
    { valor: 'todos', etiqueta: 'Todos' },
    { valor: 'nuevos', etiqueta: 'Nuevos del mes' },
    { valor: 'dentro', etiqueta: 'Dentro ahora' },
    { valor: 'inactivos', etiqueta: 'Sin venir 30 días' },
  ];

  ngOnInit(): void {
    this.sub = this.auth.gimnasioActual$
      .pipe(switchMap((id) => {
        this.gymId = Number(id);
        this.cargando = true;
        this.detalle = null;
        return this.socios.lista(this.gymId, this.filtro, this.buscar);
      }))
      .subscribe({
        next: (r) => {
          this.datos = r;
          this.cargando = false;
        },
        error: (e) => {
          this.error = mensajeDeError(e, 'No se pudieron cargar los socios');
          this.cargando = false;
        },
      });
  }

  recargar(): void {
    this.error = '';
    this.socios.lista(this.gymId, this.filtro, this.buscar).subscribe({
      next: (r) => (this.datos = r),
      error: (e) => (this.error = mensajeDeError(e, 'No se pudieron cargar los socios')),
    });
  }

  cambiarFiltro(f: FiltroSocios): void {
    this.filtro = f;
    this.recargar();
  }

  contador(f: FiltroSocios): number | null {
    const r = this.datos?.resumen;
    if (!r) return null;
    return f === 'todos' ? r.total : f === 'nuevos' ? r.nuevos : f === 'dentro' ? r.dentro : r.inactivos;
  }

  abrir(id: number): void {
    this.exito = '';
    this.cargandoDetalle = true;
    this.socios.detalle(this.gymId, id).subscribe({
      next: (d) => {
        this.detalle = d;
        this.cargandoDetalle = false;
      },
      error: (e) => {
        this.error = mensajeDeError(e, 'No se pudo abrir el socio');
        this.cargandoDetalle = false;
      },
    });
  }

  cerrar(): void {
    this.detalle = null;
  }

  registrarSalida(): void {
    if (!this.detalle) return;
    this.cerrando = true;
    this.socios.registrarSalida(this.gymId, this.detalle.socio.id).subscribe({
      next: (d) => {
        this.detalle = d;
        this.cerrando = false;
        this.exito = `Se registró la salida de ${d.socio.nombre}`;
        this.recargar();
      },
      error: (e) => {
        this.error = mensajeDeError(e, 'No se pudo registrar la salida');
        this.cerrando = false;
      },
    });
  }

  iniciales(nombre: string): string {
    return this.auth.iniciales(nombre || '?');
  }

  /** Minutos entre la entrada y la salida, en texto corto. */
  duracion(entrada: string, salida: string | null, i: number): string {
    if (!salida) return i === 0 && this.detalle?.socio.dentro ? 'Sigue dentro' : 'Sin salida registrada';
    const min = Math.max(0, Math.round((new Date(salida).getTime() - new Date(entrada).getTime()) / 60000));
    return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
  }

  get vacio(): string {
    if (this.buscar.trim()) return 'Ningún socio coincide con la búsqueda.';
    switch (this.filtro) {
      case 'nuevos': return 'Este mes todavía no llegan socios nuevos.';
      case 'dentro': return 'Ahorita no hay socios dentro.';
      case 'inactivos': return 'Todos tus socios han venido en los últimos 30 días.';
      default: return 'Todavía no ha venido ningún socio de Gymred.';
    }
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }
}
