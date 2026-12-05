// Acciones de alto nivel sobre la UI de la app (contexto WEBVIEW).
import { config } from './config.mjs';

const tid = (id) => `[data-testid="${id}"]`;
export const sel = {
  // Los ion-input se referencian por su elemento host: el <input> nativo interior tiene opacity:0 mientras la
  // etiqueta flotante no sube, y WebDriver (chromedriver >= 139) lo considera "no visible".
  loginEmail: tid('login-email'),
  loginPassword: tid('login-password'),
  loginSubmit: tid('login-submit'),
  logout: tid('logout'),
  titulo: tid('task-titulo'),
  descripcion: tid('task-descripcion'),
  guardar: tid('task-guardar'),
  importar: tid('importar'),
  tomarFoto: tid('tomar-foto'),
  tarea: tid('task-item'),
  avisoUbicacion: tid('aviso-ubicacion'),
  fotoCapturada: tid('foto-capturada'),
  badgeOffline: '.badge-offline',
  pendiente: '.task-pendiente',
};

/** XPath de la tarea (ion-item) cuyo título contiene el texto. */
export const tareaConTitulo = (titulo) => `//ion-item[@data-testid="task-item"][.//h2[contains(normalize-space(.), "${titulo}")]]`;

export async function esperarVisible(driver, selector, timeout = 20000) {
  const el = await driver.$(selector);
  await el.waitForDisplayed({ timeout, timeoutMsg: `No se mostró ${selector}` });
  return el;
}

/** Escribe en un campo reintentando: durante las transiciones de página Ionic el input aún no es interactuable. */
export async function escribir(driver, selector, texto) {
  let ultimo;
  for (let i = 0; i < 5; i++) {
    try {
      const host = await esperarVisible(driver, selector);
      await host.waitForClickable({ timeout: 10000 });
      await host.click(); // da foco y sube la etiqueta flotante: el <input> pasa a ser visible
      await (await driver.$(`${selector} input`)).setValue(texto);
      return;
    } catch (e) {
      ultimo = e;
      await driver.pause(1000);
    }
  }
  throw ultimo;
}

/** Inicia sesión por la UI. Si ya hay sesión de otro usuario la cierra primero. */
export async function iniciarSesionUI(driver, email, password) {
  await driver.waitUntil(async () => (await driver.$(sel.loginEmail).isExisting()) || (await driver.$(sel.logout).isExisting()),
    { timeout: 30000, timeoutMsg: 'La app no mostró ni el login ni la lista de tareas' });
  if (await driver.$(sel.logout).isExisting()) await cerrarSesionUI(driver);
  await escribir(driver, sel.loginEmail, email);
  await escribir(driver, sel.loginPassword, password);
  await (await driver.$(sel.loginSubmit)).click();
  await esperarVisible(driver, sel.logout, 30000);
}

export async function cerrarSesionUI(driver) {
  await (await esperarVisible(driver, sel.logout)).click();
  await esperarVisible(driver, sel.loginEmail, 20000);
}

/**
 * Quita el foco del campo de texto y espera a que el teclado se oculte. Si no se hace, el primer clic sobre un
 * botón solo cierra el teclado: el WebView cambia de tamaño a mitad del clic y el evento `click` se pierde
 * (el formulario queda lleno y la tarea no se crea).
 */
export async function soltarTeclado(driver) {
  await driver.execute(() => { document.activeElement?.blur?.(); });
  const alto = await driver.execute(() => window.innerHeight);
  await driver.waitUntil(async () => (await driver.execute(() => window.innerHeight)) >= alto, { timeout: 5000, interval: 300 }).catch(() => {});
  await driver.pause(1000);
}

/** Escribe título/descripción y pulsa Agregar. */
export async function crearTareaUI(driver, titulo, descripcion = 'tarea e2e') {
  await escribir(driver, sel.titulo, titulo);
  await escribir(driver, sel.descripcion, descripcion);
  await soltarTeclado(driver);
  const boton = await driver.$(sel.guardar);
  await driver.waitUntil(async () => !(await boton.getAttribute('class')).includes('button-disabled'),
    { timeout: 15000, interval: 500, timeoutMsg: 'El botón Agregar sigue deshabilitado' });
  await boton.scrollIntoView();
  await boton.click();
  // La app limpia el formulario al terminar de guardar (puede tardar: espera la ubicación). Si el siguiente
  // caso escribiera antes, el formulario borraría lo escrito.
  await driver.waitUntil(async () => (await (await driver.$(`${sel.titulo} input`)).getValue()) === '',
    { timeout: 60000, interval: 500, timeoutMsg: 'El formulario no se limpió: la tarea no se guardó' });
}

export const esperarTarea = (driver, titulo, timeout = 30000) => esperarVisible(driver, tareaConTitulo(titulo), timeout);

export const adminPasswordOk = () => Boolean(config.adminPassword);
