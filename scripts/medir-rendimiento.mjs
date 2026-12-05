#!/usr/bin/env node
/**
 * Mide el rendimiento de la app en un emulador Android y escribe JSON + Markdown (F9 de la EVU3).
 *
 * Requisitos: Node 22+ (WebSocket y fetch globales), adb en el SDK, un emulador/dispositivo con el APK debug
 * instalado y la sesión YA iniciada (cuenta demo) en la pantalla "Mis tareas". La API debe estar en :3000
 * (solo para --sembrar / --limpiar).
 *
 * Uso:
 *   node scripts/medir-rendimiento.mjs --sembrar 40            crea 40 tareas "Perf NN" (la mitad con foto)
 *   node scripts/medir-rendimiento.mjs --etiqueta antes        mide y guarda docs/evidencia/rendimiento/antes.{json,md}
 *   node scripts/medir-rendimiento.mjs --etiqueta despues --reps 7
 *   node scripts/medir-rendimiento.mjs --comparar antes-a,antes-b build-a,build-b final-a,final-b --nombres "Antes|Build|Final"
 *       genera rendimiento.md: una columna por configuración (promedio de sus rondas) y el % de cambio frente a la primera
 *   node scripts/medir-rendimiento.mjs --limpiar               borra las tareas "Perf NN"
 *   node scripts/medir-rendimiento.mjs --solo-tamano --apk <ruta>   solo el punto 1, sin emulador
 *
 * Opciones: --serial emulator-5554  --reps 7  --pasadas 3 (series de scroll)  --salida <carpeta>
 *   --avd <nombre>  apaga y arranca ese AVD desde cero antes de medir (recomendado: tras un rato encendido el emulador
 *   se degrada y los frames de scroll se disparan, así que cada medición debe partir de un AVD recién arrancado).
 *   --apk <ruta>  APK que se instala (adb install -r) y cuyo tamaño se informa. Para un tamaño fiel compílalo desde cero
 *   (`gradlew clean assembleDebug`): el empaquetado incremental de Gradle deja huecos y el archivo no encoge al quitar assets.
 *
 * Qué mide (en este orden): 1) tamaño de la web (www/) dentro del APK y del APK; 2) arranque en frío (am start -W) y, por CDP,
 * DOMContentLoaded/load/FCP/LCP/JS/heap de la WebView; 3) memoria (dumpsys meminfo: proceso de la app + proceso
 * de renderizado de la WebView); 4) fluidez al hacer scroll (dumpsys gfxinfo). Siempre se informa la mediana.
 * La contraseña del admin demo se lee de ADMIN_DEMO_PASSWORD o de server/.env y nunca se imprime ni se guarda.
 */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PAQUETE = 'cl.felipejimenez.tareas';
const ACTIVIDAD = `${PAQUETE}/.MainActivity`;
const API = 'http://localhost:3000';

