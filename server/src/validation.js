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

const EMAIL_CON_DOMINIO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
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

/** Devuelve { error } o { value } con la tarea limpia (sin campos ajenos como userId). */
export function validarTarea(body = {}) {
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
    const rango = (n, min, max) => n === undefined || n === null || (Number.isFinite(n) && n >= min && n <= max);
    if (!rango(latitude, -90, 90) || !rango(longitude, -180, 180) || !rango(accuracy, 0, ACCURACY_MAX)) {
      return { error: 'La ubicación de la foto no es válida.' };
    }
    value.foto = { url, latitude, longitude, accuracy };
  } else {
    value.foto = null;
  }
  return { value };
}
