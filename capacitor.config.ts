import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'cl.felipejimenez.tareas',
  appName: 'EV2_JIMENEZ_FELIPE',
  webDir: 'www',
  server: {
    // Solo para desarrollo: permite que la app (WebView) hable con la API local por HTTP
    // (http://10.0.2.2:3000 en el emulador). En producción la API debe ir por HTTPS y
    // estas dos líneas se pueden quitar.
    androidScheme: 'http',
    cleartext: true,
  },
};

export default config;
