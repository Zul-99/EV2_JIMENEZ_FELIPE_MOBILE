// Datos extra de cada tarea desde APIs externas gratuitas (best effort: si algo falla, la tarea se guarda igual).
//  - Clima actual: Open-Meteo (sin API key).
//  - Dirección: geocodificación inversa de Nominatim (política: User-Agent identificable, máx. 1 petición/s).

export const TIMEOUT_MS = 3000;
export const USER_AGENT = 'EVU3-TareasApp/1.0 (proyecto academico)';
export const NOMINATIM_INTERVALO_MS = 1100; // margen sobre el máximo de 1 petición/s
const ESPERA_MAXIMA_MS = 2000; // si la cola de Nominatim obliga a esperar más, se omite la dirección

/** Códigos WMO (weather_code de Open-Meteo) → descripción corta en español. */
export const DESCRIPCION_WMO = {
  0: 'Despejado', 1: 'Mayormente despejado', 2: 'Parcialmente nublado', 3: 'Nublado',
  45: 'Niebla', 48: 'Niebla con escarcha',
  51: 'Llovizna ligera', 53: 'Llovizna', 55: 'Llovizna intensa', 56: 'Llovizna helada', 57: 'Llovizna helada intensa',
  61: 'Lluvia ligera', 63: 'Lluvia', 65: 'Lluvia intensa', 66: 'Lluvia helada', 67: 'Lluvia helada intensa',
  71: 'Nevada ligera', 73: 'Nieve', 75: 'Nevada intensa', 77: 'Granizo fino',
  80: 'Chubascos ligeros', 81: 'Chubascos', 82: 'Chubascos violentos',
  85: 'Chubascos de nieve', 86: 'Chubascos de nieve intensos',
  95: 'Tormenta', 96: 'Tormenta con granizo', 99: 'Tormenta con granizo fuerte',
};

export const descripcionClima = (codigo) => DESCRIPCION_WMO[codigo] ?? 'Clima desconocido';

/** fetch + timeout con AbortController; devuelve el JSON o lanza. */
async function pedirJson(url, { fetchFn, timeoutMs, headers }) {
  const controlador = new AbortController();
  const timer = setTimeout(() => controlador.abort(), timeoutMs);
  try {
    const res = await fetchFn(url, { signal: controlador.signal, headers });
    if (!res?.ok) throw new Error(`HTTP ${res?.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/** Clima actual. Lanza si la respuesta no tiene la forma esperada. */
export async function consultarClima({ latitude, longitude }, { fetchFn = fetch, timeoutMs = TIMEOUT_MS, ahora = () => new Date() } = {}) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(latitude)}`
    + `&longitude=${encodeURIComponent(longitude)}&current=temperature_2m,weather_code`;
  const datos = await pedirJson(url, { fetchFn, timeoutMs, headers: { Accept: 'application/json' } });
  const temperatura = datos?.current?.temperature_2m;
  const codigo = datos?.current?.weather_code;
  if (typeof temperatura !== 'number' || !Number.isFinite(temperatura) || !Number.isInteger(codigo)) {
    throw new Error('respuesta de clima inválida');
  }
  return { temperatura, codigo, descripcion: descripcionClima(codigo), obtenidoEn: ahora() };
}

/** Dirección corta legible (calle + número, comuna/ciudad) a partir de la respuesta jsonv2 de Nominatim. */
export function direccionCorta(datos) {
  const a = datos.address ?? {};
  const calle = [a.road ?? a.pedestrian ?? a.footway ?? a.path, a.house_number].filter(Boolean).join(' ');
  const zona = a.suburb ?? a.neighbourhood ?? a.city_district ?? a.city ?? a.town ?? a.village ?? a.municipality ?? a.county;
  const ciudad = a.city ?? a.town ?? a.village ?? a.municipality;
  const partes = [calle, zona, ciudad && ciudad !== zona ? ciudad : null].filter(Boolean);
  if (partes.length) return partes.slice(0, 3).join(', ');
  return datos.display_name.split(',').slice(0, 2).map((s) => s.trim()).join(', ');
}

export async function consultarDireccion({ latitude, longitude }, { fetchFn = fetch, timeoutMs = TIMEOUT_MS } = {}) {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(latitude)}`
    + `&lon=${encodeURIComponent(longitude)}&accept-language=es&zoom=18`;
  const datos = await pedirJson(url, { fetchFn, timeoutMs, headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } });
  if (typeof datos?.display_name !== 'string' || !datos.display_name.trim()) throw new Error('respuesta de dirección inválida');
  return { corta: direccionCorta(datos).slice(0, 200), completa: datos.display_name.slice(0, 500) };
}

/**
 * Limitador en memoria: reserva turnos separados por `intervaloMs`.
 * `reservar()` devuelve la espera (ms) que le toca al turno; la reserva se hace al pedirla.
 */
export function crearLimitador(intervaloMs = NOMINATIM_INTERVALO_MS, reloj = Date.now) {
  let proximo = 0;
  return {
    reservar(esperaMaxima = Infinity) {
      const ahora = reloj();
      const inicio = Math.max(ahora, proximo);
      if (inicio - ahora > esperaMaxima) return null; // demasiada cola: no se reserva
      proximo = inicio + intervaloMs;
      return inicio - ahora;
    },
  };
}

const dormir = (ms) => new Promise((resolver) => setTimeout(resolver, ms));

const avisar = (servicio, err) =>
  console.warn(`[enriquecer] ${servicio} no disponible: ${err?.name === 'AbortError' ? 'timeout' : (err?.message ?? 'error')}`);

/**
 * Crea la función que enriquece una ubicación. Devuelve `{clima?, direccion?}` o `undefined` si no hay datos.
 * Nunca lanza.
 */
export function crearEnriquecedor({
  fetchFn = fetch, habilitado = true, timeoutMs = TIMEOUT_MS, limitador = crearLimitador(), esperar = dormir,
} = {}) {
  return async function enriquecer(ubicacion) {
    if (!habilitado || ubicacion?.latitude == null || ubicacion?.longitude == null) return undefined;
    const opciones = { fetchFn, timeoutMs };
    const direccion = async () => {
      const espera = limitador.reservar(ESPERA_MAXIMA_MS);
      if (espera === null) throw new Error('cola de Nominatim llena');
      if (espera > 0) await esperar(espera);
      return consultarDireccion(ubicacion, opciones);
    };
    const [clima, dir] = await Promise.allSettled([consultarClima(ubicacion, opciones), direccion()]);
    if (clima.status === 'rejected') avisar('clima', clima.reason);
    if (dir.status === 'rejected') avisar('dirección', dir.reason);
    const extra = {};
    if (clima.status === 'fulfilled') extra.clima = clima.value;
    if (dir.status === 'fulfilled') extra.direccion = dir.value;
    return Object.keys(extra).length ? extra : undefined;
  };
}
