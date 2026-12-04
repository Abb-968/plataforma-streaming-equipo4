import { Injectable } from '@angular/core';
import { HttpClient, HttpInterceptorFn, HttpParams } from '@angular/common/http';
import { Observable, tap } from 'rxjs';

export const API_BASE_URL =
  (window as any).__API_URL__ ||
  localStorage.getItem('e4_api_url') ||
  'https://streame4-api.onrender.com';
  
export interface Perfil {
  id: string;
  nombre: string;
  fecha_nacimiento?: string;
  clasificacion_maxima: 'TODOS' | 'MAS_12' | 'MAS_15' | 'MAS_18';
  es_titular: boolean;
  tiene_nip: boolean;
  bloqueado_hasta?: string | null;
}

export interface Cuenta {
  id: string;
  correo: string;
  pais_iso: string;
  rol: 'SUSCRIPTOR' | 'ADMIN';
  estado: string;
  fecha_alta: string;
  suscripcion_activa?: string | null;
  perfiles: Perfil[];
}

export interface Plan {
  id: string;
  nombre: string;
  precio: number;
  moneda: string;
  limite_pantallas: number;
  activo: boolean;
}

export interface Suscripcion {
  id: string;
  plan: Plan;
  estado: string;
  inicio_ciclo?: string;
  fin_ciclo?: string;
  renovacion_automatica: boolean;
  version: number;
  ultimo_comprobante?: {
    id: string;
    monto: number;
    estado: string;
    referencia_pasarela?: string;
    codigo_rechazo?: string;
    fecha: string;
  } | null;
}

export interface Publicacion {
  codigo_pais: string;
  visible_desde: string;
  visible_hasta?: string | null;
}

export interface Contenido {
  id: string;
  titulo: string;
  sinopsis?: string;
  categoria: string;
  duracion_seg: number;
  clasificacion: 'TODOS' | 'MAS_12' | 'MAS_15' | 'MAS_18';
  url_stream: string;
  activo: boolean;
  publicaciones: Publicacion[];
}

export interface AutorizarResponse {
  autorizado: boolean;
  sesion_id: string;
  url_stream: string;
  titulo: string;
  posicion_inicio_seg: number;
  pantallas_en_uso: number;
  limite_pantallas: number;
  ttl_heartbeat_seg: number;
  mensaje: string;
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const token = localStorage.getItem('e4_token');
  if (token && req.url.startsWith(API_BASE_URL)) {
    req = req.clone({
      setHeaders: { Authorization: `Bearer ${token}` },
    });
  }
  return next(req);
};

@Injectable({ providedIn: 'root' })
export class ApiService {
  constructor(private http: HttpClient) {}

  get token(): string | null {
    return localStorage.getItem('e4_token');
  }

  get cuenta(): Cuenta | null {
    const raw = localStorage.getItem('e4_cuenta');
    return raw ? JSON.parse(raw) : null;
  }

  setCuenta(c: Cuenta): void {
    localStorage.setItem('e4_cuenta', JSON.stringify(c));
  }

  get perfilActivo(): Perfil | null {
    const raw = localStorage.getItem('e4_perfil');
    return raw ? JSON.parse(raw) : null;
  }

  setPerfilActivo(p: Perfil | null): void {
    if (p) {
      localStorage.setItem('e4_perfil', JSON.stringify(p));
    } else {
      localStorage.removeItem('e4_perfil');
    }
  }

  get dispositivoId(): string {
    let id = localStorage.getItem('e4_device_id');
    if (!id) {
      id = 'web-' + Math.random().toString(36).substring(2, 10);
      localStorage.setItem('e4_device_id', id);
    }
    return id;
  }

  regenerarDispositivoId(): string {
    const id = 'web-' + Math.random().toString(36).substring(2, 10);
    localStorage.setItem('e4_device_id', id);
    return id;
  }

  logout(): void {
    localStorage.removeItem('e4_token');
    localStorage.removeItem('e4_cuenta');
    localStorage.removeItem('e4_perfil');
  }

  // SS-01 Auth
  login(correo: string, password: string): Observable<{ access_token: string; cuenta: Cuenta }> {
    return this.http
      .post<{ access_token: string; cuenta: Cuenta }>(`${API_BASE_URL}/auth/login`, { correo, password })
      .pipe(
        tap((res) => {
          localStorage.setItem('e4_token', res.access_token);
          this.setCuenta(res.cuenta);
          if (res.cuenta.perfiles?.length) {
            this.setPerfilActivo(res.cuenta.perfiles[0]);
          }
        })
      );
  }

  register(payload: {
    correo: string;
    password: string;
    pais_iso: string;
    nombre_perfil_titular: string;
    fecha_nacimiento: string;
  }): Observable<{ access_token: string; cuenta: Cuenta }> {
    return this.http
      .post<{ access_token: string; cuenta: Cuenta }>(`${API_BASE_URL}/auth/register`, payload)
      .pipe(
        tap((res) => {
          localStorage.setItem('e4_token', res.access_token);
          this.setCuenta(res.cuenta);
          if (res.cuenta.perfiles?.length) {
            this.setPerfilActivo(res.cuenta.perfiles[0]);
          }
        })
      );
  }

  getMe(): Observable<Cuenta> {
    return this.http.get<Cuenta>(`${API_BASE_URL}/auth/me`).pipe(tap((c) => this.setCuenta(c)));
  }

