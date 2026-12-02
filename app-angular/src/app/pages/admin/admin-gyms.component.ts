import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../../core/admin.service';
import { GimnasioAdmin, ResumenAdmin } from '../../core/api.config';
import { mensajeDeError } from '../../core/auth.interceptor';

type Filtro = 'pendiente' | 'activo' | 'suspendido' | 'todos';

/** Administración: aprobar, rechazar, suspender y reactivar gimnasios. */
@Component({
  selector: 'fp-admin-gyms',
  standalone: true,
  imports: [CommonModule, FormsModule],
  styleUrl: './admin.scss',
  template: `
    <h1 class="fp-heading">Gimnasios</h1>
    <p class="subtitle">Aprueba los gimnasios que se registran para que aparezcan en la app de los socios.</p>

    <p class="fp-error" *ngIf="error">{{ error }}</p>
    <p class="fp-ok" *ngIf="exito">{{ exito }}</p>

    <section class="indicadores" *ngIf="resumen as r">
      <div class="fp-card indicador" [class.destacado]="r.gimnasiosPendientes > 0">
        <p class="indicador-valor">{{ r.gimnasiosPendientes }}</p><p class="indicador-label">Esperando aprobación</p>
      </div>
      <div class="fp-card indicador"><p class="indicador-valor">{{ r.gimnasiosActivos }}</p><p class="indicador-label">Activos en la app</p></div>
      <div class="fp-card indicador" [class.destacado]="r.bajasPendientes > 0">
        <p class="indicador-valor">{{ r.bajasPendientes }}</p><p class="indicador-label">Solicitudes de baja</p>
      </div>
      <div class="fp-card indicador"><p class="indicador-valor">{{ r.sociosConPlan }}</p><p class="indicador-label">Socios con plan ({{ r.clientesRegistrados }} registrados)</p></div>
    </section>

    <section class="fp-card tabla-card">
      <div class="barra">
        <div class="pestanas" role="tablist">
          <button type="button" *ngFor="let f of filtros" [class.activa]="filtro === f.valor" (click)="cambiar(f.valor)">
            {{ f.etiqueta }} <span class="cuenta" *ngIf="contador(f.valor) !== null">{{ contador(f.valor) }}</span>
          </button>
        </div>
        <div class="buscador">
          <input type="search" placeholder="Gimnasio, dueño, correo o ciudad" [(ngModel)]="buscar" (keyup.enter)="cargar()" (search)="cargar()" />
        </div>
      </div>

      <p class="fp-loading" *ngIf="cargando">Cargando...</p>
      <p class="fp-empty" *ngIf="!cargando && lista.length === 0">{{ filtro === 'pendiente' ? 'No hay gimnasios esperando aprobación.' : 'No hay gimnasios con ese filtro.' }}</p>

      <table class="fp-table lista" *ngIf="lista.length > 0">
        <thead><tr><th>Gimnasio</th><th>Dueño</th><th>Ubicación</th><th>Estado</th><th></th></tr></thead>
        <tbody>
          <tr *ngFor="let g of lista">
            <td>
              <p class="fuerte">{{ g.nombre }}</p>
              <p class="tenue">{{ g.categoria }} · {{ g.clase }} · registrado {{ g.creadoEn | date: 'd MMM y' }}</p>
              <p class="tenue">{{ g.precioPorVisita !== null ? ('$' + g.precioPorVisita + ' por visita') : 'Sin precio' }} · {{ g.visitas }} visitas</p>
            </td>
            <td>
              <p>{{ g.dueno }}</p>
              <p class="tenue">{{ g.correoDueno }}</p>
              <p class="tenue" *ngIf="g.telefonoDueno">{{ g.telefonoDueno }}</p>
            </td>
            <td>
              <p>{{ g.calle || 'Sin calle' }}{{ g.colonia ? ', ' + g.colonia : '' }}</p>
              <p class="tenue">{{ g.ciudad }}{{ g.estado ? ', ' + g.estado : '' }}</p>
              <a class="tenue" *ngIf="g.latitud !== null && g.longitud !== null" target="_blank" rel="noopener"
                 [href]="'https://www.google.com/maps?q=' + g.latitud + ',' + g.longitud">Ver en el mapa</a>
            </td>
            <td>
              <span class="chip" [ngClass]="'chip-' + g.situacion">{{ etiqueta(g.situacion) }}</span>
              <p class="tenue" *ngIf="g.bajaPendiente">Pidió su baja</p>
            </td>
            <td>
              <div class="acciones">
                <ng-container *ngIf="g.situacion === 'pendiente'">
                  <button class="fp-btn fp-btn-ok fp-btn-sm" [disabled]="ocupado === g.id" (click)="cambiarSituacion(g, 'activo')">Aprobar</button>
                  <button class="fp-btn fp-btn-danger fp-btn-sm" [disabled]="ocupado === g.id" (click)="cambiarSituacion(g, 'suspendido')">Rechazar</button>
                </ng-container>
                <button *ngIf="g.situacion === 'activo'" class="fp-btn fp-btn-danger fp-btn-sm" [disabled]="ocupado === g.id" (click)="cambiarSituacion(g, 'suspendido')">Suspender</button>
                <button *ngIf="g.situacion === 'suspendido'" class="fp-btn fp-btn-ok fp-btn-sm" [disabled]="ocupado === g.id" (click)="cambiarSituacion(g, 'activo')">Reactivar</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  `,
})
export class AdminGymsComponent implements OnInit {
  private admin = inject(AdminService);
  resumen: ResumenAdmin | null = null;
  lista: GimnasioAdmin[] = [];
  filtro: Filtro = 'pendiente';
  buscar = '';
  cargando = true;
  ocupado: number | null = null;
  error = '';
  exito = '';

