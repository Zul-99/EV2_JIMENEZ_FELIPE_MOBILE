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

/** Clima al crear la tarea (Open-Meteo); lo agrega el servidor. */
export interface ClimaTarea {
  /** °C */
  temperatura: number;
  /** Código WMO. */
  codigo: number;
  descripcion: string;
  obtenidoEn?: string;
}

/** Dirección aproximada del lugar de creación (Nominatim); la agrega el servidor. */
export interface DireccionTarea {
  corta: string;
  completa?: string;
}

/** Datos adicionales de APIs externas. Opcionales: pueden faltar si el servicio no respondió. */
export interface ExtraTarea {
  clima?: ClimaTarea;
  direccion?: DireccionTarea;
}

/** Nombre del icono ionicons para un código de clima WMO. */
export function iconoClima(codigo: number): string {
  if (codigo === 0) return 'sunny-outline';
  if (codigo <= 2) return 'partly-sunny-outline';
  if (codigo === 3) return 'cloudy-outline';
  if (codigo === 45 || codigo === 48) return 'cloud-outline';
  if (codigo >= 95) return 'thunderstorm-outline';
  if ((codigo >= 71 && codigo <= 77) || codigo === 85 || codigo === 86) return 'snow-outline';
  if (codigo >= 51) return 'rainy-outline';
  return 'cloud-outline';
}

export type Prioridad = 'baja' | 'media' | 'alta';
export const PRIORIDADES: readonly Prioridad[] = ['baja', 'media', 'alta'];

export interface Task {
  /** _id de MongoDB (texto). */
  id: string;
  title: string;
  description: string;
  foto?: FotoTarea | null;
  /** Solo en tareas leídas de la caché local (que no guarda fotos): la tarea tenía foto pero no está disponible sin conexión. */
  tieneFoto?: boolean;
  /** Dónde se creó la tarea. Se captura al crearla y no cambia al editar. */
  ubicacion?: UbicacionTarea | null;
  /** Clima y dirección del lugar de creación (puede ser null/ausente). */
  extra?: ExtraTarea | null;
  completada?: boolean;
  prioridad?: Prioridad;
  /** UUID generado en la app (para la sincronización sin conexión). */
  clientId?: string;
  origen?: 'app' | 'jsonplaceholder';
  /** Fechas ISO que asigna el servidor. */
  createdAt?: string;
  updatedAt?: string;
}
