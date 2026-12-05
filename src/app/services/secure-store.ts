import { InjectionToken } from '@angular/core';
import { Preferences } from '@capacitor/preferences';
import { SecureStorage } from '@aparajita/capacitor-secure-storage';

/**
 * Almacenamiento cifrado de valores de texto (token de sesión, caché y cola offline).
 *
 * En Android lo respalda el plugin `@aparajita/capacitor-secure-storage` (cifrado con una clave del Android
 * Keystore). En el navegador el plugin usa localStorage SIN cifrar: es solo para desarrollo, no hay seguridad real.
 * Los servicios lo piden por el token SECURE_STORE, así las pruebas lo reemplazan por uno en memoria.
 */
export interface SecureStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
  keys(): Promise<string[]>;
}

export const capacitorSecureStore: SecureStore = {
  get: key => SecureStorage.getItem(key),
  set: (key, value) => SecureStorage.setItem(key, value),
  remove: key => SecureStorage.removeItem(key),
  keys: () => SecureStorage.keys(),
};

export const SECURE_STORE = new InjectionToken<SecureStore>('SECURE_STORE', {
  providedIn: 'root',
  factory: () => capacitorSecureStore,
});

/** Claves que antes vivían en @capacitor/preferences (sin cifrar). */
export const CLAVE_TOKEN = 'token';
export const PREFIJO_CACHE = 'eva3.tareas.';
const esClaveAntigua = (k: string) => k === CLAVE_TOKEN || k.startsWith(PREFIJO_CACHE);

/**
 * Migración: mueve a almacenamiento seguro lo que versiones anteriores dejaron en Preferences y lo borra de allí.
 * Si no se puede escribir en el almacenamiento seguro, la clave antigua NO se borra (se reintenta al próximo arranque).
 * Nunca rechaza.
 */
export async function migrarDesdePreferences(store: SecureStore): Promise<void> {
  try {
    const { keys } = await Preferences.keys();
    for (const key of keys.filter(esClaveAntigua)) {
      try {
        const { value } = await Preferences.get({ key });
        // Si ya hay un valor en el almacén seguro, ese manda (es más reciente).
        if (value !== null && (await store.get(key)) === null) await store.set(key, value);
        await Preferences.remove({ key });
      } catch {
        // se conserva la clave antigua y se reintenta en el próximo arranque
      }
    }
  } catch {
    // Preferences no disponible: no hay nada que migrar
  }
}