// ---------- argumentos ----------
const args = process.argv.slice(2);
const opcion = (nombre, porDefecto) => {
  const i = args.indexOf(`--${nombre}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : porDefecto;
};
const bandera = (nombre) => args.includes(`--${nombre}`);
const serial = opcion('serial', 'emulator-5554');
const reps = Number(opcion('reps', 7));
const pasadas = Number(opcion('pasadas', 3));
const salida = resolve(raiz, opcion('salida', 'docs/evidencia/rendimiento'));
const apkRuta = resolve(raiz, opcion('apk', join('android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk')));

const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || join(process.env.LOCALAPPDATA ?? '', 'Android', 'Sdk');
const adbExe = join(sdk, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb');
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (...a) => execFileSync(adbExe, ['-s', serial, ...a], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const sh = (cmd) => adb('shell', cmd);

const mediana = (xs) => {
  const v = xs.filter((x) => typeof x === 'number' && Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};
const redondear = (n, d = 1) => (n === null || n === undefined ? null : Math.round(n * 10 ** d) / 10 ** d);
const mb = (bytes) => redondear(bytes / 1048576, 2);

// ---------- API (sembrar / limpiar) ----------
function contrasenaDemo() {
  if (process.env.ADMIN_DEMO_PASSWORD) return process.env.ADMIN_DEMO_PASSWORD;
  const f = join(raiz, 'server', '.env');
  if (existsSync(f)) {
    const l = readFileSync(f, 'utf8').split(/\r?\n/).find((x) => /^\s*ADMIN_DEMO_PASSWORD\s*=/.test(x));
    if (l) return l.replace(/^\s*ADMIN_DEMO_PASSWORD\s*=\s*/, '').trim().replace(/^["']|["']$/g, '');
  }
  throw new Error('Define ADMIN_DEMO_PASSWORD o ponla en server/.env');
}
async function api(ruta, { metodo = 'GET', cuerpo, token } = {}) {
  const r = await fetch(`${API}${ruta}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const texto = await r.text();
  if (!r.ok && r.status !== 204) throw new Error(`${metodo} ${ruta} -> ${r.status}`);
  return texto ? JSON.parse(texto) : null;
}
async function tokenDemo() {
  const r = await api('/auth/login', { metodo: 'POST', cuerpo: { email: 'admin@demo.cl', password: contrasenaDemo() } });
  return r.token;
}
async function sembrar(n) {
  const token = await tokenDemo();
  const existentes = await api('/tasks', { token });
  const yaSembradas = existentes.filter((t) => /^Perf \d+$/.test(t.title)).length;
  const foto = existentes.find((t) => t.foto?.url)?.foto;
  if (!foto) console.warn('No hay una tarea con foto para copiar: se siembra sin fotos.');
  for (let i = yaSembradas + 1; i <= yaSembradas + n; i++) {
    const conFoto = foto && i % 2 === 0;
    await api('/tasks', {
      metodo: 'POST', token,
      cuerpo: {
        title: `Perf ${String(i).padStart(2, '0')}`,
        description: 'Tarea de prueba para medir el rendimiento de la lista.',
        prioridad: ['baja', 'media', 'alta'][i % 3],
        ...(conFoto && { foto: { url: foto.url } }),
        clientId: crypto.randomUUID(),
      },
    });
  }
  console.log(`Sembradas ${n} tareas "Perf NN". Total de tareas ahora: ${(await api('/tasks', { token })).length}`);
}
async function limpiar() {
  const token = await tokenDemo();
  const todas = await api('/tasks', { token });
  const perf = todas.filter((t) => /^Perf \d+$/.test(t.title));
  for (const t of perf) await api(`/tasks/${t.id}`, { metodo: 'DELETE', token });
  console.log(`Borradas ${perf.length} tareas "Perf NN".`);
}

// ---------- emulador recién arrancado ----------
async function reiniciarEmulador(avd) {
  const emulador = join(sdk, 'emulator', process.platform === 'win32' ? 'emulator.exe' : 'emulator');
  try { execFileSync(adbExe, ['-s', serial, 'emu', 'kill'], { stdio: 'ignore' }); } catch { /* no había emulador */ }
  await dormir(8000);
  const puerto = serial.split('-')[1];
  spawn(emulador, ['-avd', avd, '-port', puerto, '-no-snapshot', '-no-audio', '-no-boot-anim'], { detached: true, stdio: 'ignore' }).unref();
  execFileSync(adbExe, ['wait-for-device']);
  for (let i = 0; i < 140; i++) {
    await dormir(3000);
    try { if (sh('getprop sys.boot_completed').trim() === '1') break; } catch { /* aún arrancando */ }
  }
  await dormir(25000); // deja asentarse al sistema (si se mide antes, el arranque sale más lento)
  sh('input keyevent 82');
}

// ---------- 1. tamaño ----------
/** Entradas del APK (zip) leyendo su directorio central: { nombre, bytes (sin comprimir), comprimido }. */
function entradasZip(ruta) {
  const b = readFileSync(ruta);
  let fin = b.length - 22;
  while (fin >= 0 && b.readUInt32LE(fin) !== 0x06054b50) fin--;
  if (fin < 0) throw new Error(`${ruta} no es un zip/APK válido`);
  const total = b.readUInt16LE(fin + 10);
  let p = b.readUInt32LE(fin + 16);
  const entradas = [];
  for (let n = 0; n < total; n++) {
    const largoNombre = b.readUInt16LE(p + 28);
    entradas.push({
      nombre: b.toString('utf8', p + 46, p + 46 + largoNombre),
      comprimido: b.readUInt32LE(p + 20), bytes: b.readUInt32LE(p + 24),
    });
    p += 46 + largoNombre + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
  }
  return entradas;
}
/** Tamaño de lo que de verdad viaja en el APK: la web (assets/public) y el archivo completo. */
function medirTamano() {
  const lista = entradasZip(apkRuta).filter((e) => e.nombre.startsWith('assets/public/') && !e.nombre.endsWith('/'));
  const js = lista.filter((x) => x.nombre.endsWith('.js')).sort((a, b) => b.bytes - a.bytes);
  const mapas = lista.filter((x) => x.nombre.endsWith('.map'));
  const suma = (xs, k = 'bytes') => xs.reduce((s, x) => s + x[k], 0);
  return {
    wwwMB: mb(suma(lista)),
    wwwComprimidoMB: mb(suma(lista, 'comprimido')),
    wwwArchivos: lista.length,
    jsArchivos: js.length,
    jsTotalMB: mb(suma(js)),
    sourceMaps: mapas.length,
    sourceMapsMB: mb(suma(mapas)),
    apkMB: mb(statSync(apkRuta).size),
    jsPrincipales: js.slice(0, 6).map((x) => ({ archivo: x.nombre.replace('assets/public/', ''), KB: redondear(x.bytes / 1024, 1) })),
  };
}

// ---------- CDP ----------
function pidApp() {
  return sh(`pidof ${PAQUETE}`).trim().split(/\s+/)[0] || null;
}
async function conectarCdp(pid, puerto = 9333) {
  const sockets = sh('cat /proc/net/unix').split(/\r?\n/).map((l) => l.match(/@(webview_devtools_remote_\d+)/)?.[1]).filter(Boolean);
  const nombre = sockets.find((s) => s.endsWith(`_${pid}`)) ?? sockets[0];
  if (!nombre) throw new Error('No hay socket webview_devtools_remote (¿WebView depurable?)');
  adb('forward', `tcp:${puerto}`, `localabstract:${nombre}`);
  const objetivos = await (await fetch(`http://127.0.0.1:${puerto}/json`)).json();
  const pagina = objetivos.find((o) => o.type === 'page');
  if (!pagina) throw new Error('Sin página en el WebView');
  const ws = new WebSocket(pagina.webSocketDebuggerUrl);
  await new Promise((ok, mal) => { ws.onopen = ok; ws.onerror = () => mal(new Error('WebSocket CDP')); });
  let id = 0;
  const pendientes = new Map();
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pendientes.has(d.id)) { pendientes.get(d.id)(d); pendientes.delete(d.id); }
  };
  const enviar = (method, params = {}) => new Promise((ok) => { const i = ++id; pendientes.set(i, ok); ws.send(JSON.stringify({ id: i, method, params })); });
  return { enviar, cerrar: () => { try { ws.close(); } catch { /* nada */ } try { adb('forward', '--remove', `tcp:${puerto}`); } catch { /* ya liberado */ } } };
}

