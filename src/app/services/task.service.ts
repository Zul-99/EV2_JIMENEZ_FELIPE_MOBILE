import { HttpClient } from '@angular/common/http';
import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from '../auth/auth.service';
import { mensajeDeError } from '../auth/auth.errors';
import { FotoTarea, Prioridad, Task, UbicacionTarea } from '../models/task';

const URL = `${environment.apiUrl}/tasks`;

/** Datos opcionales al crear una tarea. */
export interface NuevaTareaExtra {
  ubicacion?: UbicacionTarea | null;
  prioridad?: Prioridad;
  clientId?: string;
}

/** UUID v4 para `clientId` (crypto.randomUUID si existe; respaldo para entornos sin él). */
export function nuevoClientId(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (typeof c?.randomUUID === 'function') return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, ch => {
    const r = Math.floor(Math.random() * 16);
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/**
 * Tareas del usuario conectado, guardadas en la API (MongoDB).
 * Mantiene el mismo patrón de antes: un `signal` con la lista y métodos `getAll/add/update/remove`;
 * las páginas casi no cambian, solo que las operaciones ahora son asíncronas.
 */
@Injectable({ providedIn: 'root' })
export class TaskService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  private readonly tasks = signal<Task[]>([]);
  /** Último error de la API ('' si no hay). */
  readonly error = signal('');

  constructor() {
    // Al iniciar o cerrar sesión (o cambiar de usuario) se recarga o vacía la lista.
    effect(() => {
      const token = this.auth.token();
      untracked(() => {
        if (token) void this.load();
        else {
          this.tasks.set([]);
          this.error.set('');
        }
      });
    });
  }

  getAll(): Task[] {
    return this.tasks();
  }

  async load(): Promise<void> {
    await this.ejecutar(async () => this.tasks.set(await firstValueFrom(this.http.get<Task[]>(URL))));
  }

  async add(title: string, description: string, foto: FotoTarea | null = null, extra: NuevaTareaExtra = {}): Promise<void> {
    await this.ejecutar(async () => {
      const creada = await firstValueFrom(this.http.post<Task>(URL, { title, description, foto, ...extra }));
      this.tasks.update(tasks => [...tasks, creada]);
    });
  }

  async update(task: Task): Promise<void> {
    await this.ejecutar(async () => {
      // La ubicación de creación no se envía: no cambia al editar (la API tampoco la acepta).
      const { id, title, description, foto, completada, prioridad } = task;
      const editada = await firstValueFrom(
        this.http.put<Task>(`${URL}/${id}`, { title, description, foto: foto ?? null, completada, prioridad }));
      this.tasks.update(tasks => tasks.map(t => (t.id === editada.id ? editada : t)));
    });
  }

  async remove(id: string): Promise<void> {
    await this.ejecutar(async () => {
      await firstValueFrom(this.http.delete<void>(`${URL}/${id}`));
      this.tasks.update(tasks => tasks.filter(task => task.id !== id));
    });
  }

  private async ejecutar(operacion: () => Promise<void>): Promise<void> {
    this.error.set('');
    try {
      await operacion();
    } catch (e) {
      this.error.set(mensajeDeError(e));
    }
  }
}
