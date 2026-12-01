import { HttpErrorResponse } from '@angular/common/http';

/** Mensaje legible para un error de la API (usa el campo `error` que devuelve el servidor). */
export function mensajeDeError(error: unknown, porDefecto = 'No se pudo completar la operación.'): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return 'No se pudo conectar con el servidor. Revisa tu conexión.';
    const mensaje = error.error?.error;
    if (typeof mensaje === 'string') return mensaje;
  }
  return porDefecto;
}