/** Espera (rAF) a que exista el primer "task-item" y devuelve la hora en ms desde el inicio de la navegación. */
const EXPR_LISTA = `new Promise((ok) => {
  const t0 = performance.now();
  const paso = () => {
    if (document.querySelector('[data-testid="task-item"]')) {
      const nav = performance.getEntriesByType('navigation')[0];
      return ok({ url: location.href, lista: performance.now(), inmediato: performance.now() - t0 < 50,
        dcl: nav?.domContentLoadedEventEnd, load: nav?.loadEventEnd });
    }
    if (performance.now() - t0 > 25000) return ok({ url: location.href, lista: null });
    requestAnimationFrame(paso);
  };
  paso();
})`;

const EXPR_PINTURA = `(() => {
  const nav = performance.getEntriesByType('navigation')[0];
  const fcp = performance.getEntriesByName('first-contentful-paint')[0];
  const recursos = performance.getEntriesByType('resource');
  const js = recursos.filter((r) => /\\.js(\\?|$)/.test(r.name));
  const tareas = recursos.find((r) => /\\/tasks(\\?|$)/.test(r.name));
  return new Promise((ok) => {
    let lcp = null;
    try {
      new PerformanceObserver((l) => { const e = l.getEntries(); lcp = e[e.length - 1]?.startTime ?? lcp; })
        .observe({ type: 'largest-contentful-paint', buffered: true });
    } catch { /* sin LCP */ }
    setTimeout(() => ok({
      dcl: nav?.domContentLoadedEventEnd, load: nav?.loadEventEnd, fcp: fcp?.startTime ?? null, lcp,
      jsRecursos: js.length, jsDescargaMs: js.length ? Math.max(...js.map((r) => r.responseEnd)) - Math.min(...js.map((r) => r.startTime)) : 0,
      tareasRespuestaMs: tareas?.responseEnd ?? null,
    }), 300);
  });
})()`;

