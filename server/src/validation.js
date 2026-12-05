// Validaciones del servidor. Replican las de la app, pero aquí son las que valen:
// la app se puede saltar, la API no.

export const NOMBRE_MAX = 50;
export const EMAIL_MAX = 100;
export const TITULO_MAX = 60;
export const DESCRIPCION_MAX = 200;
/** Tope del data URL de la foto (~1,5 MB de imagen). */
export const FOTO_MAX = 2_000_000;
/** Precisión máxima aceptada del GPS, en metros (100 km ya es una lectura inútil). */
export const ACCURACY_MAX = 100_000;

export const PRIORIDADES = ['baja', 'media', 'alta'];
export const ORIGENES = ['app', 'jsonplaceholder'];
export const CLIENT_ID_MAX = 64;

const EMAIL_CON_DOMINIO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CLIENT_ID = /^[A-Za-z0-9_-]{8,64}$/;
const FOTO_DATA_URL = /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/;

export const normalizarEmail = (email) => String(email ?? '').trim().toLowerCase();

/** Mínimo 8 caracteres, una mayúscula y un número. */
export function errorPassword(password) {
  if (typeof password !== 'string' || password.length < 8) return 'La contraseña debe tener al menos 8 caracteres.';
  if (password.length > 72) return 'La contraseña admite máximo 72 caracteres.'; // límite de bcrypt
  if (!/[A-Z]/.test(password)) return 'La contraseña debe incluir una mayúscula.';
  if (!/\d/.test(password)) return 'La contraseña debe incluir un número.';
  return '';
}

export function errorRegistro({ nombre, email, password }) {
  const n = typeof nombre === 'string' ? nombre.trim() : '';
  if (n.length < 2 || n.length > NOMBRE_MAX) return `El nombre debe tener entre 2 y ${NOMBRE_MAX} caracteres.`;
  const e = normalizarEmail(email);
  if (!EMAIL_CON_DOMINIO.test(e) || e.length > EMAIL_MAX) return 'Ingresa un correo válido.';
  return errorPassword(password);
}

const rango = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;

/** Ubicación de creación: las tres cifras son obligatorias y deben estar en rango. */
function validarUbicacion(u) {
  if (typeof u !== 'object' || u === null || Array.isArray(u)) return false;
  return rango(u.latitude, -90, 90) && rango(u.longitude, -180, 180) && rango(u.accuracy, 0, ACCURACY_MAX);
}

/**
 * Devuelve { error } o { value } con la tarea limpia (sin campos ajenos como userId, createdAt o updatedAt).
 * `creacion` true (POST): admite también ubicacion, clientId y origen, que no cambian después.
 * Los campos opcionales (prioridad, completada...) solo van en `value` si vienen en el cuerpo,
 * así un PUT que no los menciona no los reinicia.
 */
export function validarTarea(body = {}, { creacion = false } = {}) {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (!title) return { error: 'El título es obligatorio.' };
  if (title.length > TITULO_MAX) return { error: `El título admite máximo ${TITULO_MAX} caracteres.` };
  if (description.length > DESCRIPCION_MAX) return { error: `La descripción admite máximo ${DESCRIPCION_MAX} caracteres.` };

  const value = { title, description };
  if (body.foto) {
    const { url, latitude, longitude, accuracy } = body.foto;
    if (typeof url !== 'string' || url.length > FOTO_MAX || !FOTO_DATA_URL.test(url)) {
      return { error: 'La foto no es válida o es demasiado grande.' };
    }
    const opcional = (n, min, max) => n === undefined || n === null || rango(n, min, max);
    if (!opcional(latitude, -90, 90) || !opcional(longitude, -180, 180) || !opcional(accuracy, 0, ACCURACY_MAX)) {
      return { error: 'La ubicación de la foto no es válida.' };
    }
    value.foto = { url, latitude, longitude, accuracy };
  } else if (body.foto !== undefined || creacion) {
    value.foto = null;
  }
  // Un PUT sin "foto" no la toca (el cliente sin conexión no tiene las fotos en su caché); para quitarla: foto: null.

  if (body.prioridad !== undefined) {
    if (!PRIORIDADES.includes(body.prioridad)) return { error: 'La prioridad debe ser baja, media o alta.' };
    value.prioridad = body.prioridad;
  }
  if (body.completada !== undefined) {
    if (typeof body.completada !== 'boolean') return { error: 'El campo completada debe ser verdadero o falso.' };
    value.completada = body.completada;
  }

  if (!creacion && body.editadoEn !== undefined) {
    const t = typeof body.editadoEn === 'string' ? Date.parse(body.editadoEn) : NaN;
    if (Number.isNaN(t)) return { error: 'La fecha editadoEn no es válida.' };
    value.editadoEn = new Date(Math.min(t, Date.now())); // una hora futura no puede ganarle a todas
  }

  if (creacion) {
    if (body.ubicacion !== undefined && body.ubicacion !== null) {
      if (!validarUbicacion(body.ubicacion)) return { error: 'La ubicación de la tarea no es válida.' };
      const { latitude, longitude, accuracy } = body.ubicacion;
      value.ubicacion = { latitude, longitude, accuracy };
    }
    if (body.clientId !== undefined && body.clientId !== null) {
      if (typeof body.clientId !== 'string' || !CLIENT_ID.test(body.clientId)) {
        return { error: 'El clientId no es válido.' };
      }
      value.clientId = body.clientId;
    }
    if (body.origen !== undefined) {
      if (!ORIGENES.includes(body.origen)) return { error: 'El origen no es válido.' };
      value.origen = body.origen;
    }
  }
  return { value };
}
