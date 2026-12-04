// `ng build` reemplaza este archivo por environment.prod.ts (ver `fileReplacements` en angular.json).
export const environment = {
  production: false,
  /** API REST. En el emulador de Android usar http://10.0.2.2:3000 (localhost sería el propio emulador). */
  apiUrl: 'http://localhost:3000',
  /**
   * SOLO DESARROLLO (este archivo no se usa en `ng build` de producción). Debe coincidir con ADMIN_DEMO_PASSWORD
   * de server/.env, que ya no trae valor por defecto: hay que definirlo ahí (p. ej. Admin123!).
   */
  /** Muestra la cuenta de administrador de demostración en la pantalla de inicio. */
  mostrarCuentaDemo: true,
  demoAdmin: { email: 'admin@demo.cl', password: 'Admin123!' },
};
