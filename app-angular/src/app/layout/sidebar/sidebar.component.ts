import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { Subscription, switchMap } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { ContractService } from '../../core/contract.service';
import { SOLO_SPRINT_1, enSprint } from '../../core/sprint.config';

interface NavItem {
  path: string;
  label: string;
  icono: string;
}

interface NavGroup {
  titulo: string;
  items: NavItem[];
}

@Component({
  selector: 'fp-sidebar',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive],
  template: `
    <aside class="sidebar">
      <div class="logo-block">
        <img class="logo-img" src="assets/img/gymred-icono.png" alt="" />
        <p class="logo-title">GYM<span class="logo-red">RED</span></p>
      </div>

      <nav>
        <ng-container *ngFor="let grupo of grupos">
          <p class="nav-group">{{ grupo.titulo }}</p>
          <a
            *ngFor="let item of grupo.items"
            [routerLink]="item.path"
            routerLinkActive="active"
            class="nav-item"
          >
            <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
              <path [attr.d]="item.icono" />
            </svg>
            <span class="nav-label">{{ item.label }}</span>
          </a>
        </ng-container>
      </nav>

      <div class="gym-block">
        <div class="gym-avatar">{{ iniciales }}</div>
        <div class="gym-text">
          <p class="gym-name">{{ nombreGimnasio }}</p>
          <p class="gym-plan">{{ plan }}</p>
        </div>
      </div>
    </aside>
  `,
  styleUrl: './sidebar.component.scss',
})
export class SidebarComponent implements OnInit, OnDestroy {
  private auth = inject(AuthService);
  private contratos = inject(ContractService);
  private subs: Subscription[] = [];

  nombreGimnasio = 'Mi gimnasio';
  plan = 'Cargando...';
  iniciales = 'FP';

  // Separados por lo que hace el dueno a diario y lo que toca de vez en cuando.
  private todosLosGrupos: NavGroup[] = [
    {
      titulo: 'Operación',
      items: [
        { path: '/dashboard', label: 'Resumen', icono: 'M4 13h5v7H4zM10 4h5v16h-5zM16 9h4v11h-4z' },
        { path: '/kiosk', label: 'Pantalla de acceso', icono: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2z' },
        { path: '/socios', label: 'Socios', icono: 'M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8zM22 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75' },
        { path: '/accesses', label: 'Accesos', icono: 'M9 4H5v16h4M13 12h8M18 8l4 4-4 4' },
        { path: '/reports', label: 'Reportes', icono: 'M4 19h16M7 16V9M12 16V5M17 16v-4' },
        { path: '/incidents', label: 'Mantenimiento', icono: 'M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z' },
      ],
    },
    {
      titulo: 'Tu gimnasio',
      items: [
        { path: '/maintenance', label: 'Datos del gimnasio', icono: 'M3 21h18M5 21V8l7-4 7 4v13M10 21v-6h4v6' },
        { path: '/inventory', label: 'Inventario', icono: 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10' },
        { path: '/clases', label: 'Clases', icono: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4M7 14h3M14 14h3M7 18h3' },
        { path: '/resenas', label: 'Reseñas', icono: 'M12 3l2.6 5.3 5.9.9-4.2 4.1 1 5.8-5.3-2.8-5.3 2.8 1-5.8L3.5 9.2l5.9-.9z' },
      ],
    },
    {
      titulo: 'Cuenta',
      items: [
        { path: '/ganancias', label: 'Mis ganancias', icono: 'M12 2v20M17 6H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6' },
        { path: '/settings', label: 'Configuración', icono: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.6 1.6 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.6 1.6 0 00-2.7 1.1V21a2 2 0 11-4 0v-.1A1.6 1.6 0 007.9 19.4l-.1.1a2 2 0 11-2.8-2.8l.1-.1A1.6 1.6 0 003 13.9H3a2 2 0 110-4h.1A1.6 1.6 0 004.6 7.9l-.1-.1a2 2 0 112.8-2.8l.1.1A1.6 1.6 0 0010 4.6V3a2 2 0 114 0v.1a1.6 1.6 0 002.7 1.1l.1-.1a2 2 0 112.8 2.8l-.1.1a1.6 1.6 0 001.1 2.7H21a2 2 0 110 4h-.1a1.6 1.6 0 00-1.5 1z' },
      ],
    },
  ];

  // Durante el Sprint 1 el menú solo lista las pantallas del sprint y se
  // ocultan los grupos que quedan vacíos. Ver core/sprint.config.ts.
  grupos: NavGroup[] = SOLO_SPRINT_1
    ? this.todosLosGrupos
        .map((g) => ({ ...g, items: g.items.filter((i) => enSprint(i.path)) }))
        .filter((g) => g.items.length > 0)
    : this.todosLosGrupos;

  /** Menú del administrador de Gymred (los dueños no lo ven). */
  private gruposAdmin: NavGroup[] = [
    {
      titulo: 'Administración',
      items: [
        { path: '/admin/gimnasios', label: 'Gimnasios', icono: 'M3 21h18M5 21V8l7-4 7 4v13M10 21v-6h4v6' },
        { path: '/admin/bajas', label: 'Solicitudes de baja', icono: 'M9 4H5v16h4M16 8l4 4-4 4M20 12H9' },
        { path: '/admin/socios', label: 'Socios', icono: 'M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8zM22 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75' },
        { path: '/admin/finanzas', label: 'Finanzas', icono: 'M12 2v20M17 6H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6' },
      ],
    },
  ];

  esAdmin = false;

  ngOnInit(): void {
    this.esAdmin = this.auth.usuario$.value?.rol === 'admin';
    if (this.esAdmin) {
      this.grupos = this.gruposAdmin;
      this.nombreGimnasio = 'Administración';
      this.plan = 'Cuenta de Gymred';
      this.iniciales = 'GR';
      return;
    }

    // Cada vez que cambia el gimnasio del selector se refresca el bloque de arriba.
    this.subs.push(
      this.auth.gimnasioActual$.subscribe((id) => {
        const gimnasio = this.auth.gimnasios$.value.find((g) => g.id === id);
        this.nombreGimnasio = gimnasio ? gimnasio.nombre : 'Mi gimnasio';
        this.iniciales = this.auth.iniciales(this.nombreGimnasio);
        this.plan = 'Cargando...';
      }),
    );

    this.subs.push(
      this.auth.gimnasioActual$
        .pipe(switchMap((id) => this.contratos.ver(Number(id))))
        .subscribe({
          next: (r) => (this.plan = 'Gimnasio ' + r.clasificacion.clase),
          error: () => (this.plan = 'Sin afiliación'),
        }),
    );
  }

  ngOnDestroy(): void {
    this.subs.forEach((s) => s.unsubscribe());
  }
}
