import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService, Contenido } from './api.service';

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="container">
      <h2 style="margin-top:0;">Panel Editorial y Licencias por País (SS-06 / SS-07)</h2>

      <div *ngIf="mensaje" class="alert alert-ok">{{ mensaje }}</div>
      <div *ngIf="error" class="alert alert-error">{{ error }}</div>

      <div class="card" style="margin-bottom:24px;">
        <h3 style="margin-top:0;">Publicar nuevo título en catálogo</h3>
        <form (ngSubmit)="crear()" class="grid-2">
          <label class="label">
            Título
            <input class="input" [(ngModel)]="titulo" name="titulo" required />
          </label>
          <label class="label">
            Categoría
            <select class="select" [(ngModel)]="categoria" name="categoria">
              <option value="Acción">Acción</option>
              <option value="Ciencia Ficción">Ciencia Ficción</option>
              <option value="Animación">Animación</option>
              <option value="Aventura">Aventura</option>
              <option value="Documental">Documental</option>
              <option value="Suspenso">Suspenso</option>
            </select>
          </label>
          <label class="label">
            Clasificación (RN-05)
            <select class="select" [(ngModel)]="clasificacion" name="clasificacion">
              <option value="TODOS">TODOS</option>
              <option value="MAS_12">MAS_12</option>
              <option value="MAS_15">MAS_15</option>
              <option value="MAS_18">MAS_18</option>
            </select>
          </label>
          <label class="label">
            Duración (segundos)
            <input class="input" type="number" [(ngModel)]="duracionSeg" name="duracionSeg" required />
          </label>
          <label class="label" style="grid-column:1 / -1;">
            URL Stream HLS (.m3u8)
            <input class="input" [(ngModel)]="urlStream" name="urlStream" required />
          </label>
          <label class="label" style="grid-column:1 / -1;">
            Sinopsis
            <input class="input" [(ngModel)]="sinopsis" name="sinopsis" />
          </label>
          <div>
            <button class="btn btn-primary" type="submit">Agregar Título</button>
          </div>
        </form>
      </div>

      <div class="grid-2">
        <div *ngFor="let c of contenidos" class="card">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <h3 style="margin:0;">{{ c.titulo }}</h3>
            <span class="badge" [ngClass]="c.activo ? 'badge-ok' : 'badge-danger'">
              {{ c.activo ? 'ACTIVO' : 'INACTIVO' }}
            </span>
          </div>
          <p style="font-size:13px; color:var(--muted);">{{ c.sinopsis }}</p>
          <div style="margin-bottom:12px;">
            <span class="badge">{{ c.categoria }}</span>
            <span class="badge" style="margin-left:6px;">{{ c.clasificacion }}</span>
            <span *ngFor="let p of c.publicaciones" translate="no" class="badge badge-info" style="margin-left:6px;">
              Licencia {{ p.codigo_pais }}
            </span>
          </div>

          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button class="btn btn-secondary" (click)="toggleActivo(c)">
              {{ c.activo ? 'Desactivar' : 'Activar' }}
            </button>
            <button class="btn btn-secondary" (click)="togglePais(c, 'MX')">
              {{ tienePais(c, 'MX') ? 'Quitar MX' : 'Licenciar MX' }}
            </button>
            <button class="btn btn-secondary" (click)="togglePais(c, 'US')">
              {{ tienePais(c, 'US') ? 'Quitar US' : 'Licenciar US' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class AdminComponent implements OnInit {
  contenidos: Contenido[] = [];
  titulo = '';
  categoria = 'Ciencia Ficción';
  sinopsis = 'Estreno de prueba para demostración RUP';
  clasificacion = 'MAS_12';
  urlStream = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';
  duracionSeg = 3600;
  mensaje = '';
  error = '';

  constructor(private api: ApiService) {}

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.api.adminGetContents().subscribe({
      next: (list) => (this.contenidos = list),
      error: (err) => (this.error = err?.error?.detail || 'Acceso exclusivo para administradores'),
    });
  }

  crear(): void {
    this.error = '';
    this.api
      .adminCreateContent({
        titulo: this.titulo,
        sinopsis: this.sinopsis,
        categoria: this.categoria,
        duracion_seg: this.duracionSeg,
        clasificacion: this.clasificacion,
        url_stream: this.urlStream,
        activo: true,
      })
      .subscribe({
        next: () => {
          this.mensaje = 'Título creado. Asígnale licencia MX o US abajo.';
          this.titulo = '';
          this.cargar();
        },
        error: (err) => (this.error = err?.error?.detail || 'Error al crear título'),
      });
  }

  toggleActivo(c: Contenido): void {
    this.api.adminToggleContent(c.id, !c.activo).subscribe(() => this.cargar());
  }

  tienePais(c: Contenido, pais: string): boolean {
    return c.publicaciones.some((p) => p.codigo_pais === pais);
  }

  togglePais(c: Contenido, pais: string): void {
    if (this.tienePais(c, pais)) {
      this.api.adminDeletePublication(c.id, pais).subscribe(() => this.cargar());
    } else {
      this.api.adminUpsertPublication(c.id, pais).subscribe(() => this.cargar());
    }
  }
}