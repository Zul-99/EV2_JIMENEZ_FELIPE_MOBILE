/** Foto de una tarea con el lugar donde se tomó (la foto viaja como data URL). */
export interface FotoTarea {
  url: string;
  latitude?: number;
  longitude?: number;
  accuracy?: number;
}

/** Lugar donde se creó la tarea (GPS), independiente de la foto. */
export interface UbicacionTarea {
  latitude: number;
  longitude: number;
  /** Radio de error en metros. */
  accuracy: number;
}

export type Prioridad = 'baja' | 'media' | 'alta';
export const PRIORIDADES: readonly Prioridad[] = ['baja', 'media', 'alta'];

export interface Task {
  /** _id de MongoDB (texto). */
  id: string;
  title: string;
  description: string;
  foto?: FotoTarea | null;
  /** Dónde se creó la tarea. Se captura al crearla y no cambia al editar. */
  ubicacion?: UbicacionTarea | null;
  completada?: boolean;
  prioridad?: Prioridad;
  /** UUID generado en la app (para la sincronización sin conexión). */
  clientId?: string;
  origen?: 'app' | 'jsonplaceholder';
  /** Fechas ISO que asigna el servidor. */
  createdAt?: string;
  updatedAt?: string;
}
