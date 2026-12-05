// Sesión de Appium (webdriverio) y utilidades para alternar NATIVE_APP <-> WEBVIEW.
import path from 'node:path';
import { remote } from 'webdriverio';
import { config } from './config.mjs';
import { capturaPantalla } from './adb.mjs';

export async function crearSesion() {
  const capabilities = {
    platformName: 'Android',
    'appium:automationName': 'UiAutomator2',
    'appium:udid': config.udid,
    ...(config.platformVersion && { 'appium:platformVersion': config.platformVersion }),
    'appium:app': config.apk,
    'appium:appPackage': config.appPackage,
    'appium:appActivity': config.appActivity,
    // Concede los permisos de ubicación al instalar; el caso "permiso denegado" los revoca con `pm revoke`.
    'appium:autoGrantPermissions': true,
    // Descarga el chromedriver que corresponde a la versión de WebView del emulador (cada API trae una distinta).
    // Requiere que Appium arranque con --allow-insecure=uiautomator2:chromedriver_autodownload.
    'appium:chromedriverAutodownload': true,
    'appium:ensureWebviewsHavePages': true,
    'appium:webviewConnectTimeout': 30000,
    'appium:newCommandTimeout': 600,
    'appium:adbExecTimeout': 120000,
    'appium:uiautomator2ServerInstallTimeout': 180000,
    'appium:uiautomator2ServerLaunchTimeout': 180000,
    'appium:androidInstallTimeout': 180000,
    'appium:disableWindowAnimation': true,
  };
  return remote({ ...config.appium, path: '/', logLevel: 'warn', capabilities, connectionRetryCount: 1 });
}

const idDe = (c) => (typeof c === 'string' ? c : c.id);

/** Cambia al contexto WEBVIEW de la app (espera a que exista y reintenta si el renderer aún no responde). */
export async function aWebview(driver, timeout = 60000) {
  await driver.waitUntil(async () => {
    try {
      const ids = (await driver.getContexts()).map(idDe);
      const id = ids.find((c) => c.startsWith('WEBVIEW_') && c.includes(config.appPackage)) ?? ids.find((c) => c.startsWith('WEBVIEW_'));
      if (!id) return false;
      await driver.switchContext(id);
      await driver.getUrl(); // comprueba que chromedriver realmente conecta con la página
      return true;
    } catch {
      return false;
    }
  }, { timeout, interval: 1500, timeoutMsg: 'No se pudo conectar al contexto WEBVIEW de la app' });
}

export async function aNativo(driver) {
  await driver.switchContext('NATIVE_APP');
}

/**
 * Reinicia la app (p. ej. tras revocar permisos, que mata el proceso) y vuelve al WebView.
 * Se pasa antes por NATIVE_APP para que Appium descarte el chromedriver ligado al proceso muerto.
 */
export async function reiniciarApp(driver) {
  await aNativo(driver);
  await driver.terminateApp(config.appPackage);
  await driver.activateApp(config.appPackage);
  await aWebview(driver);
}

/** Captura del dispositivo completo (no solo del WebView) en docs/evidencia/e2e/<avd>-<nombre>.png. */
export function captura(nombre) {
  if (!config.guardarCapturas) return;
  capturaPantalla(path.join(config.capturas, `${config.avd}-${nombre}.png`));
}
