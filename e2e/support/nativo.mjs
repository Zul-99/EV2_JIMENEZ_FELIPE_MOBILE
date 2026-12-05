// Interacción con diálogos NATIVOS de Android (permisos, cámara). Estos diálogos cambian entre versiones
// de Android, por eso cada acción prueba varios selectores en orden (ids de AOSP/Google y textos es/en).
import { aNativo, aWebview } from './driver.mjs';
import { config } from './config.mjs';
import { shell } from './adb.mjs';

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

/** Devuelve el primer elemento existente de la lista de selectores (o null). */
async function primero(driver, selectores) {
  for (const s of selectores) {
    const el = await driver.$(s);
    if (await el.isExisting()) return el;
  }
  return null;
}

/** Espera hasta `timeout` ms a que aparezca alguno de los selectores y lo devuelve (o null). */
export async function esperarAlguno(driver, selectores, timeout = 20000) {
  const fin = Date.now() + timeout;
  while (Date.now() < fin) {
    const el = await primero(driver, selectores);
    if (el) return el;
    await dormir(700);
  }
  return null;
}

const DENEGAR = [
  'id:com.android.permissioncontroller:id/permission_deny_button',
  'id:com.android.permissioncontroller:id/permission_deny_and_dont_ask_again_button',
  'id:com.android.packageinstaller:id/permission_deny_button',
  '//*[@text="Don’t allow" or @text="Don\'t allow" or @text="No permitir" or @text="Deny"]',
];

/**
 * Si aparece el diálogo nativo de permiso de ubicación, pulsa "No permitir". Devuelve true si lo vio.
 * Android 11 (API 30) lo muestra con otro texto/botones que 12+; Android 12+ añade "Precisa/Aproximada".
 */
export async function denegarPermisoSiSePide(driver, timeout = 15000) {
  await aNativo(driver);
  try {
    const boton = await esperarAlguno(driver, DENEGAR, timeout);
    if (!boton) return false;
    await boton.click();
    return true;
  } finally {
    await aWebview(driver);
  }
}

const OBTURADOR = [
  'id:com.android.camera2:id/shutter_button',
  'id:com.google.android.GoogleCamera:id/shutter_button',
  '~Shutter',
  '~Take photo',
  '~Tomar foto',
];
const CONFIRMAR = [
  'id:com.android.camera2:id/done_button',
  'id:com.google.android.GoogleCamera:id/done_button',
  '~Done',
  '~OK',
  '~Aceptar',
  '//*[@text="OK" or @text="Done" or @text="Aceptar"]',
];

/**
 * Toma una foto con la cámara del emulador (intent de cámara del sistema) y la acepta.
 * Primero intenta el botón del obturador; si no existe usa KEYCODE_CAMERA (27). Devuelve cómo la tomó.
 */
export async function tomarFotoConCamara(driver) {
  await aNativo(driver);
  try {
    // La cámara tarda en abrir (sobre todo con SwiftShader): esperar al obturador o a su pantalla.
    const obturador = await esperarAlguno(driver, OBTURADOR, 30000);
    let via;
    if (obturador) {
      await obturador.click();
      via = 'obturador';
    } else {
      shell('input', 'keyevent', 'KEYCODE_CAMERA');
      via = 'KEYCODE_CAMERA';
    }
    const confirmar = await esperarAlguno(driver, CONFIRMAR, 40000);
    if (!confirmar) {
      // Segundo intento con la tecla (el clic a veces cae antes de que la cámara esté lista).
      shell('input', 'keyevent', 'KEYCODE_CAMERA');
      via += '+KEYCODE_CAMERA';
      const otra = await esperarAlguno(driver, CONFIRMAR, 40000);
      if (!otra) throw new Error(`La cámara no mostró el botón de aceptar la foto (paquete ${await driver.getCurrentPackage()})`);
      await otra.click();
    } else {
      await confirmar.click();
    }
    return via;
  } finally {
    await dormir(1500);
    await aWebview(driver);
  }
}

export const appEnPrimerPlano = async (driver) => (await driver.getCurrentPackage()) === config.appPackage;