async function medirWebView(pid) {
  let cdp = null;
  let lista = null;
  for (let intento = 0; intento < 40 && !(lista && lista.lista); intento++) {
    try {
      cdp ??= await conectarCdp(pid);
      const r = await cdp.enviar('Runtime.evaluate', { expression: EXPR_LISTA, awaitPromise: true, returnByValue: true });
      const v = r.result?.result?.value;
      if (v?.url?.startsWith('http://localhost') && v.lista) lista = v;
      else if (!v) { cdp.cerrar(); cdp = null; }
    } catch { cdp?.cerrar(); cdp = null; }
    if (!(lista && lista.lista)) await dormir(300);
  }
  if (!cdp || !lista) { cdp?.cerrar(); throw new Error('La lista de tareas no apareció: ¿sesión iniciada y API arriba?'); }
  await dormir(1500); // deja terminar `load` y el LCP
  await cdp.enviar('Performance.enable');
  const pint = (await cdp.enviar('Runtime.evaluate', { expression: EXPR_PINTURA, awaitPromise: true, returnByValue: true })).result.result.value;
  const met = Object.fromEntries(((await cdp.enviar('Performance.getMetrics')).result?.metrics ?? []).map((m) => [m.name, m.value]));
  cdp.cerrar();
  return {
    listaMs: redondear(lista.lista), listaInmediata: lista.inmediato,
    dclMs: redondear(pint.dcl), loadMs: redondear(pint.load), fcpMs: redondear(pint.fcp), lcpMs: redondear(pint.lcp),
    tareasRespuestaMs: redondear(pint.tareasRespuestaMs), jsRecursos: pint.jsRecursos, jsDescargaMs: redondear(pint.jsDescargaMs),
    heapUsadoMB: mb(met.JSHeapUsedSize ?? 0),
  };
}

// ---------- 2. arranque ----------
function arrancar() {
  sh(`am force-stop ${PAQUETE}`);
  const salidaAm = sh(`am start -W -n ${ACTIVIDAD}`);
  const num = (k) => Number(salidaAm.match(new RegExp(`${k}:\\s*(\\d+)`))?.[1] ?? NaN);
  return { crudo: salidaAm, total: num('TotalTime'), espera: num('WaitTime'), esta: num('ThisTime') };
}

