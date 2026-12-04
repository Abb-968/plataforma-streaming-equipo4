import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { ApiService, Contenido } from './api.service';

const ORDEN_CLASIF: Record<string, number> = {
  TODOS: 0,
  MAS_12: 1,
  MAS_15: 2,
  MAS_18: 3,
};

const GRADIENTES_CATEGORIA: Record<string, string> = {
  'Ciencia Ficción': 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 55%, #312e81 100%)',
  'Acción': 'linear-gradient(135deg, #1f1115 0%, #7f1d1d 55%, #991b1b 100%)',
  'Animación': 'linear-gradient(135deg, #064e3b 0%, #047857 55%, #0284c7 100%)',
  'Aventura': 'linear-gradient(135deg, #451a03 0%, #b45309 55%, #d97706 100%)',
  'Documental': 'linear-gradient(135deg, #042f2e 0%, #0f766e 55%, #1d4ed8 100%)',
  'Suspenso': 'linear-gradient(135deg, #18181b 0%, #3f3f46 55%, #581c87 100%)',
};

@Component({
  selector: 'app-catalog',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  template: `
    <div class="container">
      <!-- Hero Banner Destacado -->
      <section
        *ngIf="destacado"
        style="border-radius:16px; padding:36px 32px; margin-bottom:24px; border:1px solid var(--border); position:relative; overflow:hidden;"
        [style.background]="fondoCategoria(destacado.categoria)"
      >
        <div style="max-width:620px; position:relative; z-index:2;">
          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px;">
            <span class="badge badge-warn">★ Destacado en {{ api.cuenta?.pais_iso }}</span>
            <span class="badge">{{ destacado.categoria }}</span>
            <span class="badge" translate="no">{{ destacado.clasificacion }}</span>
            <span class="badge">{{ formatearDuracion(destacado.duracion_seg) }}</span>
          </div>
          <h1 style="margin:0 0 10px; font-size:34px; line-height:1.15;">{{ destacado.titulo }}</h1>
          <p style="color:#e2e8f0; font-size:15px; line-height:1.5; margin:0 0 20px;">
            {{ destacado.sinopsis }}
          </p>
          <div style="display:flex; gap:12px; flex-wrap:wrap;">
            <button class="btn btn-primary" style="padding:12px 24px; font-size:15px;" (click)="intentarReproducir(destacado)">
              ▶ Reproducir ahora
            </button>
            <a routerLink="/profiles" class="btn btn-secondary">
              Cambiar perfil ({{ api.perfilActivo?.nombre }})
            </a>
          </div>
        </div>
      </section>

      <!-- Barra de Telemetría en Tiempo Real (Redis + Reglas) -->
      <div class="card" style="margin-bottom:20px; padding:14px 18px; display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:12px;">
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <span class="badge badge-info" translate="no">Región RN-03: {{ api.cuenta?.pais_iso }}</span>
          <span class="badge badge-ok" translate="no">Pantallas Redis RN-02: {{ pantallasEnUso }}</span>
          <span class="badge" translate="no">Dispositivo: {{ api.dispositivoId }}</span>
        </div>
        <button class="btn btn-secondary" style="font-size:12px; padding:6px 12px;" (click)="simularOtroDispositivo()">
          Simular 2do dispositivo
        </button>
      </div>

      <!-- Carrusel Continuar Viendo -->
      <section *ngIf="continuarViendo.length > 0" style="margin-bottom:28px;">
        <h3 style="margin:0 0 12px;">Continuar viendo ({{ api.perfilActivo?.nombre }})</h3>
        <div class="grid-3">
          <div
            *ngFor="let h of continuarViendo"
            class="card"
            style="padding:14px; display:flex; flex-direction:column; justify-content:space-between; gap:10px;"
          >
            <div>
              <div style="display:flex; justify-content:space-between; align-items:center; font-size:13px; margin-bottom:8px;">
                <strong>{{ h.titulo }}</strong>
                <span style="color:var(--muted);">Min {{ formatearMinSeg(h.posicion_final_seg) }}</span>
              </div>
              <div style="height:5px; background:#2a344a; border-radius:4px; overflow:hidden;">
                <div style="height:100%; background:var(--primary);" [style.width.%]="calcularProgreso(h)"></div>
              </div>
            </div>

            <button
              class="btn btn-secondary"
              style="width:100%; padding:7px 12px; font-size:13px;"
              (click)="reanudarDesdeHistorial(h)"
            >
              ▶ Continuar viendo
            </button>
          </div>
        </div>
      </section>

      <!-- Píldoras de Categorías + Buscador -->
      <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:12px; margin-bottom:20px;">
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button
            *ngFor="let cat of categorias"
            class="btn"
            style="padding:7px 14px; font-size:13px; border-radius:999px;"
            [ngClass]="categoriaSeleccionada === cat ? 'btn-primary' : 'btn-secondary'"
            (click)="seleccionarCategoria(cat)"
          >
            {{ cat }}
          </button>
        </div>

        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <input
            class="input"
            style="width:230px; margin-top:0;"
            [(ngModel)]="busqueda"
            (ngModelChange)="buscar()"
            placeholder="Buscar título..."
          />
          <select class="select" style="width:170px; margin-top:0;" [(ngModel)]="filtroClasif" (ngModelChange)="buscar()">
            <option value="">Clasificación: Todas</option>
            <option value="TODOS">TODOS</option>
            <option value="MAS_12">MAS_12</option>
            <option value="MAS_15">MAS_15</option>
            <option value="MAS_18">MAS_18</option>
          </select>
        </div>
      </div>

      <div *ngIf="error" class="alert alert-error">{{ error }}</div>

      <!-- Catálogo en Tarjetas Visuales -->
      <div class="grid-3">
        <div
          *ngFor="let item of contenidos"
          class="card"
          style="padding:0; overflow:hidden; display:flex; flex-direction:column; justify-content:space-between; transition:transform 0.18s ease;"
        >
          <div>
            <!-- Carátula Visual Temática -->
            <div
              style="height:135px; padding:14px; display:flex; flex-direction:column; justify-content:space-between;"
              [style.background]="fondoCategoria(item.categoria)"
            >
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <span class="badge" style="background:rgba(0,0,0,0.55);">{{ item.categoria }}</span>
                <span class="badge" translate="no" [ngClass]="requiereNip(item) ? 'badge-danger' : 'badge-ok'" style="background:rgba(0,0,0,0.65);">
                  {{ item.clasificacion }} {{ requiereNip(item) ? '🔒 NIP' : '' }}
                </span>
              </div>
              <div style="font-size:12px; color:#e2e8f0; font-weight:600;">
                {{ formatearDuracion(item.duracion_seg) }} · HD / HLS
              </div>
            </div>

            <div style="padding:16px 18px 8px;">
              <h3 style="margin:0 0 8px; font-size:18px;">{{ item.titulo }}</h3>
              <p style="font-size:13px; color:var(--muted); line-height:1.45; margin:0;">
                {{ item.sinopsis || 'Sin sinopsis disponible.' }}
              </p>
            </div>
          </div>

          <div style="padding:12px 18px 18px;">
            <div style="margin-bottom:12px;">
              <span *ngFor="let pub of item.publicaciones" translate="no" class="badge badge-info" style="margin-right:4px; font-size:11px;">
                {{ pub.codigo_pais }}
              </span>
            </div>
            <button class="btn btn-primary" style="width:100%;" (click)="intentarReproducir(item)">
              ▶ Reproducir ahora
            </button>
          </div>
        </div>
      </div>

      <!-- Modal NIP Parental (RN-05) -->
      <div *ngIf="tituloPendienteNip" class="modal-backdrop">
        <div class="card" style="max-width:380px; width:100%;">
          <h3 style="margin-top:0; color:#fcd34d;">Control Parental (RN-05)</h3>
          <p style="font-size:13px; color:var(--muted);">
            <strong>{{ tituloPendienteNip.titulo }}</strong> ({{ tituloPendienteNip.clasificacion }}) requiere autorización para el perfil
            <strong>{{ api.perfilActivo?.nombre }}</strong>.
          </p>
          <label class="label">
            Ingresa el NIP parental de 4 dígitos (demo: 1234)
            <input class="input" type="password" maxlength="4" [(ngModel)]="nipModal" placeholder="••••" />
          </label>
          <div style="display:flex; gap:8px; justify-content:flex-end;">
            <button class="btn btn-secondary" (click)="tituloPendienteNip = null">Cancelar</button>
            <button class="btn btn-primary" (click)="confirmarNipYReproducir()">Desbloquear</button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class CatalogComponent implements OnInit {
  contenidos: Contenido[] = [];
  catalogoCompleto: Contenido[] = [];
  destacado: Contenido | null = null;
  continuarViendo: any[] = [];
  categorias = ['Todas', 'Acción', 'Ciencia Ficción', 'Animación', 'Aventura', 'Documental', 'Suspenso'];
  categoriaSeleccionada = 'Todas';
  busqueda = '';
  filtroClasif = '';
  pantallasEnUso = 0;
  error = '';
  tituloPendienteNip: Contenido | null = null;
  nipModal = '';

  constructor(public api: ApiService, private router: Router) {}

  ngOnInit(): void {
    this.buscar();
    this.cargarEstado();
  }

  seleccionarCategoria(cat: string): void {
    this.categoriaSeleccionada = cat;
    this.buscar();
  }

  buscar(): void {
    const catParam = this.categoriaSeleccionada === 'Todas' ? '' : this.categoriaSeleccionada;
    this.api.getCatalog(this.busqueda, this.filtroClasif, catParam).subscribe({
      next: (list) => {
        this.contenidos = list;
        if (!this.busqueda && !this.filtroClasif && !catParam) {
          this.catalogoCompleto = list;
        }
        if (!this.destacado && list.length > 0) {
          this.destacado = list[0];
        }
      },
      error: (err) => (this.error = err?.error?.detail || 'Error al cargar catálogo'),
    });
  }

  cargarEstado(): void {
    this.api.getActiveScreens().subscribe({
      next: (res) => (this.pantallasEnUso = res.pantallas_en_uso),
    });
    this.api.getHistory(this.api.perfilActivo?.id).subscribe({
      next: (h) => {
        this.continuarViendo = h.filter((x) => !x.completado && x.posicion_final_seg > 0).slice(0, 3);
      },
    });
  }

  fondoCategoria(cat: string): string {
    return GRADIENTES_CATEGORIA[cat] || 'linear-gradient(135deg, #1e293b 0%, #334155 100%)';
  }

  calcularProgreso(h: any): number {
    const ref = this.catalogoCompleto.find((c) => c.id === h.contenido_id)
      || this.contenidos.find((c) => c.id === h.contenido_id);
    const total = ref?.duracion_seg || 600;
    return Math.min(100, Math.max(8, Math.round((h.posicion_final_seg / total) * 100)));
  }

  simularOtroDispositivo(): void {
    this.api.regenerarDispositivoId();
  }

  requiereNip(item: Contenido): boolean {
    const perfil = this.api.perfilActivo;
    if (!perfil) return false;
    return (ORDEN_CLASIF[item.clasificacion] ?? 3) > (ORDEN_CLASIF[perfil.clasificacion_maxima] ?? 0);
  }

  intentarReproducir(item: Contenido): void {
    if (!this.api.perfilActivo) {
      this.router.navigate(['/profiles']);
      return;
    }
    if (this.requiereNip(item)) {
      this.tituloPendienteNip = item;
      this.nipModal = '';
      return;
    }
    this.router.navigate(['/watch', item.id]);
  }

  reanudarDesdeHistorial(h: any): void {
    const item = this.catalogoCompleto.find((c) => c.id === h.contenido_id)
      || this.contenidos.find((c) => c.id === h.contenido_id);
    if (item) {
      this.intentarReproducir(item);
      return;
    }
    if (!this.api.perfilActivo) {
      this.router.navigate(['/profiles']);
      return;
    }
    this.router.navigate(['/watch', h.contenido_id]);
  }

  confirmarNipYReproducir(): void {
    if (!this.tituloPendienteNip) return;
    const id = this.tituloPendienteNip.id;
    const nip = this.nipModal;
    this.tituloPendienteNip = null;
    this.router.navigate(['/watch', id], { state: { nip } });
  }

  formatearDuracion(seg: number): string {
    return `${Math.floor(seg / 60)} min`;
  }

  formatearMinSeg(seg: number): string {
    const m = Math.floor(seg / 60);
    const s = seg % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }
}