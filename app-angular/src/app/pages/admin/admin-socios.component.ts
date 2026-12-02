import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../../core/admin.service';
import { SocioAdmin } from '../../core/api.config';
import { mensajeDeError } from '../../core/auth.interceptor';

/** Administración: buscar socios de la app para dar soporte. */
@Component({
  selector: 'fp-admin-socios',
  standalone: true,
  imports: [CommonModule, FormsModule],
  styleUrl: './admin.scss',
  template: `
    <h1 class="fp-heading">Socios de la app</h1>
    <p class="subtitle">Busca a un socio para ver su plan, su prueba gratis y sus visitas.</p>

    <p class="fp-error" *ngIf="error">{{ error }}</p>

    <section class="fp-card tabla-card" style="margin-top: 20px">
      <div class="barra">
        <div class="buscador" style="flex: 1 1 360px">
          <input type="search" placeholder="Nombre, correo o teléfono" [(ngModel)]="buscar" (keyup.enter)="cargar()" (search)="cargar()" />
        </div>
        <span class="tenue">{{ lista.length }} resultados (máximo 100)</span>
      </div>

      <p class="fp-loading" *ngIf="cargando">Cargando...</p>
      <p class="fp-empty" *ngIf="!cargando && lista.length === 0">No hay socios con esa búsqueda.</p>

      <table class="fp-table lista" *ngIf="lista.length > 0">
        <thead><tr><th>Socio</th><th>Plan</th><th>Visitas</th><th>Registro</th></tr></thead>
        <tbody>
          <tr *ngFor="let s of lista">
            <td><p class="fuerte">{{ s.nombre }}</p><p class="tenue">{{ s.email }}{{ s.telefono ? ' · ' + s.telefono : '' }}</p></td>
            <td>
              <ng-container *ngIf="s.plan; else sinPlan"><p>{{ s.plan }}</p><p class="tenue">vence {{ s.planVence | date: 'd MMM y' }}</p></ng-container>
              <ng-template #sinPlan><p>{{ s.enPrueba ? 'Prueba gratis' : 'Sin plan' }}</p></ng-template>
            </td>
            <td><p>{{ s.visitas }}</p><p class="tenue" *ngIf="s.ultimaVisita">última {{ s.ultimaVisita | date: 'd MMM y' }}</p></td>
            <td><p>{{ s.creadoEn | date: 'd MMM y' }}</p><p class="tenue" *ngIf="!s.activo">Cuenta desactivada</p></td>
          </tr>
        </tbody>
      </table>
    </section>
  `,
})
export class AdminSociosComponent implements OnInit {
  private admin = inject(AdminService);
  lista: SocioAdmin[] = [];
  buscar = '';
  cargando = true;
  error = '';

  ngOnInit(): void { this.cargar(); }

  cargar(): void {
    this.cargando = true;
    this.admin.socios(this.buscar).subscribe({
      next: (l) => { this.lista = l; this.cargando = false; },
      error: (e) => { this.error = mensajeDeError(e, 'No se pudieron cargar los socios'); this.cargando = false; },
    });
  }
}
