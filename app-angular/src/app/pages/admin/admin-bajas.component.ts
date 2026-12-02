import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AdminService } from '../../core/admin.service';
import { BajaAdmin } from '../../core/api.config';
import { mensajeDeError } from '../../core/auth.interceptor';

/** Administración: solicitudes de baja de los gimnasios. */
@Component({
  selector: 'fp-admin-bajas',
  standalone: true,
  imports: [CommonModule],
  styleUrl: './admin.scss',
  template: `
    <h1 class="fp-heading">Solicitudes de baja</h1>
    <p class="subtitle">Si apruebas una baja, la afiliación termina y el gimnasio deja de aparecer en la app.</p>

    <p class="fp-error" *ngIf="error">{{ error }}</p>
    <p class="fp-ok" *ngIf="exito">{{ exito }}</p>

    <section class="fp-card tabla-card" style="margin-top: 20px">
      <div class="barra">
        <div class="pestanas">
          <button type="button" *ngFor="let f of filtros" [class.activa]="filtro === f.valor" (click)="filtro = f.valor; cargar()">{{ f.etiqueta }}</button>
        </div>
      </div>

      <p class="fp-loading" *ngIf="cargando">Cargando...</p>
      <p class="fp-empty" *ngIf="!cargando && lista.length === 0">{{ filtro === 'pendiente' ? 'No hay solicitudes pendientes.' : 'No hay solicitudes.' }}</p>

      <table class="fp-table lista" *ngIf="lista.length > 0">
        <thead><tr><th>Gimnasio</th><th>Motivo</th><th>Fecha</th><th>Estado</th><th></th></tr></thead>
        <tbody>
          <tr *ngFor="let b of lista">
            <td><p class="fuerte">{{ b.gimnasio }}</p><p class="tenue">{{ b.dueno }} · {{ b.correoDueno }}</p></td>
            <td><p>{{ b.motivo }}</p><p class="tenue" *ngIf="b.comentario">{{ b.comentario }}</p></td>
            <td><p>{{ b.creadoEn | date: 'd MMM y' }}</p><p class="tenue" *ngIf="b.resueltoEn">resuelta {{ b.resueltoEn | date: 'd MMM y' }}</p></td>
            <td><span class="chip" [ngClass]="'chip-' + b.situacion">{{ b.situacion }}</span></td>
            <td>
              <div class="acciones" *ngIf="b.situacion === 'pendiente'">
                <button class="fp-btn fp-btn-danger fp-btn-sm" [disabled]="ocupado === b.id" (click)="resolver(b, 'aprobada')">Aprobar baja</button>
                <button class="fp-btn fp-btn-secondary fp-btn-sm" [disabled]="ocupado === b.id" (click)="resolver(b, 'rechazada')">Rechazar</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  `,
})
export class AdminBajasComponent implements OnInit {
  private admin = inject(AdminService);
  lista: BajaAdmin[] = [];
  filtro = 'pendiente';
  cargando = true;
  ocupado: number | null = null;
  error = '';
  exito = '';
  readonly filtros = [
    { valor: 'pendiente', etiqueta: 'Pendientes' },
    { valor: 'todas', etiqueta: 'Todas' },
  ];

  ngOnInit(): void { this.cargar(); }

  cargar(): void {
    this.cargando = true;
    this.admin.bajas(this.filtro).subscribe({
      next: (l) => { this.lista = l; this.cargando = false; },
      error: (e) => { this.error = mensajeDeError(e, 'No se pudieron cargar las solicitudes'); this.cargando = false; },
    });
  }

  resolver(b: BajaAdmin, decision: 'aprobada' | 'rechazada'): void {
    if (decision === 'aprobada' && !confirm(`¿Aprobar la baja de "${b.gimnasio}"? Se termina su afiliación y sale de la app.`)) return;
    this.ocupado = b.id;
    this.exito = '';
    this.admin.resolverBaja(b.id, decision).subscribe({
      next: () => { this.ocupado = null; this.exito = decision === 'aprobada' ? `Baja de "${b.gimnasio}" aprobada.` : `Solicitud de "${b.gimnasio}" rechazada.`; this.cargar(); },
      error: (e) => { this.ocupado = null; this.error = mensajeDeError(e, 'No se pudo resolver la solicitud'); },
    });
  }
}
