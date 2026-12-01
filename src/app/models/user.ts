export type Rol = 'admin' | 'user';

/** Usuario tal como lo entrega la API (nunca incluye contraseña ni hash). */
export interface User {
  id: string;
  nombre: string;
  email: string;
  rol: Rol;
  /** Cantidad de tareas del usuario (solo en el listado de administrador). */
  tareas?: number;
}
