import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NavigationEnd, Router, RouterModule } from '@angular/router';
import { filter } from 'rxjs';
import { ApiService } from './api.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <header *ngIf="api.token && !esLogin" style="background:rgba(11,13,20,0.92); backdrop-filter:blur(10px); border-bottom:1px solid var(--border); position:sticky; top:0; z-index:40;">
      <div class="container" style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; padding-top:12px; padding-bottom:12px;">
        <div style="display:flex; align-items:center; gap:22px;">
          <a routerLink="/browse" translate="no" style="font-weight:900; font-size:22px; color:var(--primary); letter-spacing:1px;">
            STREAM<span style="color:#fff;">E4</span>
          </a>
          <nav style="display:flex; gap:10px; font-size:14px;">
            <a routerLink="/browse" routerLinkActive="badge-info" class="badge">Catálogo</a>
            <a routerLink="/profiles" routerLinkActive="badge-info" class="badge">Perfiles</a>
            <a routerLink="/subscription" routerLinkActive="badge-info" class="badge">Suscripción</a>
            <a *ngIf="api.cuenta?.rol === 'ADMIN'" routerLink="/admin" routerLinkActive="badge-warn" class="badge">
              Admin Editorial
            </a>
          </nav>
        </div>

        <div style="display:flex; align-items:center; gap:10px; font-size:13px;">
          <span class="badge badge-info" translate="no">Región: {{ api.cuenta?.pais_iso }}</span>
          <a
            *ngIf="api.perfilActivo"
            routerLink="/profiles"
            title="Cambiar de perfil"
            class="badge badge-ok"
            translate="no"
            style="cursor:pointer; text-decoration:none;"
          >
            {{ nombrePerfilLimpio() }} · {{ api.perfilActivo.clasificacion_maxima }}
          </a>
          <button class="btn btn-secondary" style="padding:6px 12px; font-size:12px;" (click)="salir()">
            Salir
          </button>
        </div>
      </div>
    </header>

    <main>
      <router-outlet></router-outlet>
    </main>
  `,
})
export class AppComponent {
  esLogin = false;

  constructor(public api: ApiService, private router: Router) {
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => {
        this.esLogin = e.urlAfterRedirects.startsWith('/login');
      });
  }

  nombrePerfilLimpio(): string {
    return (this.api.perfilActivo?.nombre || '').replace(/\s*\(Titular\)\s*/gi, '').trim();
  }

  salir(): void {
    this.api.logout();
    this.router.navigate(['/login']);
  }
}