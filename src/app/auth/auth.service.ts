import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { Rol, User } from '../models/user';
import { CLAVE_TOKEN, SECURE_STORE, migrarDesdePreferences } from '../services/secure-store';
import { TaskCacheService } from '../services/task-cache.service';

interface RespuestaAuth {
  token: string;
  user: User;
}

/** Lee el payload del JWT (Base64url). Solo sirve para mostrar/ocultar pantallas: la API es quien autoriza. */
export function leerPayload(token: string | null): { sub: string; rol: Rol; exp?: number } | null {
  if (!token) return null;
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = new TextDecoder().decode(Uint8Array.from(atob(base64), c => c.charCodeAt(0)));
    const payload = JSON.parse(json);
    return payload && typeof payload.sub === 'string' ? payload : null;
  } catch {
    return null;
  }
}

export const leerRol = (token: string | null): Rol | null => leerPayload(token)?.rol ?? null;

export function tokenVigente(token: string | null): boolean {
  const payload = leerPayload(token);
  return !!payload && (payload.exp === undefined || payload.exp * 1000 > Date.now());
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly cache = inject(TaskCacheService);
  private readonly store = inject(SECURE_STORE);

  readonly token = signal<string | null>(null);
  readonly user = signal<User | null>(null);
  readonly rol = computed(() => leerRol(this.token()));
  readonly isLoggedIn = computed(() => !!this.token());
  readonly isAdmin = computed(() => this.rol() === 'admin');
  /**
   * true si hay token pero no se pudo cargar el perfil (sin red o API caída al abrir la app).
   * La sesión sigue siendo válida (rol y pantallas salen del token); el perfil se reintenta con `cargarPerfil()`.
   */
  readonly perfilPendiente = signal(false);

  /**
   * Al abrir la app: recupera el token guardado (si sigue vigente). Los datos del usuario (/auth/me) se piden en
   * segundo plano: esperarlos aquí bloqueaba la primera pantalla durante todo el viaje de red (~0,5 s en el
   * emulador y, con la API inalcanzable, hasta que venciera la conexión). El rol sale del token, así que las
   * guardas no los necesitan; si la API responde 401 el interceptor cierra la sesión y lleva a /login.
   */
  async restore(): Promise<void> {
    let guardado: string | null = null;
    await migrarDesdePreferences(this.store);
    try {
      guardado = await this.store.get(CLAVE_TOKEN);
    } catch {
      return;
    }
    if (!tokenVigente(guardado)) {
      if (guardado) await this.logout();
      return;
    }
    this.token.set(guardado);
    void this.cargarPerfil();
  }

  /**
   * Pide los datos del usuario a /auth/me.
   * - 401 (token rechazado, usuario borrado): se cierra la sesión.
   * - Red caída o 5xx: se mantiene la sesión con `perfilPendiente` en true para poder reintentar.
   */
  async cargarPerfil(): Promise<void> {
    try {
      this.user.set(await firstValueFrom(this.http.get<User>(`${environment.apiUrl}/auth/me`)));
      this.perfilPendiente.set(false);
    } catch (e) {
      if (e instanceof HttpErrorResponse && e.status === 401) {
        await this.logout();
      } else {
        this.perfilPendiente.set(true);
      }
    }
  }

  login(email: string, password: string): Promise<void> {
    return this.abrirSesion(this.http.post<RespuestaAuth>(`${environment.apiUrl}/auth/login`, { email, password }));
  }

  register(nombre: string, email: string, password: string): Promise<void> {
    return this.abrirSesion(
      this.http.post<RespuestaAuth>(`${environment.apiUrl}/auth/register`, { nombre, email, password }));
  }

  async logout(): Promise<void> {
    this.token.set(null);
    this.user.set(null);
    this.perfilPendiente.set(false);
    try {
      await this.store.remove(CLAVE_TOKEN);
    } catch {
      // Sin almacenamiento disponible: la sesión en memoria ya se cerró.
    }
    // La caché de tareas y la cola de pendientes no sobreviven al cierre de sesión (ni de este ni de otros usuarios).
    await this.cache.clear();
  }

  private async abrirSesion(peticion: Observable<RespuestaAuth>): Promise<void> {
    const { token, user } = await firstValueFrom(peticion);
    try {
      await this.store.set(CLAVE_TOKEN, token);
    } catch {
      // Sin almacenamiento: la sesión dura mientras la app esté abierta.
    }
    this.token.set(token);
    this.user.set(user);
    this.perfilPendiente.set(false);
  }
}
