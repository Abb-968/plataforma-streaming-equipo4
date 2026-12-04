import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from './api.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div
      style="min-height:100vh; display:flex; align-items:center; justify-content:center; padding:24px 16px; background:radial-gradient(circle at top, #182036 0%, #0b0d14 65%);"
    >
      <div style="width:100%; max-width:460px;">
        <!-- Cabecera de marca -->
        <div style="text-align:center; margin-bottom:24px;">
          <h1
            translate="no"
            style="margin:0; font-size:36px; font-weight:900; letter-spacing:1.5px; color:var(--primary);"
          >
            STREAM<span style="color:#fff;">E4</span>
          </h1>
          <p style="color:var(--muted); font-size:14px; margin:6px 0 0;">
            Plataforma de Streaming — Equipo 4
          </p>
        </div>

        <!-- Tarjeta principal -->
        <div
          class="card"
          style="padding:26px; box-shadow:0 20px 45px rgba(0, 0, 0, 0.55); border-color:#263047;"
        >
          <!-- Selector de modo -->
          <div
            style="display:grid; grid-template-columns:1fr 1fr; gap:8px; background:var(--bg); padding:5px; border-radius:10px; border:1px solid var(--border); margin-bottom:20px;"
          >
            <button
              type="button"
              class="btn"
              [ngClass]="modo === 'login' ? 'btn-primary' : 'btn-secondary'"
              style="border:none;"
              (click)="cambiarModo('login')"
            >
              Iniciar Sesión
            </button>
            <button
              type="button"
              class="btn"
              [ngClass]="modo === 'register' ? 'btn-primary' : 'btn-secondary'"
              style="border:none;"
              (click)="cambiarModo('register')"
            >
              Crear Cuenta
            </button>
          </div>

          <!-- Alerta de error formateada -->
          <div *ngIf="error" class="alert alert-error" style="line-height:1.45;">
            {{ error }}
          </div>

          <!-- Formulario de Inicio de Sesión -->
          <form *ngIf="modo === 'login'" (ngSubmit)="entrar()">
            <label class="label">
              Correo electrónico
              <input
                class="input"
                type="email"
                [(ngModel)]="correo"
                name="correo"
                placeholder="correo@ejemplo.com"
                required
              />
            </label>

            <label class="label">
              Contraseña
              <input
                class="input"
                type="password"
                [(ngModel)]="password"
                name="password"
                placeholder="••••••••"
                required
              />
            </label>

            <button
              type="submit"
              class="btn btn-primary"
              style="width:100%; margin-top:8px; padding:12px;"
              [disabled]="cargando"
            >
              {{ cargando ? 'Ingresando...' : 'Entrar a la plataforma' }}
            </button>
          </form>

          <!-- Formulario de Registro -->
          <form *ngIf="modo === 'register'" (ngSubmit)="registrar()">
            <label class="label">
              Nombre del perfil titular
              <input
                class="input"
                type="text"
                [(ngModel)]="nombreTitular"
                name="nombreTitular"
                placeholder="Ej. Abigail"
                required
              />
            </label>

            <label class="label">
              Correo electrónico
              <input
                class="input"
                type="email"
                [(ngModel)]="correo"
                name="correo"
                placeholder="tu.correo@ejemplo.com"
                required
              />
            </label>

            <label class="label">
              Contraseña (mínimo 6 caracteres)
              <input
                class="input"
                type="password"
                [(ngModel)]="password"
                name="password"
                placeholder="Mínimo 6 caracteres"
                required
              />
            </label>

            <div class="grid-2" style="gap:12px;">
              <label class="label">
                País de región (RN-03)
                <select class="select" [(ngModel)]="paisIso" name="paisIso">
                  <option value="MX">México (MX)</option>
                  <option value="US">Estados Unidos (US)</option>
                </select>
              </label>

              <label class="label">
                Fecha de nacimiento
                <input
                  class="input"
                  type="date"
                  [(ngModel)]="fechaNac"
                  name="fechaNac"
                  required
                />
              </label>
            </div>

            <button
              type="submit"
              class="btn btn-primary"
              style="width:100%; margin-top:8px; padding:12px;"
              [disabled]="cargando"
            >
              {{ cargando ? 'Creando cuenta...' : 'Registrarme y elegir plan' }}
            </button>
          </form>

          <hr style="border:0; border-top:1px solid var(--border); margin:22px 0 16px;" />

          <!-- Accesos rápidos de demostración -->
          <div style="font-size:12px; color:var(--muted); margin-bottom:10px;">
            Accesos rápidos de demostración (contraseña:
            <strong translate="no" style="color:var(--text);">Demo1234!</strong>):
          </div>

          <div style="display:flex; flex-direction:column; gap:8px;">
            <button
              type="button"
              class="btn btn-secondary"
              style="justify-content:space-between; text-align:left;"
              (click)="demoLogin('suscriptor@equipo4.mx')"
            >
              <span>Suscriptor México · Plan Estándar (2 pantallas)</span>
              <span class="badge badge-ok" translate="no">MX</span>
            </button>

            <button
              type="button"
              class="btn btn-secondary"
              style="justify-content:space-between; text-align:left;"
              (click)="demoLogin('usuario.us@equipo4.com')"
            >
              <span>Suscriptor EE. UU. · Plan Básico (1 pantalla)</span>
              <span class="badge badge-info" translate="no">US</span>
            </button>

            <button
              type="button"
              class="btn btn-secondary"
              style="justify-content:space-between; text-align:left;"
              (click)="demoLogin('admin@equipo4.mx')"
            >
              <span>Administrador Editorial (SS-06 / SS-07)</span>
              <span class="badge badge-warn" translate="no">ADMIN</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class LoginComponent {
  modo: 'login' | 'register' = 'login';
  correo = 'suscriptor@equipo4.mx';
  password = 'Demo1234!';
  nombreTitular = 'Abigail';
  paisIso = 'MX';
  fechaNac = '2004-05-09';
  cargando = false;
  error = '';

  constructor(private api: ApiService, private router: Router) {}

  cambiarModo(nuevoModo: 'login' | 'register'): void {
    this.modo = nuevoModo;
    this.error = '';
    if (nuevoModo === 'register' && this.correo === 'suscriptor@equipo4.mx') {
      this.correo = '';
      this.password = '';
    } else if (nuevoModo === 'login' && !this.correo) {
      this.correo = 'suscriptor@equipo4.mx';
      this.password = 'Demo1234!';
    }
  }

  demoLogin(email: string): void {
    this.modo = 'login';
    this.correo = email;
    this.password = 'Demo1234!';
    this.entrar();
  }

  private extraerError(err: any, fallback: string): string {
    const detail = err?.error?.detail;
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail) && detail.length > 0) {
      return detail
        .map((d: any) => {
          const campo = d?.loc?.[d.loc.length - 1] || 'campo';
          const msg = String(d?.msg || '');
          if (msg.includes('at least 6')) {
            return 'La contraseña debe tener al menos 6 caracteres.';
          }
          if (msg.includes('valid email')) {
            return 'Ingresa un correo electrónico válido.';
          }
          return `${campo}: ${msg || 'valor inválido'}`;
        })
        .join(' · ');
    }
    return fallback;
  }

  entrar(): void {
    this.cargando = true;
    this.error = '';
    this.api.login(this.correo, this.password).subscribe({
      next: (res) => {
        this.cargando = false;
        this.router.navigate([res.cuenta.rol === 'ADMIN' ? '/admin' : '/profiles']);
      },
      error: (err) => {
        this.cargando = false;
        this.error = this.extraerError(err, 'No se pudo iniciar sesión');
      },
    });
  }

  registrar(): void {
    this.cargando = true;
    this.error = '';
    this.api
      .register({
        correo: this.correo,
        password: this.password,
        pais_iso: this.paisIso,
        nombre_perfil_titular: this.nombreTitular,
        fecha_nacimiento: this.fechaNac,
      })
      .subscribe({
        next: () => {
          this.cargando = false;
          this.router.navigate(['/subscription']);
        },
        error: (err) => {
          this.cargando = false;
          this.error = this.extraerError(err, 'Error al registrar cuenta');
        },
      });
  }
}