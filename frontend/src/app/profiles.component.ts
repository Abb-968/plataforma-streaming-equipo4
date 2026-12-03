import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService, Perfil } from './api.service';

@Component({
  selector: 'app-profiles',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="container">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px;">
        <div>
          <h2 style="margin:0;">¿Quién está viendo ahora?</h2>
          <p style="color:var(--muted); margin:4px 0 0;">Selecciona un perfil para aplicar control parental (RN-05).</p>
        </div>
        <button class="btn btn-primary" (click)="mostrarCrear = !mostrarCrear">
          {{ mostrarCrear ? 'Cerrar formulario' : '+ Nuevo Perfil' }}
        </button>
      </div>

      <div *ngIf="mensaje" class="alert alert-ok">{{ mensaje }}</div>
      <div *ngIf="error" class="alert alert-error">{{ error }}</div>

      <div *ngIf="mostrarCrear" class="card" style="margin-bottom:24px;">
        <h3 style="margin-top:0;">Crear perfil adicional (máximo 5)</h3>
        <form (ngSubmit)="crearPerfil()" class="grid-3">
          <label class="label">
            Nombre del perfil
            <input class="input" [(ngModel)]="nuevoNombre" name="nuevoNombre" required placeholder="Ej. Peques" />
          </label>
          <label class="label">
            Fecha de nacimiento
            <input class="input" type="date" [(ngModel)]="nuevaFecha" name="nuevaFecha" required />
          </label>
          <label class="label">
            NIP parental opcional (4 dígitos)
            <input class="input" type="password" maxlength="4" [(ngModel)]="nuevoNip" name="nuevoNip" placeholder="1234" />
          </label>
          <div>
            <button class="btn btn-primary" type="submit">Guardar Perfil</button>
          </div>
        </form>
      </div>

      <div class="grid-3">
        <div *ngFor="let p of perfiles" class="card" [style.border-color]="api.perfilActivo?.id === p.id ? 'var(--primary)' : 'var(--border)'">
          <div style="display:flex; justify-content:space-between; align-items:start;">
            <div>
              <h3 style="margin:0 0 6px;">{{ p.nombre }}</h3>
              <span class="badge badge-info">{{ p.clasificacion_maxima }}</span>
              <span *ngIf="p.es_titular" class="badge badge-ok" style="margin-left:6px;">Titular</span>
              <span *ngIf="p.tiene_nip" class="badge badge-warn" style="margin-left:6px;">NIP Activo</span>
            </div>
          </div>

          <p style="font-size:13px; color:var(--muted); margin:12px 0;">
            Nacimiento: {{ p.fecha_nacimiento || 'N/A' }}
          </p>

          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:12px;">
            <button class="btn btn-primary" style="flex:1;" (click)="usarPerfil(p)">
              Entrar al catálogo
            </button>
            <button class="btn btn-secondary" (click)="abrirConfigNip(p)">
              NIP
            </button>
            <button *ngIf="!p.es_titular" class="btn btn-danger" (click)="eliminar(p)">
              Eliminar
            </button>
          </div>
        </div>
      </div>

      <!-- Modal configurar NIP -->
      <div *ngIf="perfilEditandoNip" class="modal-backdrop">
        <div class="card" style="max-width:360px; width:100%;">
          <h3 style="margin-top:0;">Configurar NIP para {{ perfilEditandoNip.nombre }}</h3>
          <label class="label">
            Nuevo NIP de 4 dígitos
            <input class="input" type="password" maxlength="4" [(ngModel)]="nipInput" placeholder="1234" />
          </label>
          <div style="display:flex; gap:8px; justify-content:flex-end;">
            <button class="btn btn-secondary" (click)="perfilEditandoNip = null">Cancelar</button>
            <button class="btn btn-primary" (click)="guardarNip()">Guardar NIP</button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class ProfilesComponent implements OnInit {
  perfiles: Perfil[] = [];
  mostrarCrear = false;
  nuevoNombre = '';
  nuevaFecha = '2016-06-10';
  nuevoNip = '';
  perfilEditandoNip: Perfil | null = null;
  nipInput = '';
  mensaje = '';
  error = '';

  constructor(public api: ApiService, private router: Router) {}

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.api.getProfiles().subscribe({
      next: (list) => {
        this.perfiles = list;
        if (!this.api.perfilActivo && list.length) {
          this.api.setPerfilActivo(list[0]);
        }
      },
      error: (err) => (this.error = err?.error?.detail || 'Error al cargar perfiles'),
    });
  }

  usarPerfil(p: Perfil): void {
    this.api.setPerfilActivo(p);
    this.router.navigate(['/browse']);
  }

  crearPerfil(): void {
    this.error = '';
    this.mensaje = '';
    this.api
      .createProfile({
        nombre: this.nuevoNombre,
        fecha_nacimiento: this.nuevaFecha,
        nip: this.nuevoNip || null,
      })
      .subscribe({
        next: () => {
          this.mensaje = 'Perfil creado correctamente';
          this.nuevoNombre = '';
          this.nuevoNip = '';
          this.mostrarCrear = false;
          this.cargar();
        },
        error: (err) => (this.error = err?.error?.detail || 'No se pudo crear el perfil'),
      });
  }

  abrirConfigNip(p: Perfil): void {
    this.perfilEditandoNip = p;
    this.nipInput = '';
  }

  guardarNip(): void {
    if (!this.perfilEditandoNip) return;
    this.api.setProfileNip(this.perfilEditandoNip.id, this.nipInput).subscribe({
      next: () => {
        this.mensaje = `NIP actualizado para ${this.perfilEditandoNip?.nombre}`;
        this.perfilEditandoNip = null;
        this.cargar();
      },
      error: (err) => (this.error = err?.error?.detail || 'Error al configurar NIP (deben ser 4 dígitos)'),
    });
  }

  eliminar(p: Perfil): void {
    this.api.deleteProfile(p.id).subscribe({
      next: () => {
        this.mensaje = 'Perfil eliminado';
        this.cargar();
      },
      error: (err) => (this.error = err?.error?.detail || 'No se pudo eliminar'),
    });
  }
}