// Importación de tareas desde JSONPlaceholder (API externa de pruebas, sin API key).
// Solo se lee https://jsonplaceholder.typicode.com/todos?userId=<n>; el resultado se valida y se acota antes de guardarlo.
import { DESCRIPCION_MAX, TITULO_MAX } from './validation.js';

export const IMPORT_TIMEOUT_MS = 5000;
export const IMPORT_LIMITE_MAX = 20;
export const IMPORT_USER_ID_MAX = 10;
export const IMPORT_DESCRIPCION = 'Importada desde JSONPlaceholder';
export const PREFIJO_EXTERNAL_ID = 'jsonplaceholder:';
const URL_TODOS = 'https://jsonplaceholder.typicode.com/todos';

/** Error de la API externa (caída, timeout o respuesta inesperada): la ruta lo traduce a 502. */
export class ErrorExterno extends Error {}

/** Entero dentro de [min, max] desde un número o un texto de solo dígitos; null si no es válido. */
function entero(valor, min, max) {
  const n = typeof valor === 'number' ? valor : (typeof valor === 'string' && /^\d{1,3}$/.test(valor) ? Number(valor) : NaN);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

/** Lee userId y limite (del cuerpo o de la query). Devuelve { error } o { userId, limite }. */
export function validarImportacion(body, query) {
  const origen = (campo) => body?.[campo] ?? query?.[campo];
  const rawUser = origen('userId');
  const rawLimite = origen('limite');
  const userId = rawUser === undefined ? 1 : entero(rawUser, 1, IMPORT_USER_ID_MAX);
  if (userId === null) return { error: `userId debe ser un entero entre 1 y ${IMPORT_USER_ID_MAX}.` };
  const limite = rawLimite === undefined ? IMPORT_LIMITE_MAX : entero(rawLimite, 1, IMPORT_LIMITE_MAX);
  if (limite === null) return { error: `limite debe ser un entero entre 1 y ${IMPORT_LIMITE_MAX}.` };
  return { userId, limite };
}

/** Título de la tarea: recortado a TITULO_MAX; si se recorta termina en "…" (que cuenta dentro del máximo). */
export function titulo(texto) {
  const limpio = texto.trim().replace(/\s+/g, ' ');
  return limpio.length > TITULO_MAX ? `${limpio.slice(0, TITULO_MAX - 1).trimEnd()}…` : limpio;
}

const esTodoValido = (t) => typeof t === 'object' && t !== null
  && Number.isSafeInteger(t.id) && t.id > 0
  && typeof t.title === 'string' && t.title.trim() !== ''
  && typeof t.completed === 'boolean';

/** Pide los todos del usuario externo. Lanza ErrorExterno si falla, hay timeout o la forma no es un array. */
export async function leerTodos(userId, { fetchFn = fetch, timeoutMs = IMPORT_TIMEOUT_MS } = {}) {
  const controlador = new AbortController();
  const timer = setTimeout(() => controlador.abort(), timeoutMs);
  try {
    const res = await fetchFn(`${URL_TODOS}?userId=${userId}`, {
      signal: controlador.signal, headers: { Accept: 'application/json' },
    });
    if (!res?.ok) throw new ErrorExterno(`HTTP ${res?.status}`);
    const datos = await res.json();
    if (!Array.isArray(datos)) throw new ErrorExterno('respuesta no es un array');
    return datos;
  } catch (err) {
    if (err instanceof ErrorExterno) throw err;
    throw new ErrorExterno(err?.name === 'AbortError' ? 'timeout' : (err?.message ?? 'error'));
  } finally {
    clearTimeout(timer);
  }
}

/** Todos válidos (hasta `limite`) convertidos a campos de tarea; las entradas inválidas y repetidas se descartan. */
export function mapearTodos(todos, limite) {
  const vistos = new Set();
  const tareas = [];
  for (const t of todos) {
    if (!esTodoValido(t) || vistos.has(t.id)) continue;
    vistos.add(t.id);
    tareas.push({
      title: titulo(t.title),
      description: IMPORT_DESCRIPCION.slice(0, DESCRIPCION_MAX),
      completada: t.completed,
      prioridad: 'media',
      origen: 'jsonplaceholder',
      externalId: `${PREFIJO_EXTERNAL_ID}${t.id}`,
    });
    if (tareas.length >= limite) break;
  }
  return tareas;
}
