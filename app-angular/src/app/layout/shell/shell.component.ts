import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { NgIf } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { RouterOutlet } from '@angular/router';
import { Subscription, switchMap } from 'rxjs';
import { SidebarComponent } from '../sidebar/sidebar.component';
import { TopbarComponent } from '../topbar/topbar.component';
import { AuthService } from '../../core/auth.service';
import { SettingsService } from '../../core/settings.service';
import { ThemeService } from '../../core/theme.service';
import { API_URL, GimnasioResumen } from '../../core/api.config';

// Shell compartido por todas las pantallas del panel excepto login/register:
// sidebar fijo + topbar + <router-outlet> para el contenido de cada página.
@Component({
  selector: 'fp-shell',
  standalone: true,
  imports: [NgIf, RouterOutlet, SidebarComponent, TopbarComponent],
  template: `
    <div class="fp-shell">
      <fp-sidebar></fp-sidebar>
      <div class="fp-content">
        <fp-topbar></fp-topbar>
        <main class="fp-main">
          <div class="aviso-revision" *ngIf="aviso" role="status">
            <strong>{{ aviso.titulo }}</strong> {{ aviso.texto }}
          </div>
          <router-outlet></router-outlet>
        </main>
      </div>
    </div>
  `,
  styles: [`
    .aviso-revision {
      margin: 0 0 20px; padding: 14px 18px; border-radius: 14px;
      border: 1px solid #F59E0B; background: rgba(245, 158, 11, 0.10); color: inherit; font-size: 14px; line-height: 1.5;
    }
  `],
})
export class ShellComponent implements OnInit, OnDestroy {
  private auth = inject(AuthService);
  private settings = inject(SettingsService);
  private tema = inject(ThemeService);
  private http = inject(HttpClient);
  private sub?: Subscription;
  private sub2?: Subscription;

  /** Aviso para el dueño cuando su gimnasio está en revisión o suspendido. */
  aviso: { titulo: string; texto: string } | null = null;

  ngOnInit(): void {
    // El administrador no tiene gimnasio propio: no carga tema ni avisos.
    if (this.auth.usuario$.value?.rol === 'admin') return;

    // Refresca la situación de los gimnasios (pudo aprobarse después del login).
    this.http.get<GimnasioResumen[]>(`${API_URL}/gimnasios/mios`).subscribe({
      next: (lista) => this.auth.actualizarGimnasios(lista.map((g) => ({ id: g.id, nombre: g.nombre, situacion: g.situacion }))),
      error: () => {},
    });
    this.sub2 = this.auth.gimnasioActual$.subscribe(() => this.calcularAviso());
    this.auth.gimnasios$.subscribe(() => this.calcularAviso());

    // Cada gimnasio guarda su propio tema y color: al entrar o al cambiar
    // de sucursal se aplica el que corresponde.
    this.tema.restaurar();

    this.sub = this.auth.gimnasioActual$
      .pipe(switchMap((id) => this.settings.ver(Number(id))))
      .subscribe({
        next: (c) => this.tema.aplicar(c.tema, c.colorAcento),
        error: () => this.tema.restaurar(),
      });
  }

  private calcularAviso(): void {
    const g = this.auth.gimnasios$.value.find((x) => x.id === this.auth.gimnasioId);
    if (g?.situacion === 'pendiente') {
      this.aviso = { titulo: 'Tu gimnasio está en revisión.', texto: 'Gymred revisará tus datos y, cuando lo apruebe, aparecerá en la app para los socios. Mientras tanto puedes llenar tu información.' };
    } else if (g?.situacion === 'suspendido') {
      this.aviso = { titulo: 'Tu gimnasio está suspendido.', texto: 'No aparece en la app. Si crees que es un error, escribe a soporte de Gymred.' };
    } else {
      this.aviso = null;
    }
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.sub2?.unsubscribe();
  }
}
