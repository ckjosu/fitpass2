import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../../core/admin.service';
import { FinanzasMes } from '../../core/api.config';
import { mensajeDeError } from '../../core/auth.interceptor';

/** Administración: lo que cobró Gymred, lo que se paga a cada gimnasio y el cierre de mes. */
@Component({
  selector: 'fp-admin-finanzas',
  standalone: true,
  imports: [CommonModule, FormsModule],
  styleUrl: './admin.scss',
  template: `
    <h1 class="fp-heading">Finanzas</h1>
    <p class="subtitle">De cada membresía, el 70% va al fondo de los gimnasios y el 30% es de Gymred. El cierre de mes deja listos los pagos del día 5.</p>

    <p class="fp-error" *ngIf="error">{{ error }}</p>
    <p class="fp-ok" *ngIf="exito">{{ exito }}</p>

    <div class="barra">
      <div class="mes">
        <select [(ngModel)]="mes" (ngModelChange)="cargar()" aria-label="Mes">
          <option *ngFor="let m of meses; let i = index" [ngValue]="i + 1">{{ m }}</option>
        </select>
        <select [(ngModel)]="anio" (ngModelChange)="cargar()" aria-label="Año">
          <option *ngFor="let a of anios" [ngValue]="a">{{ a }}</option>
        </select>
      </div>
      <button class="fp-btn fp-btn-primary" [disabled]="cerrando" (click)="cerrar()">{{ cerrando ? 'Cerrando...' : 'Cerrar el mes' }}</button>
    </div>

    <p class="fp-loading" *ngIf="cargando">Cargando...</p>

    <ng-container *ngIf="datos as d">
      <section class="indicadores">
        <div class="fp-card indicador"><p class="indicador-valor">{{ d.cobrado | currency: 'MXN' : 'symbol-narrow' : '1.0-0' }}</p><p class="indicador-label">Cobrado en membresías ({{ d.socios }} socios)</p></div>
        <div class="fp-card indicador"><p class="indicador-valor">{{ d.pagadoGimnasios | currency: 'MXN' : 'symbol-narrow' : '1.0-0' }}</p><p class="indicador-label">Se paga a gimnasios</p></div>
        <div class="fp-card indicador"><p class="indicador-valor">{{ d.ingresoFitnex | currency: 'MXN' : 'symbol-narrow' : '1.0-0' }}</p><p class="indicador-label">Queda para Gymred</p></div>
        <div class="fp-card indicador"><p class="indicador-valor">{{ d.comisionPasarela | currency: 'MXN' : 'symbol-narrow' : '1.0-0' }}</p><p class="indicador-label">Comisión de la pasarela</p></div>
      </section>

      <section class="fp-card tabla-card">
        <p class="fp-empty" *ngIf="d.gimnasios.length === 0">Ese mes no hubo visitas que pagar.</p>
        <table class="fp-table lista" *ngIf="d.gimnasios.length > 0">
          <thead><tr><th>Gimnasio</th><th>Visitas</th><th>Socios</th><th>Bruto</th><th>Ajuste</th><th>A pagar</th></tr></thead>
          <tbody>
            <tr *ngFor="let g of d.gimnasios">
              <td class="fuerte">{{ g.gimnasio }}</td>
              <td>{{ g.visitas }}</td>
              <td>{{ g.socios }}</td>
              <td>{{ g.montoBruto | currency: 'MXN' : 'symbol-narrow' }}</td>
              <td class="tenue">{{ g.recorte ? ('-' + (g.recorte | currency: 'MXN' : 'symbol-narrow')) : '—' }}</td>
              <td class="fuerte">{{ g.montoNeto | currency: 'MXN' : 'symbol-narrow' }}</td>
            </tr>
          </tbody>
        </table>
      </section>
    </ng-container>
  `,
})
export class AdminFinanzasComponent implements OnInit {
  private admin = inject(AdminService);
  readonly meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  anio = new Date().getFullYear();
  mes = new Date().getMonth() + 1;
  readonly anios = [this.anio - 1, this.anio, this.anio + 1];
  datos: FinanzasMes | null = null;
  cargando = true;
  cerrando = false;
  error = '';
  exito = '';

  ngOnInit(): void { this.cargar(); }

  cargar(): void {
    this.cargando = true;
    this.error = '';
    this.exito = '';
    this.admin.finanzas(this.anio, this.mes).subscribe({
      next: (d) => { this.datos = d; this.cargando = false; },
      error: (e) => { this.error = mensajeDeError(e, 'No se pudieron cargar las finanzas'); this.cargando = false; },
    });
  }

  cerrar(): void {
    if (!confirm(`¿Cerrar ${this.meses[this.mes - 1]} ${this.anio}? Se guardan los pagos de cada gimnasio (se puede repetir mientras no estén pagados).`)) return;
    this.cerrando = true;
    this.admin.cerrarMes(this.anio, this.mes).subscribe({
      next: (r) => { this.cerrando = false; this.exito = `${r.mensaje}: ${r.liquidaciones} pagos guardados.`; },
      error: (e) => { this.cerrando = false; this.error = mensajeDeError(e, 'No se pudo cerrar el mes'); },
    });
  }
}