// ---------- 3. memoria ----------
function pssDe(texto) {
  const m = texto.match(/TOTAL PSS:\s+(\d+)/) ?? texto.match(/^\s*TOTAL\s+(\d+)/m);
  return m ? Number(m[1]) / 1024 : null;
}
function medirMemoria() {
  const app = sh(`dumpsys meminfo ${PAQUETE}`);
  const ps = sh('ps -A');
  const render = ps.split(/\r?\n/).filter((l) => /sandboxed_process|webview_zygote|:sandbox/i.test(l)).map((l) => l.trim().split(/\s+/)[1]).filter(Boolean);
  let renderMB = 0;
  const crudoRender = [];
  for (const pid of render) {
    const t = sh(`dumpsys meminfo ${pid}`);
    crudoRender.push(t);
    renderMB += pssDe(t) ?? 0;
  }
  const appMB = pssDe(app);
  return { appMB: redondear(appMB), renderMB: redondear(renderMB), totalMB: redondear((appMB ?? 0) + renderMB), crudo: app + '\n' + crudoRender.join('\n') };
}

// ---------- 4. fluidez ----------
function leerGfx(t) {
  const num = (re) => Number(t.match(re)?.[1] ?? NaN);
  return {
    frames: num(/Total frames rendered:\s*(\d+)/),
    janky: num(/Janky frames:\s*(\d+)/),
    jankyPct: num(/Janky frames:\s*\d+\s*\(([\d.]+)%\)/),
    p50: num(/50th percentile:\s*(\d+)ms/), p90: num(/90th percentile:\s*(\d+)ms/),
    p95: num(/95th percentile:\s*(\d+)ms/), p99: num(/99th percentile:\s*(\d+)ms/),
  };
}
async function medirScroll() {
  const tam = sh('wm size').match(/(\d+)x(\d+)/);
  const w = Number(tam[1]); const h = Number(tam[2]);
  const x = Math.round(w / 2);
  const arriba = Math.round(h * 0.25); const abajo = Math.round(h * 0.8);
  sh(`dumpsys gfxinfo ${PAQUETE} reset`);
  for (let i = 0; i < 10; i++) { sh(`input swipe ${x} ${abajo} ${x} ${arriba} 350`); await dormir(250); }
  for (let i = 0; i < 10; i++) { sh(`input swipe ${x} ${arriba} ${x} ${abajo} 350`); await dormir(250); }
  await dormir(500);
  const crudo = sh(`dumpsys gfxinfo ${PAQUETE}`);
  return { ...leerGfx(crudo), crudo };
}

// ---------- ejecución ----------
function tablaMd(titulo, filas) {
  return `${titulo}\n\n| Métrica | Valor |\n|---|---|\n${filas.map(([k, v]) => `| ${k} | ${v} |`).join('\n')}\n`;
}