  readonly filtros: { valor: Filtro; etiqueta: string }[] = [
    { valor: 'pendiente', etiqueta: 'Por aprobar' },
    { valor: 'activo', etiqueta: 'Activos' },
    { valor: 'suspendido', etiqueta: 'Suspendidos' },
    { valor: 'todos', etiqueta: 'Todos' },
  ];

  ngOnInit(): void {
    this.cargarResumen();
    this.cargar();
  }

  cargarResumen(): void {
    this.admin.resumen().subscribe({ next: (r) => (this.resumen = r), error: () => {} });
  }

  cargar(): void {
    this.cargando = true;
    this.error = '';
    this.admin.gimnasios(this.filtro, this.buscar).subscribe({
      next: (l) => { this.lista = l; this.cargando = false; },
      error: (e) => { this.error = mensajeDeError(e, 'No se pudieron cargar los gimnasios'); this.cargando = false; },
    });
  }

  cambiar(f: Filtro): void {
    this.filtro = f;
    this.cargar();
  }

  contador(f: Filtro): number | null {
    const r = this.resumen;
    if (!r) return null;
    if (f === 'pendiente') return r.gimnasiosPendientes;
    if (f === 'activo') return r.gimnasiosActivos;
    if (f === 'suspendido') return r.gimnasiosSuspendidos;
    return r.gimnasiosPendientes + r.gimnasiosActivos + r.gimnasiosSuspendidos;
  }

  etiqueta(s: string): string {
    return s === 'pendiente' ? 'En revisión' : s === 'activo' ? 'Activo' : 'Suspendido';
  }

  cambiarSituacion(g: GimnasioAdmin, situacion: 'activo' | 'suspendido'): void {
    const accion = g.situacion === 'pendiente' ? (situacion === 'activo' ? 'aprobar' : 'rechazar') : situacion === 'activo' ? 'reactivar' : 'suspender';
    if (situacion === 'suspendido' && !confirm(`¿Seguro que quieres ${accion} "${g.nombre}"? Dejará de aparecer en la app.`)) return;
    this.ocupado = g.id;
    this.exito = '';
    this.admin.cambiarSituacion(g.id, situacion).subscribe({
      next: () => {
        this.ocupado = null;
        this.exito = situacion === 'activo' ? `"${g.nombre}" ya aparece en la app.` : `"${g.nombre}" ya no aparece en la app.`;
        this.cargarResumen();
        this.cargar();
      },
      error: (e) => { this.ocupado = null; this.error = mensajeDeError(e, `No se pudo ${accion} el gimnasio`); },
    });
  }
}
