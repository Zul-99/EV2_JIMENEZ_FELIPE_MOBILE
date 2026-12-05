// Cliente mínimo de la API REST para preparar y limpiar datos de prueba (usuarios @example.com y sus tareas).
import { config } from './config.mjs';

async function llamar(metodo, ruta, { token, cuerpo } = {}) {
  const res = await fetch(`${config.apiUrl}${ruta}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    ...(cuerpo && { body: JSON.stringify(cuerpo) }),
  });
  const texto = await res.text();
  let datos;
  try { datos = texto ? JSON.parse(texto) : null; } catch { datos = texto; }
  if (!res.ok) throw new Error(`${metodo} ${ruta} -> ${res.status} ${JSON.stringify(datos)}`);
  return datos;
}

export async function registrar({ nombre, email, password }) {
  return llamar('POST', '/auth/register', { cuerpo: { nombre, email, password } });
}

export async function iniciarSesion(email, password) {
  return llamar('POST', '/auth/login', { cuerpo: { email, password } });
}

export const tareasDe = (token) => llamar('GET', '/tasks', { token });

/** Borra TODAS las tareas del usuario del token (el usuario de prueba es solo de las pruebas). */
export async function borrarTareasDe(token) {
  for (const t of await tareasDe(token)) await llamar('DELETE', `/tasks/${t.id}`, { token });
}

/** Elimina un usuario (y sus tareas) con la cuenta admin. */
export async function eliminarUsuario(tokenAdmin, userId) {
  await llamar('DELETE', `/users/${userId}`, { token: tokenAdmin });
}