async function medir(etiqueta) {
  mkdirSync(join(salida, 'crudo'), { recursive: true });
  if (bandera('avd')) { console.log(`Arrancando ${opcion('avd')} desde cero...`); await reiniciarEmulador(opcion('avd')); }
  const info = {
    etiqueta, fecha: new Date().toISOString(),
    avd: sh('getprop ro.boot.qemu.avd_name').trim() || sh('getprop ro.product.model').trim(),
    android: `${sh('getprop ro.build.version.release').trim()} (API ${sh('getprop ro.build.version.sdk').trim()})`,
    webview: (sh('dumpsys webviewupdate').match(/Current WebView package \(name, version\):\s*\(([^)]*)\)/)?.[1] ?? '').trim(),
  };
  if (bandera('apk')) { console.log(`Instalando ${apkRuta}`); adb('install', '-r', apkRuta); await dormir(1500); }
  console.log(`[${etiqueta}] ${info.avd} Android ${info.android}`);

  const tamano = medirTamano();
  console.log('[1/4] tamaño', tamano.wwwMB, 'MB www,', tamano.apkMB, 'MB APK');

  console.log(`[2/4] arranque en frío x${reps}`);
  const arranques = [];
  const memorias = [];
  for (let i = 1; i <= reps; i++) {
    sh('am kill-all');
    const a = arrancar();
    writeFileSync(join(salida, 'crudo', `${etiqueta}-am-start-${i}.txt`), a.crudo);
    await dormir(500);
    const pid = pidApp();
    let web = {};
    try { web = await medirWebView(pid); } catch (e) { console.warn(`  rep ${i}: ${e.message}`); }
    await dormir(2500);
    const mem = medirMemoria();
    if (i <= 3) writeFileSync(join(salida, 'crudo', `${etiqueta}-meminfo-${i}.txt`), mem.crudo);
    arranques.push({ ...a, ...web, crudo: undefined });
    memorias.push({ appMB: mem.appMB, renderMB: mem.renderMB, totalMB: mem.totalMB });
    console.log(`  rep ${i}: Total ${a.total} ms, Wait ${a.espera} ms, lista ${web.listaMs} ms, FCP ${web.fcpMs}, load ${web.loadMs}, mem ${mem.totalMB} MB`);
  }
  const campo = (xs, k) => redondear(mediana(xs.map((x) => x[k])));

  console.log(`[4/4] fluidez: ${pasadas} series de scroll`);
  const scrolls = [];
  for (let i = 1; i <= pasadas; i++) {
    arrancar();
    await medirWebView(pidApp()).catch(() => {});
    await dormir(1000);
    const s = await medirScroll();
    writeFileSync(join(salida, 'crudo', `${etiqueta}-gfxinfo-${i}.txt`), s.crudo);
    scrolls.push({ ...s, crudo: undefined });
    console.log(`  serie ${i}: ${s.frames} frames, janky ${s.janky} (${s.jankyPct}%), p50 ${s.p50} p90 ${s.p90} p95 ${s.p95} p99 ${s.p99} ms`);
  }

  const resultado = {
    ...info, reps, tamano,
    arranque: {
      totalMs: campo(arranques, 'total'), waitMs: campo(arranques, 'espera'),
      listaMs: campo(arranques, 'listaMs'), dclMs: campo(arranques, 'dclMs'), loadMs: campo(arranques, 'loadMs'),
      fcpMs: campo(arranques, 'fcpMs'), lcpMs: campo(arranques, 'lcpMs'), tareasRespuestaMs: campo(arranques, 'tareasRespuestaMs'),
      arranqueAngularMs: redondear(mediana(arranques.map((x) => (x.fcpMs ?? NaN) - (x.loadMs ?? NaN)))), heapUsadoMB: campo(arranques, 'heapUsadoMB'),
      jsRecursos: campo(arranques, 'jsRecursos'), jsDescargaMs: campo(arranques, 'jsDescargaMs'),
      muestras: arranques.map((a) => ({ total: a.total, espera: a.espera, lista: a.listaMs, fcp: a.fcpMs, load: a.loadMs })),
    },
    memoria: {
      appMB: campo(memorias, 'appMB'), renderMB: campo(memorias, 'renderMB'), totalMB: campo(memorias, 'totalMB'),
      muestras: memorias.map((m) => m.totalMB),
    },
    fluidez: {
      frames: redondear(mediana(scrolls.map((s) => s.frames)), 0), janky: redondear(mediana(scrolls.map((s) => s.janky)), 0),
      jankyPct: campo(scrolls, 'jankyPct'), p50: campo(scrolls, 'p50'), p90: campo(scrolls, 'p90'),
      p95: campo(scrolls, 'p95'), p99: campo(scrolls, 'p99'),
      muestras: scrolls.map((s) => ({ frames: s.frames, janky: s.janky, jankyPct: s.jankyPct, p50: s.p50, p90: s.p90, p95: s.p95, p99: s.p99 })),
    },
  };
  writeFileSync(join(salida, `${etiqueta}.json`), JSON.stringify(resultado, null, 2));
  writeFileSync(join(salida, `${etiqueta}.md`), mdIndividual(resultado));
  console.log(`Listo: ${join(salida, `${etiqueta}.md`)}`);
}

