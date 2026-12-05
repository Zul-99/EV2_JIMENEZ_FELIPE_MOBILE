import { Injectable, InjectionToken, inject, signal } from '@angular/core';
import { App } from '@capacitor/app';
import { Network } from '@capacitor/network';

/** Funciones del plugin de red que usa la app. */
export interface NetworkApi {
  getStatus(): Promise<{ connected: boolean }>;
  onChange(callback: (estado: { connected: boolean }) => void): Promise<unknown>;
}

/** Eventos del ciclo de vida de la app (segundo plano / primer plano). */
export interface AppLifecycleApi {
  onResume(callback: () => void): Promise<unknown>;
  onPause(callback: () => void): Promise<unknown>;
}

/**
 * Plugins inyectables (en los tests se reemplazan por falsos, igual que GEOLOCATION).
 * Se envuelven en objetos normales porque los plugins de Capacitor son proxies.
 */
export const NETWORK = new InjectionToken<NetworkApi>('NETWORK', {
  providedIn: 'root',
  factory: () => ({
    getStatus: () => Network.getStatus(),
    onChange: callback => Network.addListener('networkStatusChange', callback),
  }),
});

export const APP_LIFECYCLE = new InjectionToken<AppLifecycleApi>('APP_LIFECYCLE', {
  providedIn: 'root',
  factory: () => ({
    onResume: callback => App.addListener('resume', callback),
    onPause: callback => App.addListener('pause', callback),
  }),
});

/**
 * Estado de la red y de la app (primer o segundo plano) como signals.
 * TaskService los observa para sincronizar al volver la red, al volver a primer plano y para el polling.
 */
@Injectable({ providedIn: 'root' })
export class ConnectivityService {
  /** Se asume conectado hasta que el plugin diga lo contrario. */
  readonly enLinea = signal(true);
  readonly enPrimerPlano = signal(true);

  constructor() {
    const red = inject(NETWORK);
    const ciclo = inject(APP_LIFECYCLE);
    // Un plugin que falle (p. ej. navegador sin soporte) no debe tumbar la app: se queda con los valores por defecto.
    const seguro = (promesa: () => Promise<unknown>) => { try { void promesa().catch(() => undefined); } catch { /* sin plugin */ } };
    seguro(async () => this.enLinea.set((await red.getStatus()).connected));
    seguro(() => red.onChange(estado => this.enLinea.set(estado.connected)));
    seguro(() => ciclo.onResume(() => this.enPrimerPlano.set(true)));
    seguro(() => ciclo.onPause(() => this.enPrimerPlano.set(false)));
  }
}
