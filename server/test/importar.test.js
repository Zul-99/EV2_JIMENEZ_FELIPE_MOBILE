import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createApp } from '../src/app.js';
import { IMPORT_DESCRIPCION, mapearTodos, titulo, validarImportacion } from '../src/importar.js';
import { Task, User } from '../src/models.js';

process.env.JWT_SECRET = 'secreto-de-pruebas-bastante-largo';
process.env.ENRIQUECER = 'false';

let mongod;
const todo = (id, extra = {}) => ({ userId: 1, id, title: `tarea ${id}`, completed: id % 2 === 0, ...extra });
const lista = (n) => Array.from({ length: n }, (_, i) => todo(i + 1));
const respuesta = (datos, ok = true, status = 200) => ({ ok, status, json: async () => datos });

/** App con fetch simulado: nunca sale a internet. */
const montar = (fetchFn, opciones = {}) => request(createApp({
  loginMaxIntentos: 1000, registroMaxIntentos: 1000, fetchImportar: fetchFn, ...opciones }));
const fetchCon = (datos) => jest.fn(async () => respuesta(datos));

let correo = 0;
async function sesion(api) {
  const res = await api.post('/auth/register').send({ nombre: 'Ana', email: `ana${++correo}@correo.cl`, password: 'Clave1234' });
  return { Authorization: `Bearer ${res.body.token}` };
}

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Task.init();
}, 120_000);
afterAll(async () => { await mongoose.disconnect(); await mongod?.stop(); });
beforeEach(async () => { await Promise.all([User.deleteMany({}), Task.deleteMany({})]); });