function mdIndividual(r) {
  const a = r.arranque; const m = r.memoria; const f = r.fluidez; const t = r.tamano;
  return [
    `# Mediciones de rendimiento: ${r.etiqueta}`,
    '',
    `- Fecha: ${r.fecha}`,
    `- Emulador: ${r.avd}, Android ${r.android}; WebView ${r.webview || 'n/d'}`,
    `- Repeticiones de arranque: ${r.reps} (mediana); series de scroll: ${f.muestras.length} (mediana)`,
    '',
    tablaMd('## 1. Tamaño', [
      ['Web dentro del APK, sin comprimir (MB)', t.wwwMB], ['Web dentro del APK, comprimida (MB)', t.wwwComprimidoMB], ['Archivos web', t.wwwArchivos], ['JS (archivos / MB)', `${t.jsArchivos} / ${t.jsTotalMB}`],
      ['Source maps (archivos / MB)', `${t.sourceMaps} / ${t.sourceMapsMB}`], ['APK debug (MB)', t.apkMB],
      ...t.jsPrincipales.map((j) => [`JS: ${j.archivo}`, `${j.KB} KB`]),
    ]),
    tablaMd('## 2. Arranque en frío', [
      ['am start -W TotalTime (ms)', a.totalMs], ['am start -W WaitTime (ms)', a.waitMs],
      ['Hasta ver la lista de tareas (ms desde navegación)', a.listaMs], ['DOMContentLoaded (ms)', a.dclMs], ['load (ms)', a.loadMs],
      ['First Contentful Paint (ms)', a.fcpMs], ['Largest Contentful Paint (ms)', a.lcpMs], ['Respuesta de GET /tasks (ms)', a.tareasRespuestaMs],
      ['Arranque de Angular: FCP - load (ms)', a.arranqueAngularMs], ['JSHeapUsedSize (MB)', a.heapUsadoMB],
    ]),
    tablaMd('## 3. Memoria (PSS)', [
      ['Proceso de la app (MB)', m.appMB], ['Otros procesos WebView (zygote/sandbox) (MB)', m.renderMB], ['Total (MB)', m.totalMB],
    ]),
    tablaMd('## 4. Fluidez (scroll de 20 gestos)', [
      ['Frames', f.frames], ['Janky frames', `${f.janky} (${f.jankyPct}%)`],
      ['p50 / p90 / p95 / p99 (ms)', `${f.p50} / ${f.p90} / ${f.p95} / ${f.p99}`],
    ]),
    '## Muestras individuales',
    '',
    `- Arranque (TotalTime ms): ${a.muestras.map((x) => x.total).join(', ')}`,
    `- Hasta la lista (ms): ${a.muestras.map((x) => x.lista).join(', ')}`,
    `- Memoria total (MB): ${m.muestras.join(', ')}`,
    `- Janky % por serie: ${f.muestras.map((x) => x.jankyPct).join(', ')}`,
    '',
  ].join('\n');
}

// ---------- comparación ----------
/** Promedia (entre rondas) las medianas numéricas de varios JSON de medición. */
function promediar(jsons) {
  const unir = (objs) => {
    const base = objs[0];
    if (typeof base === 'number') return redondear(objs.reduce((s, x) => s + x, 0) / objs.length, 2);
    if (Array.isArray(base) || base === null || typeof base !== 'object') return base;
    return Object.fromEntries(Object.keys(base).map((k) => [k, unir(objs.map((o) => o[k]))]));
  };
  return { ...unir(jsons), rondas: jsons.length };
}
/**
 * grupos: lista de etiquetas separadas por coma, una por configuración (la primera es la base de los %).
 * Cada grupo promedia sus rondas, p. ej.: --comparar antes-a,antes-b build-a,build-b final-a,final-b
 */
