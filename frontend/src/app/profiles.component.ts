import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService, Perfil } from './api.service';

const AVATAR_GRADIENTS = [
  'linear-gradient(135deg, #e50914, #991b1b)',
  'linear-gradient(135deg, #2563eb, #1e40af)',
  'linear-gradient(135deg, #059669, #065f46)',
  'linear-gradient(135deg, #d97706, #92400e)',
  'linear-gradient(135deg, #7c3aed, #4c1d95)',
];

@Component({
  selector: 'app-profiles',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="container" style="max-width:960px;">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:28px;">
        <div>
          <h2 style="margin:0; font-size:28px;">
            {{ modoAdministrar ? 'Administrar perfiles' : '¿Quién está viendo ahora?' }}
          </h2>
          <p style="color:var(--muted); margin:4px 0 0; font-size:14px;">
            {{
              modoAdministrar
                ? 'Edita el nombre, clasificación parental (RN-05) o NIP de cada perfil.'
                : 'Selecciona un perfil para continuar.'
            }}
          </p>
        </div>

        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          <button
            class="btn"
            [ngClass]="modoAdministrar ? 'btn-primary' : 'btn-secondary'"
            (click)="modoAdministrar = !modoAdministrar"
          >
            {{ modoAdministrar ? 'Listo' : 'Administrar perfiles' }}
          </button>
          <button class="btn btn-primary" (click)="mostrarForm = !mostrarForm">
            {{ mostrarForm ? 'Cancelar' : '+ Agregar perfil' }}
          </button>
        </div>
      </div>

      <div *ngIf="mensaje" class="alert alert-ok">{{ mensaje }}</div>
      <div *ngIf="error" class="alert alert-error">{{ error }}</div>

      <!-- Formulario crear perfil -->
      <div *ngIf="mostrarForm" class="card" style="margin-bottom:24px;">
        <h3 style="margin-top:0;">Agregar perfil (máximo 5 por cuenta)</h3>
        <form (ngSubmit)="crearPerfil()" class="grid-3">
          <label class="label">
            Nombre del perfil
            <input class="input" [(ngModel)]="nuevoNombre" name="nuevoNombre" placeholder="Ej. Sofía" required />
          </label>
          <label class="label">
            Fecha de nacimiento
            <input class="input" type="date" [(ngModel)]="nuevaFecha" name="nuevaFecha" required />
          </label>
          <label class="label">
            NIP parental opcional (4 dígitos)
            <input class="input" maxlength="4" pattern="[0-9]{4}" [(ngModel)]="nuevoNip" name="nuevoNip" placeholder="1234" />
          </label>
          <div>
            <button class="btn btn-primary" type="submit">Guardar Perfil</button>
          </div>
        </form>
      </div>

      <!-- Cuadrícula de perfiles estilo Netflix -->
      <div class="grid-3">
        <div
          *ngFor="let p of perfiles; let i = index"
          class="card"
          (click)="alHacerClicPerfil(p)"
          style="text-align:center; padding:26px 18px; cursor:pointer; transition:transform 0.18s ease, border-color 0.18s ease;"
          [style.borderColor]="api.perfilActivo?.id === p.id ? 'var(--primary)' : 'var(--border)'"
          onmouseover="this.style.transform='translateY(-4px)'"
          onmouseout="this.style.transform='none'"
        >
          <!-- Avatar cuadrado con inicial y gradiente -->
          <div
            style="width:88px; height:88px; border-radius:16px; margin:0 auto 14px; display:flex; align-items:center; justify-content:center; font-size:34px; font-weight:800; color:#fff; position:relative; box-shadow:0 10px 24px rgba(0,0,0,0.45);"
            [style.background]="avatarBg(i)"
          >
            {{ limpiarNombre(p.nombre).charAt(0).toUpperCase() }}

            <div
              *ngIf="modoAdministrar"
              style="position:absolute; inset:0; background:rgba(0,0,0,0.62); border-radius:16px; display:flex; align-items:center; justify-content:center; font-size:22px;"
            >
              ✎
            </div>
          </div>

          <h3 style="margin:0 0 8px; font-size:19px;">{{ limpiarNombre(p.nombre) }}</h3>

          <div style="display:flex; justify-content:center; gap:6px; flex-wrap:wrap; margin-bottom:10px;">
            <span class="badge badge-info" translate="no">{{ p.clasificacion_maxima }}</span>
            <span *ngIf="p.tiene_nip" class="badge badge-warn" translate="no">🔒 NIP</span>
          </div>

          <div style="font-size:12px; color:var(--muted);">
            {{ modoAdministrar ? 'Haz clic para editar perfil' : 'Entrar al catálogo' }}
          </div>
        </div>
      </div>

      <!-- Modal Editar Perfil (estilo Netflix: el titular no tiene botón de eliminar) -->
      <div *ngIf="perfilEditando" class="modal-backdrop">
        <div class="card" style="max-width:420px; width:100%;">
          <h3 style="margin-top:0;">Editar perfil</h3>

          <label class="label">
            Nombre
            <input class="input" [(ngModel)]="editNombre" required />
          </label>

          <label class="label">
            Clasificación máxima permitida (RN-05)
            <select class="select" [(ngModel)]="editClasif">
              <option value="TODOS">TODOS (Infantil)</option>
              <option value="MAS_12">MAS_12</option>
              <option value="MAS_15">MAS_15</option>
              <option value="MAS_18">MAS_18 (Todos los públicos)</option>
            </select>
          </label>

          <label class="label">
            Cambiar NIP parental (opcional, 4 dígitos)
            <input class="input" type="password" maxlength="4" [(ngModel)]="editNip" placeholder="Dejar vacío para mantener" />
          </label>

          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-top:18px; flex-wrap:wrap;">
            <!-- Solo perfiles secundarios muestran botón Eliminar -->
            <button
              *ngIf="!perfilEditando.es_titular"
              type="button"
              class="btn btn-danger"
              (click)="eliminar(perfilEditando)"
            >
              Eliminar perfil
            </button>
            <span *ngIf="perfilEditando.es_titular" style="font-size:12px; color:var(--muted);">
              Perfil principal de la cuenta
            </span>

            <div style="display:flex; gap:8px; margin-left:auto;">
              <button type="button" class="btn btn-secondary" (click)="perfilEditando = null">Cancelar</button>
              <button type="button" class="btn btn-primary" (click)="guardarEdicion()">Guardar</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class ProfilesComponent implements OnInit {
  perfiles: Perfil[] = [];
  modoAdministrar = false;
  mostrarForm = false;
  nuevoNombre = '';
  nuevaFecha = '';
  nuevoNip = '';

  perfilEditando: Perfil | null = null;
  editNombre = '';
  editClasif: 'TODOS' | 'MAS_12' | 'MAS_15' | 'MAS_18' = 'MAS_18';
  editNip = '';

  mensaje = '';
  error = '';

  constructor(public api: ApiService, private router: Router) {}

  ngOnInit(): void {
    this.cargar();
  }

  limpiarNombre(nombre: string): string {
    return (nombre || '').replace(/\s*\(Titular\)\s*/gi, '').trim();
  }

  avatarBg(index: number): string {
    return AVATAR_GRADIENTS[index % AVATAR_GRADIENTS.length];
  }

  cargar(): void {
    this.api.getProfiles().subscribe({
      next: (list) => {
        this.perfiles = list;
        if (!this.api.perfilActivo && list.length > 0) {
          this.api.setPerfilActivo(list[0]);
        }
      },
      error: (err) => (this.error = err?.error?.detail || 'Error al cargar perfiles'),
    });
  }

  alHacerClicPerfil(p: Perfil): void {
    if (this.modoAdministrar) {
      this.abrirEditar(p);
    } else {
      this.api.setPerfilActivo(p);
      this.router.navigate(['/browse']);
    }
  }

  abrirEditar(p: Perfil): void {
    this.error = '';
    this.mensaje = '';
    this.perfilEditando = p;
    this.editNombre = this.limpiarNombre(p.nombre);
    this.editClasif = p.clasificacion_maxima;
    this.editNip = '';
  }

  guardarEdicion(): void {
    if (!this.perfilEditando) return;
    const target = this.perfilEditando;
    this.error = '';

    this.api
      .updateProfile(target.id, {
        nombre: this.editNombre,
        clasificacion_maxima: this.editClasif,
      })
      .subscribe({
        next: (actualizado) => {
          if (this.api.perfilActivo?.id === actualizado.id) {
            this.api.setPerfilActivo(actualizado);
          }
          if (this.editNip.trim().length === 4) {
            this.api.setProfileNip(target.id, this.editNip.trim()).subscribe({
              next: () => {
                this.mensaje = `Perfil "${actualizado.nombre}" y NIP actualizados.`;
                this.perfilEditando = null;
                this.cargar();
              },
              error: (err) => (this.error = err?.error?.detail || 'NIP inválido (deben ser 4 dígitos)'),
            });
          } else {
            this.mensaje = `Perfil "${actualizado.nombre}" actualizado.`;
            this.perfilEditando = null;
            this.cargar();
          }
        },
        error: (err) => (this.error = err?.error?.detail || 'No se pudo actualizar el perfil'),
      });
  }

  crearPerfil(): void {
    this.error = '';
    this.api
      .createProfile({
        nombre: this.nuevoNombre,
        fecha_nacimiento: this.nuevaFecha,
        nip: this.nuevoNip || null,
      })
      .subscribe({
        next: (creado) => {
          this.mensaje = `Perfil "${creado.nombre}" creado con clasificación ${creado.clasificacion_maxima}.`;
          this.nuevoNombre = '';
          this.nuevaFecha = '';
          this.nuevoNip = '';
          this.mostrarForm = false;
          this.cargar();
        },
        error: (err) => (this.error = err?.error?.detail || 'No se pudo crear el perfil'),
      });
  }

  eliminar(p: Perfil): void {
    this.api.deleteProfile(p.id).subscribe({
      next: () => {
        if (this.api.perfilActivo?.id === p.id) {
          this.api.setPerfilActivo(null);
        }
        this.perfilEditando = null;
        this.mensaje = `Perfil "${this.limpiarNombre(p.nombre)}" eliminado.`;
        this.cargar();
      },
      error: (err) => (this.error = err?.error?.detail || 'No se pudo eliminar'),
    });
  }
}