// Configuración de las pruebas E2E, toda parametrizable por variables de entorno.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.resolve(aqui, '..', '..');

export const config = {
  /** Nombre del AVD (solo para etiquetar resultados y capturas). */
  avd: process.env.E2E_AVD || 'emulador',
  /** Serial de adb del emulador (adb devices). */
  udid: process.env.E2E_UDID || 'emulator-5554',
  /** Versión de Android (ej. 33). Opcional: si no se da, Appium usa la del dispositivo. */
  platformVersion: process.env.E2E_PLATFORM_VERSION || '',
  apk: process.env.E2E_APK || path.join(raiz, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk'),
  appPackage: 'cl.felipejimenez.tareas',
  appActivity: '.MainActivity',
  appium: { hostname: process.env.E2E_APPIUM_HOST || '127.0.0.1', port: Number(process.env.E2E_APPIUM_PORT || 4723) },
  /** API en el PC (desde los tests, no desde el emulador, que usa 10.0.2.2). */
  apiUrl: process.env.E2E_API_URL || 'http://localhost:3000',
  adminEmail: process.env.E2E_ADMIN_EMAIL || 'admin@demo.cl',
  /** Nunca se escribe en archivos: viene del entorno (el script de la matriz la lee de server/.env). */
  adminPassword: process.env.E2E_ADMIN_PASSWORD || process.env.ADMIN_DEMO_PASSWORD || '',
  /** Carpeta de capturas de las pruebas. */
  capturas: process.env.E2E_CAPTURAS || path.join(raiz, 'docs', 'evidencia', 'e2e'),
  /** Si es '1', guarda capturas de pantalla en puntos clave. */
  guardarCapturas: process.env.E2E_CAPTURAS_ON !== '0',
};