function comparar(grupos) {
  const leer = (lista) => lista.split(',').map((e) => JSON.parse(readFileSync(join(salida, `${e}.json`), 'utf8')));
  const rondas = grupos.map(leer);
  const datos = rondas.map(promediar);
  const nombres = opcion('nombres', grupos.map((g, i) => (i === 0 ? 'Antes' : `Después ${i}`)).join('|')).split('|');
  const base = datos[0];
  const fila = (nombre, lee) => {
    const valores = datos.map(lee);
    const celdas = valores.map((v, i) => {
      if (i === 0 || !valores[0]) return `${v}`;
      const pct = redondear(((v - valores[0]) / valores[0]) * 100);
      return `${v} (${pct > 0 ? '+' : ''}${pct} %)`;
    });
    return `| ${nombre} | ${celdas.join(' | ')} |`;
  };
  const a = (k) => (d) => d.arranque[k];
  const lineas = [
    `# ${opcion('titulo', 'Rendimiento: antes y después')} (${rondas[0][0].avd}, Android ${rondas[0][0].android})`,
    '',
    `Cada configuración se midió en ${base.rondas} rondas, cada una con el emulador recién arrancado y con el orden de las configuraciones ` +
    `invertido entre rondas (para que la deriva del emulador no favorezca a ninguna). En cada ronda: mediana de ${rondas[0][0].reps} arranques en frío ` +
    `(la memoria se mide tras cada arranque) y de ${rondas[0][0].fluidez.muestras.length} series de scroll de 20 gestos sobre ` +
    'una lista de 43 tareas (22 con foto). La tabla muestra el promedio de las medianas de las rondas y, entre paréntesis, el cambio frente a la primera columna ' +
    '(negativo = mejora: menos tiempo, peso o frames lentos). El tamaño del APK es de una compilación desde cero.',
    '',
    `| Métrica | ${nombres.join(' | ')} |`,
    `|---|${nombres.map(() => '---|').join('')}`,
    fila('Web (www/) sin comprimir (MiB)', (d) => d.tamano.wwwMB),
    fila('Web (www/) comprimida en el APK (MiB)', (d) => d.tamano.wwwComprimidoMB),
    fila('APK debug (MiB)', (d) => d.tamano.apkMB),
    fila('JS total (MiB)', (d) => d.tamano.jsTotalMB),
    fila('Archivos JS', (d) => d.tamano.jsArchivos),
    fila('Source maps (MiB)', (d) => d.tamano.sourceMapsMB),
    fila('Arranque: TotalTime (ms)', a('totalMs')),
    fila('Arranque: WaitTime (ms)', a('waitMs')),
    fila('Hasta ver la lista de tareas (ms)', a('listaMs')),
    fila('First Contentful Paint (ms)', a('fcpMs')),
    fila('Arranque de Angular: FCP - load (ms)', a('arranqueAngularMs')),
    fila('DOMContentLoaded (ms)', a('dclMs')),
    fila('load (ms)', a('loadMs')),
    fila('JSHeapUsedSize (MiB)', a('heapUsadoMB')),
    fila('Memoria app (PSS MiB)', (d) => d.memoria.appMB),
    fila('Memoria total (PSS MiB)', (d) => d.memoria.totalMB),
    fila('Janky frames al hacer scroll (%)', (d) => d.fluidez.jankyPct),
    fila('Frame p50 (ms)', (d) => d.fluidez.p50),
    fila('Frame p90 (ms)', (d) => d.fluidez.p90),
    fila('Frame p95 (ms)', (d) => d.fluidez.p95),
    fila('Frame p99 (ms)', (d) => d.fluidez.p99),
    '',
    `Rondas: ${grupos.map((g, i) => `${nombres[i]} = ${g}`).join('; ')}. Detalle por ronda en esos .md/.json; salidas crudas en \`crudo/\`.`,
    '',
  ];
  writeFileSync(join(salida, opcion('nombre', 'rendimiento.md')), lineas.join('\n'));
  console.log(lineas.join('\n'));
}

// ---------- main ----------
const iComparar = args.indexOf('--comparar');
if (iComparar >= 0) comparar(args.slice(iComparar + 1).filter((x, k, todos) => !x.startsWith('--') && !(todos[k - 1] ?? '').startsWith('--')));
else if (bandera('sembrar')) await sembrar(Number(opcion('sembrar', 40)));
else if (bandera('limpiar')) await limpiar();
else if (bandera('solo-tamano')) console.log(JSON.stringify(medirTamano(), null, 2));
else await medir(opcion('etiqueta', 'medicion'));
