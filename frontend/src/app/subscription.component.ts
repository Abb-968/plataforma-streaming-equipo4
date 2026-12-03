import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService, Plan, Suscripcion } from './api.service';

@Component({
  selector: 'app-subscription',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="container">
      <h2 style="margin-top:0;">Gestión de Suscripción y Planes (SS-02 / CUN-01)</h2>

      <div *ngIf="mensaje" class="alert alert-ok">{{ mensaje }}</div>
      <div *ngIf="error" class="alert alert-error">{{ error }}</div>

      <div class="card" style="margin-bottom:24px;">
        <h3 style="margin-top:0;">Estado actual</h3>
        <div *ngIf="suscripcion; else sinSus">
          <p style="margin:6px 0;">
            Plan: <strong>{{ suscripcion.plan.nombre }}</strong> ({{ suscripcion.plan.limite_pantallas }} pantalla/s)
            · Estado: <span class="badge" [ngClass]="suscripcion.estado === 'ACTIVA' ? 'badge-ok' : 'badge-warn'">{{ suscripcion.estado }}</span>
          </p>
          <p style="font-size:13px; color:var(--muted); margin:6px 0;">
            Vigencia hasta: {{ suscripcion.fin_ciclo | date:'medium' }}
            · Renovación automática: {{ suscripcion.renovacion_automatica ? 'Sí' : 'No' }}
          </p>
          <p *ngIf="suscripcion.ultimo_comprobante" style="font-size:12px; color:var(--muted);">
            Último comprobante: {{ suscripcion.ultimo_comprobante.referencia_pasarela }} ({{ suscripcion.ultimo_comprobante.estado }})
          </p>
          <button *ngIf="suscripcion.estado === 'ACTIVA'" class="btn btn-danger" style="margin-top:10px;" (click)="cancelar()">
            Cancelar suscripción (mantener vigencia hasta fin de ciclo)
          </button>
        </div>
        <ng-template #sinSus>
          <p style="color:#fca5a5;">No cuentas con una suscripción vigente (bloqueado por RN-01).</p>
        </ng-template>
      </div>

      <div style="margin-bottom:14px;">
        <label style="font-size:13px; color:var(--muted); display:inline-flex; align-items:center; gap:8px; cursor:pointer;">
          <input type="checkbox" [(ngModel)]="simularRechazo" />
          Simular rechazo bancario en el siguiente pago (prueba de fallo de pasarela)
        </label>
      </div>

      <div class="grid-3">
        <div *ngFor="let plan of planes" class="card">
          <h3 style="margin-top:0;">{{ plan.nombre }}</h3>
          <div style="font-size:28px; font-weight:800; margin:8px 0;">
            \${{ plan.precio }} <span style="font-size:14px; color:var(--muted);">{{ plan.moneda }}/mes</span>
          </div>
          <p style="font-size:14px; color:var(--muted);">
            Hasta <strong>{{ plan.limite_pantallas }}</strong> pantalla(s) simultánea(s) en Redis (RN-02).
          </p>
          <button class="btn btn-primary" style="width:100%; margin-top:12px;" (click)="contratar(plan)">
            Contratar / Cambiar a {{ plan.nombre }}
          </button>
        </div>
      </div>
    </div>
  `,
})
export class SubscriptionComponent implements OnInit {
  planes: Plan[] = [];
  suscripcion: Suscripcion | null = null;
  simularRechazo = false;
  mensaje = '';
  error = '';

  constructor(private api: ApiService) {}

  ngOnInit(): void {
    this.api.getPlans().subscribe((p) => (this.planes = p));
    this.cargarActual();
  }

  cargarActual(): void {
    this.api.getCurrentSubscription().subscribe((res) => {
      this.suscripcion = res.suscripcion;
    });
  }

  contratar(plan: Plan): void {
    this.mensaje = '';
    this.error = '';
    this.api.checkoutPlan(plan.id, this.simularRechazo).subscribe({
      next: (sus) => {
        this.suscripcion = sus;
        this.mensaje = `Plan ${plan.nombre} activado. Comprobante: ${sus.ultimo_comprobante?.referencia_pasarela}`;
      },
      error: (err) => {
        this.error = err?.error?.detail || 'Pago rechazado';
      },
    });
  }

  cancelar(): void {
    this.mensaje = '';
    this.error = '';
    this.api.cancelSubscription().subscribe({
      next: (sus) => {
        this.suscripcion = sus;
        this.mensaje = 'Suscripción cancelada. Conservas acceso hasta el fin de tu ciclo actual.';
      },
      error: (err) => (this.error = err?.error?.detail || 'No se pudo cancelar'),
    });
  }
}