  // SS-01 Perfiles & NIP
  getProfiles(): Observable<Perfil[]> {
    return this.http.get<Perfil[]>(`${API_BASE_URL}/profiles`);
  }

  createProfile(payload: {
    nombre: string;
    fecha_nacimiento: string;
    clasificacion_maxima?: string;
    nip?: string | null;
  }): Observable<Perfil> {
    return this.http.post<Perfil>(`${API_BASE_URL}/profiles`, payload);
  }

  updateProfile(
    id: string,
    payload: { nombre?: string; fecha_nacimiento?: string; clasificacion_maxima?: string }
  ): Observable<Perfil> {
    return this.http.put<Perfil>(`${API_BASE_URL}/profiles/${id}`, payload);
  }
  
  deleteProfile(id: string): Observable<void> {
    return this.http.delete<void>(`${API_BASE_URL}/profiles/${id}`);
  }

  setProfileNip(id: string, nip: string): Observable<Perfil> {
    return this.http.put<Perfil>(`${API_BASE_URL}/profiles/${id}/nip`, { nip });
  }

  verifyProfileNip(id: string, nip: string): Observable<{ valido: boolean; intentos_restantes: number; mensaje: string }> {
    return this.http.post<{ valido: boolean; intentos_restantes: number; mensaje: string }>(
      `${API_BASE_URL}/profiles/${id}/verify-nip`,
      { nip }
    );
  }

  // SS-02 Suscripciones
  getPlans(): Observable<Plan[]> {
    return this.http.get<Plan[]>(`${API_BASE_URL}/subscriptions/plans`);
  }

  getCurrentSubscription(): Observable<{ tiene_suscripcion: boolean; suscripcion: Suscripcion | null }> {
    return this.http.get<{ tiene_suscripcion: boolean; suscripcion: Suscripcion | null }>(
      `${API_BASE_URL}/subscriptions/current`
    );
  }

  checkoutPlan(plan_id: string, simular_rechazo = false): Observable<Suscripcion> {
    return this.http.post<Suscripcion>(`${API_BASE_URL}/subscriptions/checkout`, { plan_id, simular_rechazo });
  }

  cancelSubscription(): Observable<Suscripcion> {
    return this.http.post<Suscripcion>(`${API_BASE_URL}/subscriptions/cancel`, {});
  }

  // SS-03 Catálogo
  getCatalog(q?: string, clasificacion?: string, categoria?: string): Observable<Contenido[]> {
    let params = new HttpParams();
    if (q) params = params.set('q', q);
    if (clasificacion) params = params.set('clasificacion', clasificacion);
    if (categoria) params = params.set('categoria', categoria);
    return this.http.get<Contenido[]>(`${API_BASE_URL}/catalog`, { params });
  }

  getHistory(perfil_id?: string): Observable<any[]> {
    let params = new HttpParams();
    if (perfil_id) params = params.set('perfil_id', perfil_id);
    return this.http.get<any[]>(`${API_BASE_URL}/catalog/history/me`, { params });
  }

  // SS-05 Motor de Reglas & Reproducción
  authorizePlayback(payload: {
    perfil_id: string;
    contenido_id: string;
    dispositivo_id: string;
    nip?: string;
  }): Observable<AutorizarResponse> {
    return this.http.post<AutorizarResponse>(`${API_BASE_URL}/playback/authorize`, payload);
  }

  sendHeartbeat(payload: { sesion_id: string; dispositivo_id: string; posicion_seg: number }): Observable<any> {
    return this.http.post(`${API_BASE_URL}/playback/heartbeat`, payload);
  }

  stopPlayback(payload: {
    sesion_id: string;
    dispositivo_id: string;
    posicion_final_seg: number;
    completado: boolean;
  }): Observable<any> {
    return this.http.post(`${API_BASE_URL}/playback/stop`, payload);
  }

  getActiveScreens(): Observable<{ pantallas_en_uso: number; dispositivos: Record<string, any> }> {
    return this.http.get<{ pantallas_en_uso: number; dispositivos: Record<string, any> }>(
      `${API_BASE_URL}/playback/active-screens`
    );
  }

  // SS-06 / SS-07 Admin
  adminGetContents(): Observable<Contenido[]> {
    return this.http.get<Contenido[]>(`${API_BASE_URL}/admin/contents`);
  }

  adminCreateContent(payload: {
    titulo: string;
    sinopsis: string;
    categoria: string;
    duracion_seg: number;
    clasificacion: string;
    url_stream: string;
    activo: boolean;
  }): Observable<Contenido> {
    return this.http.post<Contenido>(`${API_BASE_URL}/admin/contents`, payload);
  }

  adminToggleContent(id: string, activo: boolean): Observable<Contenido> {
    return this.http.put<Contenido>(`${API_BASE_URL}/admin/contents/${id}`, { activo });
  }

  adminUpsertPublication(id: string, codigo_pais: string): Observable<Contenido> {
    return this.http.put<Contenido>(`${API_BASE_URL}/admin/contents/${id}/publications`, { codigo_pais });
  }

  adminDeletePublication(id: string, codigo_pais: string): Observable<Contenido> {
    return this.http.delete<Contenido>(`${API_BASE_URL}/admin/contents/${id}/publications/${codigo_pais}`);
  }
}