/** Foto de una tarea con el lugar donde se tomó (la foto viaja como data URL). */
export interface FotoTarea {
  url: string;
  latitude?: number;
  longitude?: number;
  accuracy?: number;
}

export interface Task {
  /** _id de MongoDB (texto). */
  id: string;
  title: string;
  description: string;
  foto?: FotoTarea | null;
}
