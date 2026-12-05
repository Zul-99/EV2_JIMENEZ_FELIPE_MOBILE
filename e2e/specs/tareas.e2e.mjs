// Pruebas E2E de la app de tareas en un emulador Android (Appium + UiAutomator2 + webdriverio).
// La app es un WebView (Ionic/Capacitor): la UI se maneja en el contexto WEBVIEW y los diálogos del sistema
// (permisos, cámara) en NATIVE_APP.
import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { config } from '../support/config.mjs';
import { crearSesion, aWebview, reiniciarApp, captura } from '../support/driver.mjs';
import * as adb from '../support/adb.mjs';
import * as api from '../support/api.mjs';
import { sel, tareaConTitulo, esperarVisible, esperarTarea, iniciarSesionUI, cerrarSesionUI, crearTareaUI } from '../support/app.mjs';
import { denegarPermisoSiSePide, tomarFotoConCamara } from '../support/nativo.mjs';

const SANTIAGO = { latitud: -33.4489, longitud: -70.6693 };
const PASSWORD_PRUEBA = 'Prueba123!';
const sufijo = `${Date.now().toString(36)}`;
const usuario = {
  nombre: `E2E ${config.avd}`,
  email: `e2e-${config.avd.toLowerCase().replace(/[^a-z0-9]/g, '')}-${sufijo}@example.com`,
  password: PASSWORD_PRUEBA,
};

let driver;
let sesionApi; // { token, user } del usuario de prueba

/** Sesión de la UI con el usuario de prueba (no hace nada si ya está dentro). */
async function entrar() {
  if (!(await driver.$(sel.logout).isExisting())) await iniciarSesionUI(driver, usuario.email, usuario.password);
  else await esperarVisible(driver, sel.titulo);
}

/** Espera a que la búsqueda de ubicación de la tarea termine (el texto deja de decir "Obteniendo..."). */
async function esperarGpsListo(timeout = 30000) {
  await driver.waitUntil(async () => !(await driver.$('.gps-status').getText()).includes('Obteniendo'),
    { timeout, interval: 700, timeoutMsg: 'El GPS de la tarea no terminó de buscar' });
}

beforeAll(async () => {
  if (!config.adminPassword) throw new Error('Falta la contraseña del admin demo: define ADMIN_DEMO_PASSWORD o E2E_ADMIN_PASSWORD en el entorno.');
  adb.modoAvion(false);
  adb.permisosUbicacion(true);
  adb.fijarGps(SANTIAGO.latitud, SANTIAGO.longitud);
  sesionApi = await api.registrar(usuario);
  driver = await crearSesion();
  await aWebview(driver);
}, 360000);

afterAll(async () => {
  try { adb.modoAvion(false); } catch { /* el emulador pudo apagarse */ }
  try { adb.permisosUbicacion(true); } catch { /* idem */ }
  try { if (driver) await driver.deleteSession(); } catch { /* sesión ya cerrada */ }
  // Limpieza de datos: las tareas del usuario de prueba y el usuario mismo (con la cuenta admin).
  try {
    await api.borrarTareasDe(sesionApi.token);
    const admin = await api.iniciarSesion(config.adminEmail, config.adminPassword);
    await api.eliminarUsuario(admin.token, sesionApi.user.id);
  } catch (e) {
    console.warn(`No se pudo limpiar el usuario de prueba ${usuario.email}: ${e.message}`);
  }
}, 120000);

/** Como `test`, pero si falla guarda una captura del dispositivo (evidencia del fallo). */
const prueba = (nombre, fn) => test(nombre, async () => {
  try {
    await fn();
  } catch (e) {
    try { captura(`FALLO-${nombre.slice(0, 1)}`); } catch { /* sin captura */ }
    throw e;
  }
});

