import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService, leerPayload } from '../auth/auth.service';
import { mensajeDeError } from '../auth/auth.errors';
import { FotoTarea, Prioridad, Task, UbicacionTarea } from '../models/task';
import { ConnectivityService } from './connectivity.service';
import { Operacion, TaskCacheService } from './task-cache.service';

const URL = `${environment.apiUrl}/tasks`;

/** Cada cuántos ms se consulta la API mientras la app está abierta, en primer plano y con red. */
export const INTERVALO_SYNC = 30_000;
/** Margen (ms) que se resta al cursor de `?since` para no perder cambios con la misma marca de tiempo. */
const SOLAPE_CURSOR = 1000;

/** Respuesta de POST /tasks/import. */
export interface ResultadoImportacion {
  importadas: number;
  omitidas: number;
}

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

const PREFIJO_LOCAL = 'local-';
/** Id provisional de una tarea creada sin conexión; al subirla se reemplaza por el de la API. */
const idLocal = (clientId: string) => PREFIJO_LOCAL + clientId;
const esLocal = (id: string) => id.startsWith(PREFIJO_LOCAL);

/** Tarea borrada que devuelve GET /tasks?since (una "tumba"). */
type TareaOTumba = Task & { deletedAt?: string | null };

/**
 * Un 4xx que reintentar no arregla (datos inválidos, tarea inexistente...). Se excluyen 401 (la sesión vencida
 * la maneja el interceptor), 408 y 429 (transitorios).
 */
function esRechazoDefinitivo(e: unknown): boolean {
  return e instanceof HttpErrorResponse && e.status >= 400 && e.status < 500 && ![401, 408, 429].includes(e.status);
}

const esConflicto = (e: unknown) => e instanceof HttpErrorResponse && e.status === 409;

/**
 * Tareas del usuario conectado, con caché local y sincronización (offline-first).
 *
 * - La lista (`getAll`) es siempre la copia local: crear/editar/borrar la modifican al instante y dejan una
 *   operación en una cola persistida (con `clientId` para que reintentarla no duplique nada).
 * - La cola se envía en orden FIFO cuando hay red. Éxito, 409 en un create (ya aplicado) o 404 en un borrado
 *   cuentan como hecho; un 4xx definitivo descarta la operación con un aviso; red caída o 5xx la dejan para
 *   el próximo intento (sin avanzar, para no desordenar).
 * - Con la cola vacía se traen los cambios de la API: la primera vez (o tras un descarte/409) la lista completa;
 *   después solo `?since=<último updatedAt>`, con las tareas borradas como tumbas.
 * - Se sincroniza al abrir sesión, al volver la red, al volver a primer plano y cada INTERVALO_SYNC mientras
 *   la app esté en primer plano y con red.
 * - Conflictos: gana la última escritura (por `editadoEn` en el servidor); borrar gana sobre editar.
 * - La caché (TaskCacheService) guarda texto, ubicación, extra y metadatos, no fotos.
 */
