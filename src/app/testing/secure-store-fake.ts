import { SecureStore } from '../services/secure-store';

/** SecureStore en memoria para pruebas: expone `datos` para comprobar qué se guardó. */
export class SecureStoreFalso implements SecureStore {
  readonly datos = new Map<string, string>();
  async get(key: string) { return this.datos.get(key) ?? null; }
  async set(key: string, value: string) { this.datos.set(key, value); }
  async remove(key: string) { this.datos.delete(key); }
  async keys() { return [...this.datos.keys()]; }
}