describe(`E2E en ${config.avd}`, () => {
  prueba('1. login y logout con la cuenta demo', async () => {
    await iniciarSesionUI(driver, config.adminEmail, config.adminPassword);
    expect(await driver.$(sel.logout).isDisplayed()).toBe(true);
    expect(await (await driver.$('.greeting')).getText()).toContain('Hola');
    captura('01-login-ok-lista');
    await cerrarSesionUI(driver);
    expect(await driver.$(sel.loginEmail).isDisplayed()).toBe(true);
    captura('01-logout-ok-login');
  });

  prueba('2. crear tarea con GPS simulado: muestra ubicación (y dirección si el servidor la resuelve)', async () => {
    adb.fijarGps(SANTIAGO.latitud, SANTIAGO.longitud);
    await entrar();
    await reiniciarApp(driver); // fuerza una lectura nueva de GPS al entrar a la lista
    await entrar();
    await esperarGpsListo();
    const titulo = `E2E gps ${sufijo}`;
    await crearTareaUI(driver, titulo);
    const tarea = await esperarTarea(driver, titulo);
    const ubicacion = await tarea.$('.task-ubicacion');
    await ubicacion.waitForDisplayed({ timeout: 20000, timeoutMsg: 'La tarea no muestra ubicación' });
    const href = await ubicacion.$('a').getAttribute('href');
    expect(href).toContain('-33.44');
    expect(href).toContain('-70.66');
    // La dirección la resuelve el servidor con Nominatim (servicio externo): se informa pero no se exige.
    const conDireccion = await tarea.$('.task-direccion').isExisting();
    console.log(`[${config.avd}] dirección resuelta por el servidor: ${conDireccion ? await tarea.$('.task-direccion').getText() : 'no (muestra coordenadas)'}`);
    captura('02-tarea-con-gps');
    await api.borrarTareasDe(sesionApi.token);
  });

  prueba('3. captura de imagen con la cámara del emulador: aparece la miniatura', async () => {
    await entrar();
    const titulo = `E2E foto ${sufijo}`;
    const boton = await driver.$(sel.tomarFoto);
    await boton.scrollIntoView();
    await boton.click();
    const via = await tomarFotoConCamara(driver);
    console.log(`[${config.avd}] foto tomada vía ${via}`);
    await (await driver.$(sel.fotoCapturada)).waitForDisplayed({ timeout: 30000, timeoutMsg: 'No apareció la foto capturada' });
    captura('03-foto-capturada');
    await crearTareaUI(driver, titulo);
    const tarea = await esperarTarea(driver, titulo);
    await tarea.$('.task-thumb').waitForExist({ timeout: 30000, timeoutMsg: 'La tarea no muestra la miniatura de la foto' });
    captura('03-tarea-con-miniatura');
    await api.borrarTareasDe(sesionApi.token);
  });

  prueba('4. permiso de ubicación denegado: la tarea se guarda sin ubicación y muestra el aviso', async () => {
    await entrar();
    adb.permisosUbicacion(false); // revocar mata el proceso de la app
    await reiniciarApp(driver);
    await entrar();
    const vioDialogo = await denegarPermisoSiSePide(driver);
    console.log(`[${config.avd}] diálogo nativo de permiso mostrado: ${vioDialogo}`);
    const aviso = await esperarVisible(driver, sel.avisoUbicacion, 40000);
    expect(await aviso.getText()).toContain('sin ella');
    captura('04-permiso-denegado-aviso');
    const titulo = `E2E sin gps ${sufijo}`;
    await crearTareaUI(driver, titulo);
    const tarea = await esperarTarea(driver, titulo);
    expect(await tarea.$('.task-ubicacion').isExisting()).toBe(false);
    // Restaurar permisos para los casos siguientes.
    await api.borrarTareasDe(sesionApi.token);
    adb.permisosUbicacion(true);
    await reiniciarApp(driver);
  });

  prueba('5. sin conexión: tarea pendiente ("Sin conexión") y se sincroniza al volver la red', async () => {
    adb.fijarGps(SANTIAGO.latitud, SANTIAGO.longitud);
    await entrar();
    await esperarGpsListo();
    const titulo = `E2E offline ${sufijo}`;
    try {
      adb.modoAvion(true);
      await esperarVisible(driver, sel.badgeOffline, 30000);
      captura('05-sin-conexion-badge');
      await crearTareaUI(driver, titulo);
      const tarea = await esperarTarea(driver, titulo);
      await tarea.$(sel.pendiente).waitForExist({ timeout: 20000, timeoutMsg: 'La tarea creada sin red no quedó pendiente' });
      captura('05-tarea-pendiente');
    } finally {
      adb.modoAvion(false);
    }
    await driver.waitUntil(async () => !(await driver.$(sel.badgeOffline).isExisting()), { timeout: 60000, interval: 1000, timeoutMsg: 'La app no detectó el regreso de la red' });
    await driver.waitUntil(async () => !(await (await driver.$(tareaConTitulo(titulo))).$(sel.pendiente).isExisting()),
      { timeout: 90000, interval: 1500, timeoutMsg: 'La tarea no se sincronizó al volver la red' });
    const enApi = await api.tareasDe(sesionApi.token);
    expect(enApi.some((t) => t.title === titulo)).toBe(true);
    captura('05-tarea-sincronizada');
    await api.borrarTareasDe(sesionApi.token);
  });

  prueba('6. importar tareas desde JSONPlaceholder', async () => {
    await entrar();
    const boton = await driver.$(sel.importar);
    await boton.scrollIntoView();
    await boton.click();
    const radio = await driver.$('//ion-alert//button[contains(@class,"alert-radio-button")][contains(normalize-space(.),"5 tareas")]');
    await radio.waitForDisplayed({ timeout: 15000, timeoutMsg: 'No apareció el diálogo de importación' });
    await radio.click();
    await (await driver.$('//ion-alert//button[contains(@class,"alert-button")][contains(normalize-space(.),"Importar")]')).click();
    // Si JSONPlaceholder no responde o aplica rate limit, la app avisa con un toast de error y esta prueba falla (se documenta).
    await driver.waitUntil(async () => (await driver.$$('.task-origen')).length >= 5,
      { timeout: 60000, interval: 1000, timeoutMsg: 'No se importaron 5 tareas de JSONPlaceholder (¿sin internet o rate limit?)' });
    captura('06-importadas');
    expect((await driver.$$('.task-origen')).length).toBe(5);
    await api.borrarTareasDe(sesionApi.token);
  });
});
