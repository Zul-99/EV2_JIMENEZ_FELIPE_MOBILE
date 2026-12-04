// `npm run build:android` reemplaza environment.ts por este archivo (configuración "android" en angular.json).
// Build de desarrollo para el emulador de Android: 10.0.2.2 es la dirección con la que el emulador
// llega al localhost del PC (localhost dentro del emulador sería el propio emulador).
export const environment = {
  production: false,
  apiUrl: 'http://10.0.2.2:3000',
  /** Muestra la cuenta de administrador de demostración en la pantalla de inicio. */
  mostrarCuentaDemo: true,
  /** Debe coincidir con ADMIN_DEMO_PASSWORD de server/.env. */
  demoAdmin: { email: 'admin@demo.cl', password: 'Admin123!' },
};
