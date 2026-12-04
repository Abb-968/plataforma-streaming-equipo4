import { Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
// @ts-ignore
import shakaModule from 'shaka-player/dist/shaka-player.compiled.js';
import { API_BASE_URL, ApiService, AutorizarResponse } from './api.service';

const shaka = (shakaModule as any)?.Player ? shakaModule : (window as any).shaka;

@Component({
  selector: 'app-player',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="container">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">
        <button class="btn btn-secondary" (click)="volver()">← Detener y volver al catálogo</button>
        <div *ngIf="authData">
          <span class="badge badge-ok">Pantallas activas: {{ pantallasUso }}/{{ authData.limite_pantallas }}</span>
          <span class="badge badge-info" style="margin-left:8px;">Heartbeats enviados: {{ heartbeats }}</span>
        </div>
      </div>

      <div *ngIf="errorRegla" class="card" style="border-color:var(--primary); text-align:center; padding:36px;">
        <h2 style="color:#fca5a5; margin-top:0;">Acceso denegado por el Motor de Reglas (SS-05)</h2>
        <p style="font-size:16px; margin-bottom:24px;">{{ errorRegla }}</p>
        <div style="display:flex; gap:12px; justify-content:center;">
          <a routerLink="/subscription" class="btn btn-primary">Revisar Suscripción</a>
          <a routerLink="/browse" class="btn btn-secondary">Volver al Catálogo</a>
        </div>
      </div>

      <div [hidden]="!!errorRegla" class="card" style="padding:16px;">
        <h2 style="margin:0 0 12px;">{{ authData?.titulo || 'Validando reglas de acceso...' }}</h2>

        <div style="background:#000; border-radius:10px; overflow:hidden; aspect-ratio:16/9;">
          <video #videoPlayer controls autoplay playsinline style="width:100%; height:100%;"></video>
        </div>

        <div *ngIf="authData" style="margin-top:14px; display:flex; flex-wrap:wrap; justify-content:space-between; gap:8px; font-size:13px; color:var(--muted);">
          <span>{{ authData.mensaje }}</span>
          <span>Motor: <strong>{{ motorActivo }}</strong> · Sesión: {{ authData.sesion_id }}</span>
        </div>
      </div>
    </div>
  `,
})
export class PlayerComponent implements OnInit, OnDestroy {
  @ViewChild('videoPlayer', { static: true }) videoRef!: ElementRef<HTMLVideoElement>;

  authData: AutorizarResponse | null = null;
  errorRegla = '';
  pantallasUso = 1;
  heartbeats = 0;
  motorActivo = 'Shaka Player';
  private player: any = null;
  private heartbeatTimer: any = null;
  private yaDetenido = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private api: ApiService
  ) {}

  ngOnInit(): void {
    const contenidoId = this.route.snapshot.paramMap.get('id');
    const perfil = this.api.perfilActivo;
    const nip = history.state?.nip;

    if (!contenidoId || !perfil) {
      this.router.navigate(['/profiles']);
      return;
    }

    this.api
      .authorizePlayback({
        perfil_id: perfil.id,
        contenido_id: contenidoId,
        dispositivo_id: this.api.dispositivoId,
        nip: nip || undefined,
      })
      .subscribe({
        next: (res) => {
          this.authData = res;
          this.pantallasUso = res.pantallas_en_uso;
          this.iniciarReproductor(res.url_stream, res.posicion_inicio_seg);
          this.iniciarHeartbeats();
        },
        error: (err) => {
          this.errorRegla = err?.error?.detail || 'No autorizado para reproducir este título';
        },
      });
  }

  @HostListener('window:beforeunload')
  onBeforeUnload(): void {
    this.cerrarSesion();
  }

  private async iniciarReproductor(url: string, inicioSeg: number): Promise<void> {
    const video = this.videoRef.nativeElement;
    try {
      if (shaka && shaka.polyfill) {
        shaka.polyfill.installAll();
      }
      if (shaka && shaka.Player && shaka.Player.isBrowserSupported()) {
        this.player = new shaka.Player();
        await this.player.attach(video);
        await this.player.load(url);
        this.motorActivo = 'Shaka Player (MSE/HLS)';
      } else {
        video.src = url;
        this.motorActivo = 'HTML5 Nativo';
      }
    } catch {
      video.src = url;
      this.motorActivo = 'HTML5 Fallback';
    }

    if (inicioSeg > 0) {
      video.currentTime = inicioSeg;
    }
    video.play().catch(() => {});
  }

  private iniciarHeartbeats(): void {
    this.heartbeatTimer = setInterval(() => {
      if (!this.authData) return;
      const pos = Math.floor(this.videoRef.nativeElement.currentTime || 0);
      this.api
        .sendHeartbeat({
          sesion_id: this.authData.sesion_id,
          dispositivo_id: this.api.dispositivoId,
          posicion_seg: pos,
        })
        .subscribe({
          next: (res) => {
            this.heartbeats++;
            this.pantallasUso = res.pantallas_en_uso;
          },
        });
    }, 25000);
  }

  private cerrarSesion(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.player) {
      this.player.destroy().catch(() => {});
      this.player = null;
    }
    if (this.authData && !this.yaDetenido) {
      this.yaDetenido = true;
      const video = this.videoRef.nativeElement;
      const pos = Math.floor(video.currentTime || 0);
      const completado = video.duration > 0 && pos >= video.duration - 5;
      const payload = {
        sesion_id: this.authData.sesion_id,
        dispositivo_id: this.api.dispositivoId,
        posicion_final_seg: pos,
        completado,
      };

      const token = this.api.token;
      if (token) {
        fetch(`${API_BASE_URL}/playback/stop`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
          keepalive: true,
        }).catch(() => {});
      }
    }
  }

  volver(): void {
    this.cerrarSesion();
    this.router.navigate(['/browse']);
  }

  ngOnDestroy(): void {
    this.cerrarSesion();
  }
}