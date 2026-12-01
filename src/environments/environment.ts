// `ng build` reemplaza este archivo por environment.prod.ts (ver `fileReplacements` en angular.json).
export const environment = {
  production: false,
  /** API REST. En el emulador de Android usar http://10.0.2.2:3000 (localhost sería el propio emulador). */
  apiUrl: 'http://localhost:3000',
  /** Muestra la cuenta de administrador de demostración en la pantalla de inicio. */
  mostrarCuentaDemo: true,
  demoAdmin: { email: 'admin@demo.cl', password: 'Admin123!' },
};
