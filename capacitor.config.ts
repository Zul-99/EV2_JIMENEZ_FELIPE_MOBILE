import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'cl.felipejimenez.tareas',
  appName: 'EV2_JIMENEZ_FELIPE',
  webDir: 'www',
  // 'none' en TODOS los builds. Con el valor por defecto ('debug') el puente de Capacitor imprime en Logcat las
  // respuestas de los plugins (p. ej. el JWT leído del almacenamiento: "Capacitor/Console ... {"value":"eyJ..."}").
  // 'debug' solo apaga los logs en builds de release, así que no sirve para evitar la fuga en desarrollo.
  loggingBehavior: 'none',
  server: {
    // La app se sirve desde http://localhost (el WebView de Capacitor) y en desarrollo la API va por HTTP
    // (http://10.0.2.2:3000). Con 'https' el WebView bloquearía esas peticiones como contenido mixto; por eso
    // se mantiene 'http' mientras la API de desarrollo no tenga TLS. Al pasar a una API HTTPS se puede cambiar
    // a 'https' (y CORS_ORIGIN pasaría a https://localhost).
    androidScheme: 'http',
    // Sin `cleartext: true`: el tráfico HTTP en claro lo limita android/app/src/main/res/xml/network_security_config.xml
    // a 10.0.2.2 y localhost.
  },
  plugins: {
    // Edge-to-edge (obligatorio desde Android 15/16): la app se dibuja bajo las barras del sistema.
    SystemBars: {
      // La app usa siempre el tema oscuro (dark.always.css); con 'DEFAULT' los iconos y la hora siguen el tema del
      // sistema (claro) y salen negros sobre el fondo azul oscuro. 'DARK' = contenido claro sobre fondo oscuro.
      style: 'DARK',
      // 'native' (recomendado): WebView >= 140 respeta viewport-fit=cover y expone env(safe-area-inset-*), que Ionic
      // usa en --ion-safe-area-*; WebView < 140 recibe padding nativo. A diferencia de 'css' no inyecta JS en el
      // documento (evita "Error injecting safe area CSS: ... 'style' of null" al arrancar).
      insetsHandling: 'native',
      // index.html ya declara viewport-fit=cover; el hint evita el salto de layout en el primer frame.
      initialViewportFitValueHint: 'cover',
    },
  },
};

export default config;
