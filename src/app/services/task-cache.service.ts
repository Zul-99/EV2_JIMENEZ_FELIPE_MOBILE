import { Injectable, inject } from '@angular/core';
import { Task } from '../models/task';
import { PREFIJO_CACHE, SECURE_STORE } from './secure-store';

/** Operación pendiente de enviar a la API (se guarda en la cola persistida). */
export type Operacion =
  | { opId: string; tipo: 'crear'; clientId: string; datos: DatosCrear }
  | { opId: string; tipo: 'editar'; id: string; clientId?: string; datos: DatosEditar; editadoEn: string }
  | { opId: string; tipo: 'borrar'; id: string; clientId?: string };

export interface DatosCrear {
  title: string;
  description: string;
  foto?: Task['foto'];
  ubicacion?: Task['ubicacion'];
  prioridad?: Task['prioridad'];
}

export interface DatosEditar {
  title: string;
  description: string;
  /** undefined = no tocar la foto del servidor; null = quitarla. */
  foto?: Task['foto'];
  completada: boolean;
  prioridad: NonNullable<Task['prioridad']>;
}

/** Lo que se guarda por usuario: la lista de tareas y la cola de operaciones pendientes. */
export interface EstadoCache {
  tareas: Task[];
  cola: Operacion[];
}

/**
 * Caché local de las tareas para usar la app sin conexión.
 *
 * Se guarda en almacenamiento seguro (SECURE_STORE: cifrado con Android Keystore; en el navegador no hay
 * cifrado real). Las tareas y la cola son datos personales, por eso no van en Preferences en claro.
 *
 * - Una clave por usuario (`eva3.tareas.<id>`): otro usuario del mismo dispositivo no ve tareas ajenas.
 * - NO guarda fotos (data URL pesadas): las tareas con foto quedan con `tieneFoto: true`, y las
 *   operaciones pendientes pierden la foto al persistirse (la copia en memoria sí la conserva).
 * - Las escrituras se encadenan para que lleguen en orden.
 */
@Injectable({ providedIn: 'root' })
export class TaskCacheService {
  private readonly store = inject(SECURE_STORE);
  private escritura: Promise<unknown> = Promise.resolve();

  async get(userId: string): Promise<EstadoCache | null> {
    try {
      const value = await this.store.get(PREFIJO_CACHE + userId);
      if (!value) return null;
      const estado = JSON.parse(value) as Partial<EstadoCache>;
      return {
        tareas: Array.isArray(estado.tareas) ? estado.tareas : [],
        cola: Array.isArray(estado.cola) ? estado.cola : [],
      };
    } catch {
      return null; // caché ilegible o sin almacenamiento: se parte de cero
    }
  }

  /** Guarda el estado sin fotos. Nunca rechaza. */
  set(userId: string, estado: EstadoCache): Promise<void> {
    const limpio: EstadoCache = {
      tareas: estado.tareas.map(sinFoto),
      cola: estado.cola.map(op => {
        if (op.tipo === 'crear') return { ...op, datos: { ...op.datos, foto: undefined } };
        if (op.tipo === 'editar') return { ...op, datos: { ...op.datos, foto: undefined } };
        return op;
      }),
    };
    return this.encadenar(() => this.store.set(PREFIJO_CACHE + userId, JSON.stringify(limpio)));
  }

  /** Borra la caché y la cola de todos los usuarios (cierre de sesión). */
  clear(): Promise<void> {
    return this.encadenar(async () => {
      const keys = await this.store.keys();
      await Promise.all(keys.filter(k => k.startsWith(PREFIJO_CACHE)).map(key => this.store.remove(key)));
    });
  }

  private encadenar(accion: () => Promise<unknown>): Promise<void> {
    const siguiente = this.escritura.then(accion).then(() => undefined, () => undefined);
    this.escritura = siguiente;
    return siguiente;
  }
}

function sinFoto(t: Task): Task {
  if (!t.foto) return t;
  const { foto, ...resto } = t;
  void foto;
  return { ...resto, tieneFoto: true };
}