@Injectable({ providedIn: 'root' })
export class TaskService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly cache = inject(TaskCacheService);
  private readonly conexion = inject(ConnectivityService);

  private readonly tasks = signal<Task[]>([]);
  private readonly cola = signal<Operacion[]>([]);
  /** Último error al traer tareas de la API ('' si no hay). */
  readonly error = signal('');
  /** Aviso de operaciones descartadas por la API ('' si no hay). */
  readonly aviso = signal('');
  readonly sincronizando = signal(false);
  /** Cantidad de operaciones esperando para subirse. */
  readonly pendientes = computed(() => this.cola().length);
  private readonly clavesPendientes = computed(() => {
    const claves = new Set<string>();
    for (const op of this.cola()) {
      if (op.clientId) claves.add(op.clientId);
      if (op.tipo !== 'crear') claves.add(op.id);
    }
    return claves;
  });

  private tokenActual: string | null = null;
  private usuarioId: string | null = null;
  /** Cambia con cada sesión: lo que termina de una sesión anterior se ignora. */
  private generacion = 0;
  private listo: Promise<void> = Promise.resolve();
  private cursor: string | null = null;
  private completaPendiente = true;
  private enCurso: Promise<void> | null = null;
  private repetir = false;
  private enVuelo: string | null = null;

  constructor() {
    // Sesión + red + primer plano en un solo efecto: al cambiar cualquiera se sincroniza, y mientras las
    // tres condiciones se cumplan hay un temporizador de polling.
    effect(onCleanup => {
      const token = this.auth.token();
      const activa = this.conexion.enLinea() && this.conexion.enPrimerPlano();
      untracked(() => this.cambiarSesion(token));
      if (!token || !activa) return;
      untracked(() => void this.sincronizar());
      const temporizador = setInterval(() => void this.sincronizar(), INTERVALO_SYNC);
      onCleanup(() => clearInterval(temporizador));
    });
  }

  getAll(): Task[] {
    return this.tasks();
  }

  /** true si la tarea tiene cambios que aún no llegan a la API. */
  esPendiente(task: Task): boolean {
    const claves = this.clavesPendientes();
    return claves.has(task.id) || (!!task.clientId && claves.has(task.clientId));
  }

  cerrarAviso(): void {
    this.aviso.set('');
  }

  /** Trae la lista completa de la API (después de subir lo pendiente). */
  async load(): Promise<void> {
    this.completaPendiente = true;
    await this.sincronizar();
  }

  async add(title: string, description: string, foto: FotoTarea | null = null, extra: NuevaTareaExtra = {}): Promise<void> {
    if (!(await this.sesionLista())) return;
    const clientId = extra.clientId ?? nuevoClientId();
    const ubicacion = extra.ubicacion ?? null;
    const prioridad = extra.prioridad ?? 'media';
    this.fijarTareas(ts => [...ts, {
      id: idLocal(clientId), clientId, title, description, foto, ubicacion, prioridad,
      completada: false, origen: 'app', createdAt: new Date().toISOString() }]);
    this.encolar({ opId: nuevoClientId(), tipo: 'crear', clientId, datos: { title, description, foto, ubicacion, prioridad } });
    await this.sincronizar();
  }

  async update(task: Task): Promise<void> {
    if (!(await this.sesionLista())) return;
    // La tarea pudo cambiar de id provisional a definitivo mientras se editaba: se busca también por clientId.
    const actual = this.tasks().find(t => t.id === task.id)
      ?? (task.clientId ? this.tasks().find(t => t.clientId === task.clientId) : undefined);
    if (!actual) return;
    const nueva: Task = { ...task, id: actual.id, clientId: actual.clientId };
    this.fijarTareas(ts => ts.map(t => (t.id === actual.id ? nueva : t)));
    this.encolar({
      opId: nuevoClientId(), tipo: 'editar', id: actual.id, clientId: actual.clientId, editadoEn: new Date().toISOString(),
      // La ubicación de creación no se envía (no cambia al editar). La foto solo si cambió: sin ella la API no la toca.
      datos: {
        title: nueva.title, description: nueva.description, completada: !!nueva.completada,
        prioridad: nueva.prioridad ?? 'media',
        ...(nueva.foto !== actual.foto && nueva.foto !== undefined && { foto: nueva.foto }),
      },
    });
    await this.sincronizar();
  }

  async remove(id: string): Promise<void> {
    if (!(await this.sesionLista())) return;
    const actual = this.tasks().find(t => t.id === id);
    this.fijarTareas(ts => ts.filter(t => t.id !== id));
    const clientId = actual?.clientId;
    const enVuelo = this.cola().find(o => o.opId === this.enVuelo);
    if (esLocal(id) && clientId && !(enVuelo && this.refiere(enVuelo, clientId))) {
      // Nunca llegó a la API: basta con olvidar sus operaciones.
      this.fijarCola(c => c.filter(o => !this.refiere(o, clientId)));
      return;
    }
    this.encolar({ opId: nuevoClientId(), tipo: 'borrar', id, clientId });
    await this.sincronizar();
  }

  /**
   * Pide a la API que importe tareas de JSONPlaceholder y después sincroniza para traerlas.
   * Requiere red: no pasa por la cola sin conexión. Lanza el HttpErrorResponse (502, 429, red...) para que
   * quien llama muestre el mensaje; la sincronización posterior no se ejecuta si la importación falla.
   */
  async importar(limite: number): Promise<ResultadoImportacion> {
    if (!this.conexion.enLinea()) throw new Error('Importar tareas requiere conexión.');
    const generacion = this.generacion;
    const r = await firstValueFrom(this.http.post<ResultadoImportacion>(`${URL}/import`, { limite }));
    if (generacion === this.generacion) await this.sincronizar();
    return { importadas: r.importadas, omitidas: r.omitidas };
  }

  /** Sube la cola y trae los cambios. Una sola ejecución a la vez: las llamadas durante una piden otra pasada. */
  sincronizar(): Promise<void> {
    if (this.enCurso) {
      this.repetir = true;
      return this.enCurso;
    }
    const ejecucion = (async () => {
      do {
        this.repetir = false;
        await this.pasada();
      } while (this.repetir);
    })().finally(() => {
      this.enCurso = null;
      this.sincronizando.set(false);
    });
    this.enCurso = ejecucion;
    return ejecucion;
  }

  // ---------- sesión y caché ----------

  private cambiarSesion(token: string | null): void {
    if (token === this.tokenActual) return;
    this.tokenActual = token;
    this.generacion++;
    this.usuarioId = token ? leerPayload(token)?.sub ?? null : null;
    this.cursor = null;
    this.completaPendiente = true;
    this.enVuelo = null;
    this.tasks.set([]);
    this.cola.set([]);
    this.error.set('');
    this.aviso.set('');
    const generacion = this.generacion;
    const usuario = this.usuarioId;
    this.listo = usuario ? this.cargarCache(usuario, generacion) : Promise.resolve();
  }

  private async cargarCache(usuario: string, generacion: number): Promise<void> {
    const guardado = await this.cache.get(usuario);
    if (generacion !== this.generacion || !guardado) return;
    this.tasks.set(guardado.tareas);
    this.cola.set(guardado.cola);
  }

  /** Espera a que la caché esté cargada. false si no hay sesión. */
  private async sesionLista(): Promise<boolean> {
    this.error.set('');
    await this.listo;
    return this.usuarioId !== null;
  }

  private guardar(): void {
    // Solo se escribe si la sesión sigue siendo la misma (tras un logout no se debe "resucitar" la caché).
    if (!this.usuarioId || leerPayload(this.auth.token())?.sub !== this.usuarioId) return;
    void this.cache.set(this.usuarioId, { tareas: this.tasks(), cola: this.cola() });
  }

  private fijarTareas(cambio: (ts: Task[]) => Task[]): void {
    const antes = this.tasks();
    const despues = cambio(antes);
    // Un sondeo sin novedades (lo más común cada 30 s) devuelve la misma lista: no hay nada que cifrar ni escribir.
    if (despues === antes) return;
    this.tasks.set(despues);
    this.guardar();
  }

  private fijarCola(cambio: (c: Operacion[]) => Operacion[]): void {
    this.cola.update(cambio);
    this.guardar();
  }

  private encolar(op: Operacion): void {
    this.fijarCola(c => [...c, op]);
  }

  private refiere(op: Operacion, clave: string): boolean {
    return op.clientId === clave || (op.tipo !== 'crear' && op.id === clave);
  }

  // ---------- sincronización ----------

  private async pasada(): Promise<void> {
    const generacion = this.generacion;
    await this.listo;
    if (generacion !== this.generacion || !this.usuarioId || !this.conexion.enLinea()) return;
    this.sincronizando.set(true);
    if (!(await this.vaciarCola(generacion))) return; // quedó algo pendiente: no se trae nada hasta subirlo
    await this.traer(generacion);
  }

  /** Envía las operaciones en orden. true si la cola quedó vacía. */
  private async vaciarCola(generacion: number): Promise<boolean> {
    for (;;) {
      const op = this.cola()[0];
      if (!op) return true;
      this.enVuelo = op.opId;
      try {
        await this.aplicar(op, generacion);
      } catch (e) {
        this.enVuelo = null;
        if (generacion !== this.generacion) return false;
        if (!esRechazoDefinitivo(e)) return false; // sin red, 5xx o sesión vencida: se reintenta luego
        this.descartar(op, e);
        continue;
      }
      this.enVuelo = null;
      if (generacion !== this.generacion) return false;
      this.fijarCola(c => c.filter(o => o.opId !== op.opId));
    }
  }

  private async aplicar(op: Operacion, generacion: number): Promise<void> {
    if (op.tipo === 'crear') {
      let servidor: Task | null;
      try {
        servidor = await firstValueFrom(this.http.post<Task>(URL, { ...op.datos, clientId: op.clientId }));
      } catch (e) {
        if (!esConflicto(e)) throw e;
        // Ya estaba creada (un reintento tras perder la respuesta): se reconcilia con la lista del servidor.
        const todas = await firstValueFrom(this.http.get<Task[]>(URL));
        servidor = todas.find(t => t.clientId === op.clientId) ?? null;
        this.completaPendiente = true;
      }
      if (generacion !== this.generacion) return;
      if (servidor) this.confirmarCreacion(op, servidor);
      else this.olvidar(op.clientId); // creada y luego borrada desde otro dispositivo
      return;
    }
    if (esLocal(op.id)) return; // su creación se descartó: no hay nada que editar o borrar
    if (op.tipo === 'editar') {
      const servidor = await firstValueFrom(
        this.http.put<Task>(`${URL}/${op.id}`, { ...op.datos, editadoEn: op.editadoEn }));
      if (generacion !== this.generacion) return;
      // Con más cambios en cola para la misma tarea se conserva la copia local (ya los incluye).
      if (!this.hayOtrasOperaciones(op, op.id)) {
        this.fijarTareas(ts => ts.map(t => (t.id === servidor.id ? servidor : t)));
      }
      return;
    }
    try {
      await firstValueFrom(this.http.delete<void>(`${URL}/${op.id}`));
    } catch (e) {
      if (!(e instanceof HttpErrorResponse && e.status === 404)) throw e; // ya no existe: mismo resultado
    }
  }

  private hayOtrasOperaciones(op: Operacion, clave: string): boolean {
    return this.cola().some(o => o.opId !== op.opId && this.refiere(o, clave));
  }

  /** La API confirmó la creación: el id provisional pasa a ser el definitivo (también en las operaciones en cola). */
  private confirmarCreacion(op: Operacion & { tipo: 'crear' }, servidor: Task): void {
    const provisional = idLocal(op.clientId);
    const conservarLocal = this.hayOtrasOperaciones(op, op.clientId);
    this.fijarTareas(ts => ts.map(t => {
      if (t.clientId !== op.clientId) return t;
      if (!conservarLocal) return servidor;
      return { ...servidor, title: t.title, description: t.description, completada: t.completada, prioridad: t.prioridad };
    }));
    this.fijarCola(c => c.map(o => (o.tipo !== 'crear' && o.id === provisional ? { ...o, id: servidor.id } : o)));
  }

  /** Quita de la lista y de la cola todo lo de una tarea que no existe en la API. */
  private olvidar(clientId: string): void {
    this.fijarTareas(ts => ts.filter(t => t.clientId !== clientId));
    this.fijarCola(c => c.filter(o => !this.refiere(o, clientId) && !(o.tipo !== 'crear' && o.id === idLocal(clientId))));
  }

  /** La API rechazó la operación y reintentarla no sirve: se quita de la cola y se avisa. */
  private descartar(op: Operacion, e: unknown): void {
    const titulo = op.tipo === 'borrar'
      ? this.tasks().find(t => t.id === op.id)?.title ?? 'una tarea'
      : op.datos.title;
    this.aviso.set(`No se pudo sincronizar «${titulo}» y se descartó el cambio: ${mensajeDeError(e)}`);
    if (op.tipo === 'crear') {
      // Sin su creación, lo demás de esa tarea no tiene sentido (olvidar también quita esta operación).
      this.olvidar(op.clientId);
    } else {
      this.fijarCola(c => c.filter(o => o.opId !== op.opId));
    }
    this.completaPendiente = true; // la lista local ya no coincide con la API: se vuelve a traer completa
  }

  /** Trae de la API lo que cambió y lo mezcla con la copia local, respetando lo que aún está pendiente. */
  private async traer(generacion: number): Promise<void> {
    const completa = this.completaPendiente || !this.cursor;
    const desde = this.cursor ? new Date(Date.parse(this.cursor) - SOLAPE_CURSOR).toISOString() : '';
    const url = completa ? URL : `${URL}?since=${encodeURIComponent(desde)}`;
    let recibidas: TareaOTumba[];
    try {
      recibidas = await firstValueFrom(this.http.get<TareaOTumba[]>(url));
    } catch (e) {
      if (generacion === this.generacion) this.error.set(mensajeDeError(e));
      return;
    }
    if (generacion !== this.generacion) return;
    this.error.set('');
    if (completa) {
      this.fijarTareas(ts => this.mezclarCompleta(ts, recibidas));
      this.completaPendiente = false;
    } else {
      this.fijarTareas(ts => this.mezclarCambios(ts, recibidas));
    }
    const maxima = recibidas.reduce<string | null>(
      (m, t) => (t.updatedAt && (!m || t.updatedAt > m) ? t.updatedAt : m), completa ? null : this.cursor);
    this.cursor = maxima ?? this.cursor;
  }

  private mismaTarea(a: Task, b: Task): boolean {
    return a.id === b.id || (!!a.clientId && a.clientId === b.clientId);
  }

  private borradoPendiente(t: Task): boolean {
    return this.cola().some(o => o.tipo === 'borrar' && (o.id === t.id || (!!t.clientId && o.clientId === t.clientId)));
  }

  /** Lista completa del servidor + lo local con cambios pendientes (editado, creado o borrado sin subir). */
  private mezclarCompleta(locales: Task[], servidor: Task[]): Task[] {
    const resultado = servidor
      .filter(t => !this.borradoPendiente(t))
      .map(t => (this.esPendiente(t) ? locales.find(l => this.mismaTarea(l, t)) ?? t : t));
    for (const local of locales) {
      if (esLocal(local.id) && !resultado.some(r => this.mismaTarea(r, local))) resultado.push(local);
    }
    return resultado;
  }

  /** Cambios desde el último cursor: las tumbas quitan tareas; el resto se agrega o reemplaza. */
  private mezclarCambios(locales: Task[], cambios: TareaOTumba[]): Task[] {
    let resultado = locales;
    for (const cambio of cambios) {
      if (cambio.deletedAt) {
        resultado = resultado.filter(t => !this.mismaTarea(t, cambio));
      } else if (this.esPendiente(cambio) || this.borradoPendiente(cambio)) {
        continue; // lo local, que es más nuevo, se sube primero
      } else if (resultado.some(t => this.mismaTarea(t, cambio))) {
        resultado = resultado.map(t => (this.mismaTarea(t, cambio) ? cambio : t));
      } else {
        resultado = [...resultado, cambio];
      }
    }
    return resultado;
  }
}
