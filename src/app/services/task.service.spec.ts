import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { AuthService } from '../auth/auth.service';
import { Task } from '../models/task';
import { waitFor } from '../testing/wait-for';
import { APP_LIFECYCLE, AppLifecycleApi, NETWORK, NetworkApi } from './connectivity.service';
import { SECURE_STORE } from './secure-store';
import { TaskCacheService } from './task-cache.service';
import { INTERVALO_SYNC, TaskService, nuevoClientId } from './task.service';

const URL = `${environment.apiUrl}/tasks`;
const FOTO = 'data:image/png;base64,AAA=';
const tarea = (id: string, title = 'Tarea', extra: Partial<Task> = {}): Task =>
  ({ id, title, description: 'Desc', foto: null, ...extra });

/** JWT de mentira: la app solo lee `sub` (usuario) para separar la caché. */
function jwtFalso(sub: string): string {
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${b64({ alg: 'HS256' })}.${b64({ sub, rol: 'user', exp: Math.floor(Date.now() / 1000) + 3600 })}.firma`;
}

class RedFalsa implements NetworkApi {
  conectada = true;
  private oyente?: (e: { connected: boolean }) => void;
  async getStatus() { return { connected: this.conectada }; }
  async onChange(cb: (e: { connected: boolean }) => void) { this.oyente = cb; }
  cambiar(conectada: boolean) { this.conectada = conectada; this.oyente?.({ connected: conectada }); TestBed.tick(); }
}

class CicloFalso implements AppLifecycleApi {
  private alReanudar?: () => void;
  private alPausar?: () => void;
  async onResume(cb: () => void) { this.alReanudar = cb; }
  async onPause(cb: () => void) { this.alPausar = cb; }
  reanudar() { this.alReanudar?.(); TestBed.tick(); }
  pausar() { this.alPausar?.(); TestBed.tick(); }
}

const esGet = (req: { method: string; urlWithParams: string }, url = URL) => req.method === 'GET' && req.urlWithParams === url;
const vaciarMicrotareas = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };

describe('TaskService (con caché y sincronización)', () => {
  let service: TaskService;
  let http: HttpTestingController;
  let auth: AuthService;
  let cache: TaskCacheService;
  let red: RedFalsa;
  let ciclo: CicloFalso;

  /** Arma el módulo de pruebas. Se puede llamar de nuevo (tras `resetTestingModule`) para simular reabrir la app. */
  function montar(): void {
    red = red ?? new RedFalsa();
    ciclo = new CicloFalso();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(),
        { provide: NETWORK, useValue: red }, { provide: APP_LIFECYCLE, useValue: ciclo }],
    });
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    cache = TestBed.inject(TaskCacheService);
    service = TestBed.inject(TaskService);
  }

  beforeEach(() => {
    red = new RedFalsa();
    montar();
  });

  afterEach(() => {
    jest.useRealTimers();
    http.verify();
  });

  /** Abre sesión (efecto + carga de caché) sin responder nada todavía. */
  const entrar = async (usuario = 'u1') => {
    auth.token.set(jwtFalso(usuario));
    TestBed.tick();
    await vaciarMicrotareas();
  };
  const esperarPeticion = (metodo: string, url: string): Promise<TestRequest> =>
    waitFor(() => http.expectOne(r => r.method === metodo && r.urlWithParams === url));
  const terminarSync = () => waitFor(() => expect(service.sincronizando()).toBe(false));
  /** Abre sesión con red y responde la carga inicial. */
  const entrarConRed = async (lista: Task[] = [], usuario = 'u1') => {
    await entrar(usuario);
    (await esperarPeticion('GET', URL)).flush(lista);
    await waitFor(() => expect(service.getAll()).toHaveLength(lista.length));
    await terminarSync();
  };
  const sembrarCache = (usuario: string, tareas: Task[], cola: Parameters<TaskCacheService['set']>[1]['cola'] = []) =>
    cache.set(usuario, { tareas, cola });

  describe('lista y caché', () => {
    it('should be created and start empty', () => {
      expect(service).toBeTruthy();
      expect(service.getAll()).toEqual([]);
    });

    it('loads the tasks from the API when a session starts and clears them on logout', async () => {
      await entrarConRed([tarea('1')]);
      expect(service.getAll().map(t => t.id)).toEqual(['1']);

      await auth.logout();
      TestBed.tick();
      expect(service.getAll()).toEqual([]);
    });

    it('exposes the API error and clears it when the session closes', async () => {
      await entrar();
      (await esperarPeticion('GET', URL)).flush({}, { status: 500, statusText: 'Server Error' });
      await waitFor(() => expect(service.error()).not.toBe(''));
      await auth.logout();
      TestBed.tick();
      expect(service.error()).toBe('');
    });

    it('caches the tasks without photos and marks the ones that had one', async () => {
      await entrarConRed([tarea('1', 'Con foto', { foto: { url: FOTO } }), tarea('2', 'Sin foto')]);
      await waitFor(async () => expect(await cache.get('u1')).not.toBeNull());
      const crudo = (await TestBed.inject(SECURE_STORE).get('eva3.tareas.u1'))!;
      expect(crudo).not.toContain('data:image');
      const guardado = (await cache.get('u1'))!;
      expect(guardado.tareas[0]).toMatchObject({ id: '1', tieneFoto: true });
      expect(guardado.tareas[0].foto).toBeUndefined();
      expect(guardado.tareas[1].tieneFoto).toBeUndefined();
      expect(service.getAll()[0].foto?.url).toBe(FOTO); // en memoria la foto sigue
    });

    it('opens offline with the cached tasks and makes no requests', async () => {
      red.conectada = false;
      TestBed.resetTestingModule();
      montar();
      await sembrarCache('u1', [tarea('1', 'Guardada', { tieneFoto: true })]);
      await entrar('u1');
      expect(service.getAll().map(t => t.title)).toEqual(['Guardada']);
      expect(service.getAll()[0].tieneFoto).toBe(true);
      // http.verify() (afterEach) comprueba que no hubo peticiones.
    });

    it('keeps the cache separate per user', async () => {
      red.conectada = false;
      TestBed.resetTestingModule();
      montar();
      await sembrarCache('u1', [tarea('1', 'De Ana')]);
      await sembrarCache('u2', [tarea('2', 'De Beto')]);
      await entrar('u2');
      expect(service.getAll().map(t => t.title)).toEqual(['De Beto']);
      await entrar('u1'); // otra sesión en el mismo dispositivo
      expect(service.getAll().map(t => t.title)).toEqual(['De Ana']);
    });

    it('logout deletes the cache and the queue of every user', async () => {
      red.conectada = false;
      TestBed.resetTestingModule();
      montar();
      await sembrarCache('u1', [tarea('1')]);
      await sembrarCache('u2', [tarea('2')]);
      await entrar('u1');
      await service.add('Pendiente', '');
      await waitFor(async () => expect((await cache.get('u1'))!.cola).toHaveLength(1));

      await auth.logout();
      TestBed.tick();
      await vaciarMicrotareas();
      expect(await cache.get('u1')).toBeNull();
      expect(await cache.get('u2')).toBeNull();
      expect((await TestBed.inject(SECURE_STORE).keys()).filter(k => k.startsWith('eva3.'))).toEqual([]);
      expect(service.pendientes()).toBe(0);
    });
  });

  describe('sin conexión', () => {
    beforeEach(async () => {
      red.conectada = false;
      TestBed.resetTestingModule();
      montar();
      await sembrarCache('u1', [tarea('s1', 'Del servidor', { clientId: 'client-s1-0001' })]);
      await entrar('u1');
    });

    it('add queues the task, shows it as pending and persists it (without the photo)', async () => {
      await service.add('Nueva', 'Desc', { url: FOTO }, { prioridad: 'alta', clientId: 'client-nueva-01' });
      const t = service.getAll()[1];
      expect(t).toMatchObject({ id: 'local-client-nueva-01', title: 'Nueva', prioridad: 'alta', foto: { url: FOTO } });
      expect(service.esPendiente(t)).toBe(true);
      expect(service.esPendiente(service.getAll()[0])).toBe(false);
      expect(service.pendientes()).toBe(1);

      await waitFor(async () => expect((await cache.get('u1'))!.cola).toHaveLength(1));
      const guardado = (await cache.get('u1'))!;
      expect(guardado.tareas[1]).toMatchObject({ title: 'Nueva', tieneFoto: true });
      expect(JSON.stringify(guardado)).not.toContain('data:image');
      expect(guardado.cola[0]).toMatchObject({ tipo: 'crear', clientId: 'client-nueva-01' });
    });

    it('edit and delete are queued and applied locally', async () => {
      await service.update({ ...service.getAll()[0], title: 'Editada', completada: true });
      expect(service.getAll()[0]).toMatchObject({ title: 'Editada', completada: true });
      expect(service.esPendiente(service.getAll()[0])).toBe(true);
      await service.remove('s1');
      expect(service.getAll()).toEqual([]);
      await waitFor(async () => expect((await cache.get('u1'))!.cola.map(o => o.tipo)).toEqual(['editar', 'borrar']));
      expect((await cache.get('u1'))!.tareas).toEqual([]);
    });

    it('deleting a task that never reached the API cancels its operations', async () => {
      await service.add('Efímera', '', null, { clientId: 'client-efimera-1' });
      await service.update({ ...service.getAll()[1], title: 'Efímera 2' });
      await service.remove('local-client-efimera-1');
      expect(service.pendientes()).toBe(0);
      expect(service.getAll().map(t => t.id)).toEqual(['s1']);
    });

    it('uploads the queue in order when the network comes back, then reconciles with the API', async () => {
      await service.add('A', '', null, { clientId: 'client-aaaa-0001' });
      await service.add('B', '', null, { clientId: 'client-bbbb-0002' });
      await service.update({ ...service.getAll()[1], title: 'A editada', completada: true });
      await service.remove('s1');
      expect(service.pendientes()).toBe(4);

      red.cambiar(true);
      const postA = await esperarPeticion('POST', URL);
      expect(postA.request.body).toMatchObject({ title: 'A', clientId: 'client-aaaa-0001' });
      postA.flush(tarea('idA', 'A', { clientId: 'client-aaaa-0001' }), { status: 201, statusText: 'Created' });

      const postB = await esperarPeticion('POST', URL);
      expect(postB.request.body).toMatchObject({ title: 'B', clientId: 'client-bbbb-0002' });
      postB.flush(tarea('idB', 'B', { clientId: 'client-bbbb-0002' }), { status: 201, statusText: 'Created' });

      // El id provisional de A ya se cambió por el definitivo en la edición pendiente.
      const put = await esperarPeticion('PUT', `${URL}/idA`);
      expect(put.request.body).toMatchObject({ title: 'A editada', completada: true });
      expect(put.request.body.editadoEn).toEqual(expect.any(String));
      put.flush(tarea('idA', 'A editada', { clientId: 'client-aaaa-0001', completada: true }));

      (await esperarPeticion('DELETE', `${URL}/s1`)).flush(null, { status: 204, statusText: 'No Content' });

      // Con la cola vacía se reconcilia: lista completa (primera vez en esta sesión).
      (await esperarPeticion('GET', URL)).flush([
        tarea('idA', 'A editada', { clientId: 'client-aaaa-0001', completada: true }),
        tarea('idB', 'B', { clientId: 'client-bbbb-0002' })]);
      await terminarSync();
      expect(service.getAll().map(t => t.id)).toEqual(['idA', 'idB']);
      expect(service.pendientes()).toBe(0);
      expect(service.getAll().some(t => service.esPendiente(t))).toBe(false);
      expect((await cache.get('u1'))!.cola).toEqual([]);
    });

    it('retrying a create the API already applied (409) does not duplicate the task', async () => {
      await service.add('Repetida', '', null, { clientId: 'client-dup-00001' });
      red.cambiar(true);
      (await esperarPeticion('POST', URL)).flush({ error: 'dup' }, { status: 409, statusText: 'Conflict' });
      // Se reconcilia: se busca la tarea por clientId en la lista del servidor.
      const existente = tarea('srv1', 'Repetida', { clientId: 'client-dup-00001', extra: { direccion: { corta: 'Calle 1' } } });
      (await esperarPeticion('GET', URL)).flush([existente]);
      (await esperarPeticion('GET', URL)).flush([existente]);
      await terminarSync();
      expect(service.getAll()).toEqual([existente]);
      expect(service.pendientes()).toBe(0);
      expect(service.aviso()).toBe('');
    });

    it('a 409 on a create whose task was later deleted elsewhere removes it locally', async () => {
      await service.add('Fantasma', '', null, { clientId: 'client-ghost-001' });
      red.cambiar(true);
      (await esperarPeticion('POST', URL)).flush({ error: 'dup' }, { status: 409, statusText: 'Conflict' });
      (await esperarPeticion('GET', URL)).flush([]); // el servidor ya no la lista (borrada)
      (await esperarPeticion('GET', URL)).flush([]);
      await terminarSync();
      expect(service.getAll()).toEqual([]);
      expect(service.pendientes()).toBe(0);
    });

    it('discards an operation rejected with a 4xx (not 409), warns, and continues with the next one', async () => {
      await service.add('Mala', '', null, { clientId: 'client-mala-0001' });
      await service.add('Buena', '', null, { clientId: 'client-buena-001' });
      red.cambiar(true);
      (await esperarPeticion('POST', URL)).flush({ error: 'El título es obligatorio.' }, { status: 400, statusText: 'Bad Request' });
      (await esperarPeticion('POST', URL)).flush(tarea('idB', 'Buena', { clientId: 'client-buena-001' }), { status: 201, statusText: 'Created' });
      (await esperarPeticion('GET', URL)).flush([tarea('s1', 'Del servidor', { clientId: 'client-s1-0001' }), tarea('idB', 'Buena')]);
      await terminarSync();
      expect(service.aviso()).toContain('Mala');
      expect(service.aviso()).toContain('El título es obligatorio.');
      expect(service.getAll().map(t => t.title)).toEqual(['Del servidor', 'Buena']);
      expect(service.pendientes()).toBe(0);
    });

    it('keeps the queue (and does not fetch) when the network fails or the API answers 5xx', async () => {
      await service.add('Pendiente', '', null, { clientId: 'client-pend-0001' });
      red.cambiar(true);
      (await esperarPeticion('POST', URL)).error(new ProgressEvent('error'), { status: 0 });
      await terminarSync();
      expect(service.pendientes()).toBe(1);
      expect(service.aviso()).toBe('');

      ciclo.pausar();
      ciclo.reanudar(); // vuelve a primer plano: reintenta
      (await esperarPeticion('POST', URL)).flush({}, { status: 503, statusText: 'Unavailable' });
      await terminarSync();
      expect(service.pendientes()).toBe(1);

      ciclo.pausar();
      ciclo.reanudar();
      (await esperarPeticion('POST', URL)).flush(tarea('idP', 'Pendiente', { clientId: 'client-pend-0001' }), { status: 201, statusText: 'Created' });
      (await esperarPeticion('GET', URL)).flush([tarea('idP', 'Pendiente', { clientId: 'client-pend-0001' })]);
      await terminarSync();
      expect(service.pendientes()).toBe(0);
    });

    it('does not send the photo of a cached task when editing it (the API keeps its own)', async () => {
      TestBed.resetTestingModule();
      montar();
      await sembrarCache('u1', [tarea('f1', 'Con foto', { tieneFoto: true })]);
      await entrar('u1');
      await service.update({ ...service.getAll()[0], completada: true });
      red.cambiar(true);
      const put = await esperarPeticion('PUT', `${URL}/f1`);
      expect('foto' in put.request.body).toBe(false);
      put.flush(tarea('f1', 'Con foto', { foto: { url: FOTO }, completada: true }));
      (await esperarPeticion('GET', URL)).flush([tarea('f1', 'Con foto', { foto: { url: FOTO }, completada: true })]);
      await terminarSync();
      expect(service.getAll()[0].foto?.url).toBe(FOTO);
      expect(service.getAll()[0].tieneFoto).toBeUndefined();
    });

    it('treats a 404 on DELETE as already done', async () => {
      await service.remove('s1');
      red.cambiar(true);
      (await esperarPeticion('DELETE', `${URL}/s1`)).flush({ error: 'no' }, { status: 404, statusText: 'Not Found' });
      (await esperarPeticion('GET', URL)).flush([]);
      await terminarSync();
      expect(service.aviso()).toBe('');
      expect(service.pendientes()).toBe(0);
    });

    it('keeps the photo in memory until it is uploaded, but a task whose app closed first uploads without it', async () => {
      await service.add('Con foto', '', { url: FOTO }, { clientId: 'client-foto-0001' });
      await waitFor(async () => expect((await cache.get('u1'))!.cola).toHaveLength(1));

      // Misma sesión: la foto viaja.
      red.cambiar(true);
      const post = await esperarPeticion('POST', URL);
      expect(post.request.body.foto).toEqual({ url: FOTO });
      post.flush(tarea('idF', 'Con foto', { clientId: 'client-foto-0001', foto: { url: FOTO } }), { status: 201, statusText: 'Created' });
      (await esperarPeticion('GET', URL)).flush([tarea('idF', 'Con foto', { foto: { url: FOTO } })]);
      await terminarSync();
    });

    it('a task created offline loses its photo if the app is closed before uploading it', async () => {
      await service.add('Con foto', '', { url: FOTO }, { clientId: 'client-foto-0002' });
      await waitFor(async () => expect((await cache.get('u1'))!.cola).toHaveLength(1));

      // "Cerrar y abrir la app": módulo nuevo, la caché es lo único que queda.
      TestBed.resetTestingModule();
      montar();
      await entrar('u1');
      expect(service.getAll()[1]).toMatchObject({ title: 'Con foto', tieneFoto: true });
      red.cambiar(true);
      const post = await esperarPeticion('POST', URL);
      expect(post.request.body.foto ?? null).toBeNull();
      post.flush(tarea('idF', 'Con foto', { clientId: 'client-foto-0002' }), { status: 201, statusText: 'Created' });
      (await esperarPeticion('GET', URL)).flush([tarea('idF', 'Con foto')]);
      await terminarSync();
    });
  });

  describe('sincronización en línea', () => {
    it('sends the data, location and clientId when creating and shows the server response', async () => {
      await entrarConRed();
      const ubicacion = { latitude: -33.4, longitude: -70.6, accuracy: 9 };
      const alta = service.add('Con lugar', 'Desc', null, { ubicacion, prioridad: 'alta', clientId: 'uuid-1234-5678' });
      const post = await esperarPeticion('POST', URL);
      expect(post.request.body).toEqual({
        title: 'Con lugar', description: 'Desc', foto: null, ubicacion, prioridad: 'alta', clientId: 'uuid-1234-5678' });
      const respuesta = tarea('a1', 'Con lugar', { ubicacion, prioridad: 'alta', clientId: 'uuid-1234-5678',
        extra: { direccion: { corta: 'Calle 1' } } });
      post.flush(respuesta, { status: 201, statusText: 'Created' });
      (await esperarPeticion('GET', URL)).flush([respuesta]);
      await alta;
      expect(service.getAll()).toEqual([respuesta]); // con el extra (clima/dirección) que agrega la API
    });

    it('never sends the creation location when editing', async () => {
      const ubicacion = { latitude: -33.4, longitude: -70.6, accuracy: 9 };
      await entrarConRed([tarea('a1', 'Con lugar', { ubicacion, prioridad: 'alta' })]);
      const edicion = service.update({ ...service.getAll()[0], completada: true });
      const put = await esperarPeticion('PUT', `${URL}/a1`);
      expect(put.request.body.ubicacion).toBeUndefined();
      expect(put.request.body).toMatchObject({ completada: true, prioridad: 'alta' });
      put.flush({ ...service.getAll()[0], completada: true });
      (await esperarPeticion('GET', URL)).flush([{ ...service.getAll()[0], completada: true }]);
      await edicion;
      expect(service.getAll()[0].completada).toBe(true);
    });

    it('removes a task through the API', async () => {
      await entrarConRed([tarea('a1')]);
      const baja = service.remove('a1');
      await waitFor(() => expect(service.getAll()).toEqual([])); // optimista: sale de la lista antes de la respuesta
      (await esperarPeticion('DELETE', `${URL}/a1`)).flush(null, { status: 204, statusText: 'No Content' });
      (await esperarPeticion('GET', URL)).flush([]);
      await baja;
      expect(service.getAll()).toEqual([]);
    });

    it('polls every 30 seconds with ?since and applies changes and deletions', async () => {
      jest.useFakeTimers();
      await entrar();
      http.expectOne(r => esGet(r)).flush([tarea('1', 'Uno', { updatedAt: '2026-01-01T10:00:00.000Z' }),
        tarea('2', 'Dos', { updatedAt: '2026-01-01T10:05:00.000Z' })]);
      await vaciarMicrotareas();
      expect(service.getAll()).toHaveLength(2);

      await jest.advanceTimersByTimeAsync(INTERVALO_SYNC - 1);
      http.expectNone(() => true);
      await jest.advanceTimersByTimeAsync(1);
      await vaciarMicrotareas();
      const since = new Date(Date.parse('2026-01-01T10:05:00.000Z') - 1000).toISOString();
      http.expectOne(r => esGet(r, `${URL}?since=${encodeURIComponent(since)}`)).flush([
        { id: '1', deletedAt: '2026-01-01T10:10:00.000Z', updatedAt: '2026-01-01T10:10:00.000Z' },
        tarea('2', 'Dos editada', { updatedAt: '2026-01-01T10:06:00.000Z' }),
        tarea('3', 'Tres', { updatedAt: '2026-01-01T10:07:00.000Z' })]);
      await vaciarMicrotareas();
      expect(service.getAll().map(t => t.title)).toEqual(['Dos editada', 'Tres']);

      // El cursor avanza: la siguiente consulta usa el updatedAt más nuevo recibido (menos el solape de 1 s).
      await jest.advanceTimersByTimeAsync(INTERVALO_SYNC);
      await vaciarMicrotareas();
      const siguiente = new Date(Date.parse('2026-01-01T10:10:00.000Z') - 1000).toISOString();
      http.expectOne(r => esGet(r, `${URL}?since=${encodeURIComponent(siguiente)}`)).flush([]);
      await vaciarMicrotareas();
    });

    it('does not rewrite the encrypted cache when a poll brings no changes', async () => {
      jest.useFakeTimers();
      await entrar();
      http.expectOne(r => esGet(r)).flush([tarea('1', 'Uno', { updatedAt: '2026-01-01T10:00:00.000Z' })]);
      await vaciarMicrotareas();
      const escribir = jest.spyOn(cache, 'set');

      await jest.advanceTimersByTimeAsync(INTERVALO_SYNC);
      await vaciarMicrotareas();
      http.expectOne(r => r.method === 'GET' && r.urlWithParams.startsWith(`${URL}?since=`)).flush([]);
      await vaciarMicrotareas();
      expect(escribir).not.toHaveBeenCalled();

      // Con un cambio real sí se guarda.
      await jest.advanceTimersByTimeAsync(INTERVALO_SYNC);
      await vaciarMicrotareas();
      http.expectOne(r => r.method === 'GET' && r.urlWithParams.startsWith(`${URL}?since=`))
        .flush([tarea('1', 'Uno editada', { updatedAt: '2026-01-01T10:01:00.000Z' })]);
      await vaciarMicrotareas();
      expect(escribir).toHaveBeenCalledTimes(1);
    });

    it('does not let a polled change overwrite a local edit that is still pending', async () => {
      jest.useFakeTimers();
      await entrar();
      http.expectOne(r => esGet(r)).flush([tarea('1', 'Uno', { updatedAt: '2026-01-01T10:00:00.000Z' })]);
      await vaciarMicrotareas();

      red.conectada = false; red.cambiar(false);
      await service.update({ ...service.getAll()[0], title: 'Mi edición' });
      red.cambiar(true);
      await vaciarMicrotareas();
      const put = http.expectOne(r => r.method === 'PUT');
      expect(put.request.body.title).toBe('Mi edición');
      put.flush(tarea('1', 'Mi edición', { updatedAt: '2026-01-01T10:20:00.000Z' }));
      await vaciarMicrotareas();
      http.expectOne(r => r.method === 'GET').flush([tarea('1', 'Mi edición', { updatedAt: '2026-01-01T10:20:00.000Z' })]);
      await vaciarMicrotareas();
      expect(service.getAll()[0].title).toBe('Mi edición');
    });

    it('stops polling in the background and while offline, and resumes when it can', async () => {
      jest.useFakeTimers();
      await entrar();
      http.expectOne(r => esGet(r)).flush([tarea('1', 'Uno', { updatedAt: '2026-01-01T10:00:00.000Z' })]);
      await vaciarMicrotareas();

      ciclo.pausar();
      await jest.advanceTimersByTimeAsync(INTERVALO_SYNC * 3);
      http.expectNone(() => true);

      red.cambiar(false);
      ciclo.reanudar(); // primer plano pero sin red
      await jest.advanceTimersByTimeAsync(INTERVALO_SYNC * 3);
      http.expectNone(() => true);
    });

    it('syncs right away when the app returns to the foreground (resume)', async () => {
      jest.useFakeTimers();
      await entrar();
      http.expectOne(r => esGet(r)).flush([tarea('1', 'Uno', { updatedAt: '2026-01-01T10:00:00.000Z' })]);
      await vaciarMicrotareas();

      ciclo.pausar();
      ciclo.reanudar();
      await vaciarMicrotareas();
      http.expectOne(r => r.method === 'GET' && r.urlWithParams.startsWith(`${URL}?since=`)).flush([]);
      await vaciarMicrotareas();
    });

    it('syncs when the network comes back', async () => {
      jest.useFakeTimers();
      red.conectada = false;
      TestBed.resetTestingModule();
      montar();
      await sembrarCache('u1', [tarea('1', 'Guardada')]);
      await entrar('u1');
      http.expectNone(() => true);

      red.cambiar(true);
      await vaciarMicrotareas();
      http.expectOne(r => esGet(r)).flush([tarea('1', 'Guardada'), tarea('2', 'Nueva del servidor')]);
      await vaciarMicrotareas();
      expect(service.getAll().map(t => t.title)).toEqual(['Guardada', 'Nueva del servidor']);
    });

    it('stops everything after logout: a late response does not bring the tasks back or rewrite the cache', async () => {
      await entrar();
      const lectura = await esperarPeticion('GET', URL);
      await auth.logout();
      TestBed.tick();
      lectura.flush([tarea('1', 'Tardía')]);
      await vaciarMicrotareas();
      expect(service.getAll()).toEqual([]);
      expect(await cache.get('u1')).toBeNull();
    });
  });

  describe('importación desde JSONPlaceholder', () => {
    it('calls POST /tasks/import with the limit and then syncs to bring the tasks', async () => {
      await entrarConRed([tarea('1')]);
      const importacion = service.importar(10);
      const post = await esperarPeticion('POST', `${URL}/import`);
      expect(post.request.body).toEqual({ limite: 10 });
      post.flush({ importadas: 2, omitidas: 1, tareas: [] }, { status: 201, statusText: 'Created' });
      const importadas = [tarea('2', 'Importada', { origen: 'jsonplaceholder' }), tarea('3', 'Otra', { origen: 'jsonplaceholder' })];
      (await esperarPeticion('GET', URL)).flush([tarea('1'), ...importadas]);
      expect(await importacion).toEqual({ importadas: 2, omitidas: 1 });
      expect(service.getAll().map(t => t.id)).toEqual(['1', '2', '3']);
      expect(service.getAll()[1].origen).toBe('jsonplaceholder');
    });

    it('does not sync and propagates the error when the API answers 502 or 429', async () => {
      await entrarConRed();
      for (const status of [502, 429]) {
        const importacion = service.importar(5);
        const rechazo = importacion.catch((e: unknown) => e);
        (await esperarPeticion('POST', `${URL}/import`)).flush({ error: 'fallo' }, { status, statusText: 'Error' });
        expect((await rechazo) as { status: number }).toMatchObject({ status });
        http.expectNone(r => r.method === 'GET');
      }
    });

    it('requires a connection and never goes through the offline queue', async () => {
      await entrarConRed();
      red.cambiar(false);
      await expect(service.importar(5)).rejects.toThrow(/conexión/);
      http.expectNone(() => true);
      expect(service.pendientes()).toBe(0);
    });
  });

  it('generates a UUID clientId', () => {
    expect(nuevoClientId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(nuevoClientId()).not.toBe(nuevoClientId());
  });
});