describe('POST /tasks/import', () => {
  it('requiere autenticación y no llama a la API externa', async () => {
    const f = fetchCon(lista(3));
    const res = await montar(f).post('/tasks/import');
    expect(res.status).toBe(401);
    expect(f).not.toHaveBeenCalled();
  });

  it('importa y mapea cada todo a una tarea del usuario', async () => {
    const f = fetchCon([todo(1), todo(2)]);
    const api = montar(f);
    const h = await sesion(api);
    const res = await api.post('/tasks/import').set(h);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ importadas: 2, omitidas: 0 });
    expect(res.body.tareas[0]).toMatchObject({
      title: 'tarea 1', description: IMPORT_DESCRIPCION, completada: false, prioridad: 'media', origen: 'jsonplaceholder', ubicacion: null, extra: null });
    expect(res.body.tareas[1].completada).toBe(true);
    expect(f.mock.calls[0][0]).toBe('https://jsonplaceholder.typicode.com/todos?userId=1');
    const guardada = await Task.findOne({ title: 'tarea 2' });
    expect(guardada.externalId).toBe('jsonplaceholder:2');
    expect(String(guardada.userId)).toBe(String((await User.findOne())._id));
    const lectura = await api.get('/tasks').set(h);
    expect(lectura.body).toHaveLength(2);
  });

  it('las tareas importadas salen en GET /tasks?since', async () => {
    const api = montar(fetchCon(lista(2)));
    const h = await sesion(api);
    await api.post('/tasks/import').set(h);
    const res = await api.get('/tasks').query({ since: '2000-01-01T00:00:00Z' }).set(h);
    expect(res.body).toHaveLength(2);
    expect(res.body[0].origen).toBe('jsonplaceholder');
  });

  it('recorta títulos largos a 60 caracteres con "…"', async () => {
    const largo = 'a'.repeat(100);
    const api = montar(fetchCon([todo(1, { title: largo }), todo(2, { title: 'b'.repeat(60) })]));
    const h = await sesion(api);
    const res = await api.post('/tasks/import').set(h);
    expect(res.body.tareas[0].title).toHaveLength(60);
    expect(res.body.tareas[0].title.endsWith('…')).toBe(true);
    expect(res.body.tareas[1].title).toBe('b'.repeat(60)); // justo en el máximo: sin recorte
  });

  it('es idempotente: la segunda vez todo se omite y no se duplica', async () => {
    const api = montar(fetchCon(lista(5)));
    const h = await sesion(api);
    await api.post('/tasks/import').set(h);
    const res = await api.post('/tasks/import').set(h);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ importadas: 0, omitidas: 5, tareas: [] });
    expect(await Task.countDocuments()).toBe(5);
  });

  it('no resucita las tareas importadas que el usuario borró', async () => {
    const api = montar(fetchCon(lista(3)));
    const h = await sesion(api);
    const primera = await api.post('/tasks/import').set(h);
    await api.delete(`/tasks/${primera.body.tareas[0].id}`).set(h);
    const res = await api.post('/tasks/import').set(h);
    expect(res.body).toMatchObject({ importadas: 0, omitidas: 3 });
    expect((await api.get('/tasks').set(h)).body).toHaveLength(2);
  });

  it('cada usuario importa lo suyo (mismo externalId en usuarios distintos)', async () => {
    const api = montar(fetchCon(lista(2)));
    const a = await sesion(api);
    const b = await sesion(api);
    expect((await api.post('/tasks/import').set(a)).body.importadas).toBe(2);
    expect((await api.post('/tasks/import').set(b)).body.importadas).toBe(2);
    expect(await Task.countDocuments()).toBe(4);
  });

  it('respeta limite (por defecto y máximo 20) y userId', async () => {
    const f = fetchCon(lista(30));
    const api = montar(f);
    const h = await sesion(api);
    expect((await api.post('/tasks/import').set(h)).body.importadas).toBe(20);
    await Task.deleteMany({});
    expect((await api.post('/tasks/import').set(h).send({ limite: 5, userId: 3 })).body.importadas).toBe(5);
    expect(f.mock.calls.at(-1)[0]).toContain('userId=3');
    await Task.deleteMany({});
    expect((await api.post('/tasks/import?limite=2&userId=10').set(h)).body.importadas).toBe(2);
    expect(f.mock.calls.at(-1)[0]).toContain('userId=10');
  });

  it.each([
    [{ userId: 0 }], [{ userId: 11 }], [{ userId: 'abc' }], [{ userId: 1.5 }], [{ userId: '1; DROP' }],
    [{ limite: 0 }], [{ limite: 21 }], [{ limite: 'x' }], [{ limite: -1 }],
  ])('rechaza parámetros inválidos %j con 400, sin llamar a la API externa', async (cuerpo) => {
    const f = fetchCon(lista(3));
    const api = montar(f);
    const h = await sesion(api);
    const res = await api.post('/tasks/import').set(h).send(cuerpo);
    expect(res.status).toBe(400);
    expect(f).not.toHaveBeenCalled();
  });

  it('descarta las entradas con forma inválida y los ids repetidos', async () => {
    const api = montar(fetchCon([
      todo(1), null, 'texto', { id: '2', title: 'x', completed: true }, { id: 3, title: 7, completed: true },
      { id: 4, title: 'ok', completed: 'si' }, { id: 5, title: '   ', completed: false }, { id: 1.5, title: 'x', completed: true },
      todo(1), todo(6),
    ]));
    const h = await sesion(api);
    const res = await api.post('/tasks/import').set(h);
    expect(res.body.tareas.map((t) => t.title)).toEqual(['tarea 1', 'tarea 6']);
    expect(res.body.importadas).toBe(2);
  });

  it.each([
    ['respuesta que no es un array', () => respuesta({ error: 'x' })],
    ['HTTP 500', () => respuesta([], false, 500)],
    ['JSON inválido', () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('mal'); } })],
  ])('devuelve 502 genérico si la API externa falla: %s', async (_n, crear) => {
    const api = montar(jest.fn(async () => crear()));
    const h = await sesion(api);
    const res = await api.post('/tasks/import').set(h);
    expect(res.status).toBe(502);
    expect(res.body.error).toMatch(/servicio externo/);
    expect(JSON.stringify(res.body)).not.toMatch(/HTTP|SyntaxError/);
    expect(await Task.countDocuments()).toBe(0);
  });

  it('devuelve 502 si la red falla o hay timeout (se aborta la petición)', async () => {
    const h1 = montar(jest.fn(async () => { throw new TypeError('fetch failed'); }));
    expect((await h1.post('/tasks/import').set(await sesion(h1))).status).toBe(502);
    let abortada = false;
    const colgado = jest.fn((_url, { signal }) => new Promise((_ok, fallo) => {
      signal.addEventListener('abort', () => { abortada = true; fallo(Object.assign(new Error('abort'), { name: 'AbortError' })); });
    }));
    const api = montar(colgado, { importTimeoutMs: 20 });
    const res = await api.post('/tasks/import').set(await sesion(api));
    expect(res.status).toBe(502);
    expect(abortada).toBe(true);
  });

  it('limita las importaciones por usuario (429) sin afectar a otros', async () => {
    const f = fetchCon(lista(1));
    const api = montar(f, { importMaxIntentos: 2 });
    const a = await sesion(api);
    const b = await sesion(api);
    expect((await api.post('/tasks/import').set(a)).status).toBe(201);
    expect((await api.post('/tasks/import').set(a)).status).toBe(201);
    const bloqueada = await api.post('/tasks/import').set(a);
    expect(bloqueada.status).toBe(429);
    expect(bloqueada.body.error).toMatch(/importaciones/);
    expect(f).toHaveBeenCalledTimes(2);
    expect((await api.post('/tasks/import').set(b)).status).toBe(201);
  });
});

describe('funciones de importación', () => {
  it('titulo normaliza espacios y recorta con …', () => {
    expect(titulo('  hola   mundo ')).toBe('hola mundo');
    expect(titulo('x'.repeat(61))).toBe(`${'x'.repeat(59)}…`);
  });
  it('mapearTodos respeta el límite', () => {
    expect(mapearTodos(lista(10), 3)).toHaveLength(3);
  });
  it('validarImportacion usa valores por defecto', () => {
    expect(validarImportacion({}, {})).toEqual({ userId: 1, limite: 20 });
    expect(validarImportacion(undefined, { userId: '4', limite: '7' })).toEqual({ userId: 4, limite: 7 });
  });
});
