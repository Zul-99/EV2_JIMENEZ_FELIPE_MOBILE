import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createApp, parseTrustProxy } from '../src/app.js';
import { firmarToken } from '../src/auth.js';
import { Task, User } from '../src/models.js';
import { seedAdmin } from '../src/seed.js';
import { validarTarea } from '../src/validation.js';

process.env.JWT_SECRET = 'secreto-de-pruebas-bastante-largo';
process.env.ADMIN_DEMO_PASSWORD = 'Admin123!';
process.env.ENRIQUECER = 'false'; // las pruebas de la API nunca salen a internet (ver enriquecer.test.js)

let mongod;
let api;
const FOTO = 'data:image/png;base64,iVBORw0KGgo=';

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Task.init(); // construye los índices (el único parcial de clientId) antes de las pruebas
  api = request(createApp({ loginMaxIntentos: 1000, registroMaxIntentos: 1000 }));
}, 120_000);

afterAll(async () => {
  await mongoose.disconnect();
  await mongod?.stop();
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), Task.deleteMany({})]);
  await seedAdmin();
});

const registrar = (email = 'ana@correo.cl', extra = {}) =>
  api.post('/auth/register').send({ nombre: 'Ana', email, password: 'Clave1234', ...extra });
const login = (email, password) => api.post('/auth/login').send({ email, password });
const conToken = (token) => ({ Authorization: `Bearer ${token}` });

describe('registro y login', () => {
  it('registra un usuario con rol user, guarda hash y devuelve un JWT', async () => {
    const res = await registrar();
    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user).toMatchObject({ nombre: 'Ana', email: 'ana@correo.cl', rol: 'user' });
    expect(res.body.user.passwordHash).toBeUndefined();
    const guardado = await User.findOne({ email: 'ana@correo.cl' }).select('+passwordHash');
    expect(guardado.passwordHash).not.toContain('Clave1234');
    expect(guardado.passwordHash).toMatch(/^\$2[aby]\$12\$/);
  });

  it('ignora un rol enviado por el cliente', async () => {
    const res = await registrar('x@correo.cl', { rol: 'admin' });
    expect(res.body.user.rol).toBe('user');
  });

  it('rechaza contraseñas débiles, correos inválidos y duplicados', async () => {
    expect((await registrar('a@correo.cl', { password: 'corta1A' })).status).toBe(400);
    expect((await registrar('a@correo.cl', { password: 'sinmayuscula1' })).status).toBe(400);
    expect((await registrar('a@correo.cl', { password: 'SinNumeroAqui' })).status).toBe(400);
    expect((await registrar('sin-dominio@correo')).status).toBe(400);
    expect((await registrar()).status).toBe(201);
    expect((await registrar('ANA@correo.cl')).status).toBe(409);
  });

  it('inicia sesión y usa un mensaje genérico ante credenciales inválidas', async () => {
    await registrar();
    const ok = await login('ana@correo.cl', 'Clave1234');
    expect(ok.status).toBe(200);
    const malaClave = await login('ana@correo.cl', 'Otra12345');
    const noExiste = await login('nadie@correo.cl', 'Clave1234');
    expect(malaClave.status).toBe(401);
    expect(noExiste.status).toBe(401);
    expect(malaClave.body).toEqual(noExiste.body);
  });

  it('crea el admin de demostración (una sola vez) y permite entrar con él', async () => {
    expect(await seedAdmin()).toBe(false);
    expect(await User.countDocuments({ email: 'admin@demo.cl' })).toBe(1);
    const res = await login('admin@demo.cl', 'Admin123!');
    expect(res.status).toBe(200);
    expect(res.body.user.rol).toBe('admin');
  });

  it('GET /auth/me exige token válido', async () => {
    expect((await api.get('/auth/me')).status).toBe(401);
    expect((await api.get('/auth/me').set(conToken('basura'))).status).toBe(401);
    const { body } = await registrar();
    const me = await api.get('/auth/me').set(conToken(body.token));
    expect(me.body).toMatchObject({ email: 'ana@correo.cl', rol: 'user' });
  });
});

describe('tareas', () => {
  let ana;
  let beto;
  beforeEach(async () => {
    ana = (await registrar('ana@correo.cl')).body.token;
    beto = (await registrar('beto@correo.cl', { nombre: 'Beto' })).body.token;
  });

  it('exige token', async () => {
    expect((await api.get('/tasks')).status).toBe(401);
    expect((await api.post('/tasks').send({ title: 'x' })).status).toBe(401);
  });

  it('crea, lista, edita y borra solo las tareas propias', async () => {
    const creada = await api.post('/tasks').set(conToken(ana)).send({ title: ' Comprar ', description: 'Pan' });
    expect(creada.status).toBe(201);
    expect(creada.body).toMatchObject({ title: 'Comprar', description: 'Pan', foto: null });

    expect((await api.get('/tasks').set(conToken(ana))).body).toHaveLength(1);
    expect((await api.get('/tasks').set(conToken(beto))).body).toHaveLength(0);

    const editada = await api.put(`/tasks/${creada.body.id}`).set(conToken(ana)).send({ title: 'Nuevo', description: '' });
    expect(editada.body.title).toBe('Nuevo');

    // Beto no puede tocar la tarea de Ana.
    expect((await api.put(`/tasks/${creada.body.id}`).set(conToken(beto)).send({ title: 'Hack' })).status).toBe(404);
    expect((await api.delete(`/tasks/${creada.body.id}`).set(conToken(beto))).status).toBe(404);

    expect((await api.delete(`/tasks/${creada.body.id}`).set(conToken(ana))).status).toBe(204);
    expect((await api.get('/tasks').set(conToken(ana))).body).toHaveLength(0);
  });

  it('toma el userId del token y no del cuerpo', async () => {
    const otro = await User.findOne({ email: 'beto@correo.cl' });
    await api.post('/tasks').set(conToken(ana)).send({ title: 'Mía', userId: otro.id });
    expect((await api.get('/tasks').set(conToken(beto))).body).toHaveLength(0);
  });

  it('valida título, largos y foto', async () => {
    const crear = (body) => api.post('/tasks').set(conToken(ana)).send(body);
    expect((await crear({ title: '   ' })).status).toBe(400);
    expect((await crear({ title: 'x'.repeat(61) })).status).toBe(400);
    expect((await crear({ title: 'ok', description: 'x'.repeat(201) })).status).toBe(400);
    expect((await crear({ title: 'ok', foto: { url: 'http://evil.cl/x.png' } })).status).toBe(400);
  });

  it('guarda la foto con su ubicación dentro de la tarea', async () => {
    const res = await api.post('/tasks').set(conToken(ana))
      .send({ title: 'Con foto', foto: { url: FOTO, latitude: -33.4, longitude: -70.6, accuracy: 12 } });
    expect(res.status).toBe(201);
    expect(res.body.foto).toEqual({ url: FOTO, latitude: -33.4, longitude: -70.6, accuracy: 12 });
    const lista = await api.get('/tasks').set(conToken(ana));
    expect(lista.body[0].foto.latitude).toBe(-33.4);
  });

  it('responde 404 ante un id mal formado', async () => {
    expect((await api.delete('/tasks/no-es-un-id').set(conToken(ana))).status).toBe(404);
  });
});

describe('tareas: ubicación, prioridad y campos de sincronización', () => {
  let ana;
  let beto;
  const UBI = { latitude: -33.4489, longitude: -70.6693, accuracy: 8 };
  const UUID = '3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b';
  const crear = (token, body) => api.post('/tasks').set(conToken(token)).send(body);
  beforeEach(async () => {
    ana = (await registrar('ana@correo.cl')).body.token;
    beto = (await registrar('beto@correo.cl', { nombre: 'Beto' })).body.token;
  });

  it('aplica valores por defecto a una tarea simple y expone las fechas', async () => {
    const res = await crear(ana, { title: 'Simple' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      ubicacion: null, completada: false, prioridad: 'media', clientId: null, origen: 'app' });
    expect(new Date(res.body.createdAt).getTime()).not.toBeNaN();
    expect(new Date(res.body.updatedAt).getTime()).not.toBeNaN();
  });

  it('acepta y devuelve ubicacion, prioridad, completada, clientId y origen', async () => {
    const res = await crear(ana, {
      title: 'Completa', ubicacion: UBI, prioridad: 'alta', completada: true, clientId: UUID, origen: 'jsonplaceholder' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      ubicacion: UBI, prioridad: 'alta', completada: true, clientId: UUID, origen: 'jsonplaceholder', foto: null });
    const lista = await api.get('/tasks').set(conToken(ana));
    expect(lista.body[0].ubicacion).toEqual(UBI);
  });

  it('la ubicación de la tarea es independiente de la foto', async () => {
    const foto = { url: FOTO, latitude: 1, longitude: 2, accuracy: 3 };
    const res = await crear(ana, { title: 'Ambas', foto, ubicacion: UBI });
    expect(res.body.foto).toEqual(foto);
    expect(res.body.ubicacion).toEqual(UBI);
  });

  it('rechaza ubicaciones, prioridades, completada, clientId y origen inválidos', async () => {
    const malos = [
      { ubicacion: { ...UBI, latitude: 91 } },
      { ubicacion: { ...UBI, latitude: -90.5 } },
      { ubicacion: { ...UBI, longitude: 180.1 } },
      { ubicacion: { ...UBI, longitude: -181 } },
      { ubicacion: { ...UBI, accuracy: -1 } },
      { ubicacion: { ...UBI, accuracy: 1e9 } },
      { ubicacion: { latitude: '1', longitude: 2, accuracy: 3 } },
      { ubicacion: { latitude: 1, longitude: 2 } },
      { ubicacion: 'aquí' },
      { prioridad: 'urgente' },
      { completada: 'si' },
      { clientId: 123 },
      { clientId: 'corto' },
      { clientId: 'x'.repeat(65) },
      { clientId: 'con espacios y símbolos <>' },
      { origen: 'otro' },
    ];
    for (const extra of malos) {
      const res = await crear(ana, { title: 'Mala', ...extra });
      expect([JSON.stringify(extra), res.status]).toEqual([JSON.stringify(extra), 400]);
    }
    expect((await api.get('/tasks').set(conToken(ana))).body).toHaveLength(0);
  });

  it('PUT edita prioridad y completada, pero no cambia ubicacion, clientId ni origen', async () => {
    const { body } = await crear(ana, { title: 'Original', ubicacion: UBI, clientId: UUID, prioridad: 'baja' });
    const res = await api.put(`/tasks/${body.id}`).set(conToken(ana)).send({
      title: 'Editada', completada: true, prioridad: 'alta',
      ubicacion: { latitude: 10, longitude: 10, accuracy: 1 }, clientId: 'otro-client-id-1', origen: 'jsonplaceholder' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      title: 'Editada', completada: true, prioridad: 'alta', ubicacion: UBI, clientId: UUID, origen: 'app' });
  });

  it('un PUT que no menciona prioridad ni completada no los reinicia', async () => {
    const { body } = await crear(ana, { title: 'T', prioridad: 'alta', completada: true });
    const res = await api.put(`/tasks/${body.id}`).set(conToken(ana)).send({ title: 'T2' });
    expect(res.body).toMatchObject({ prioridad: 'alta', completada: true });
  });

  it('PUT rechaza prioridad o completada inválidas', async () => {
    const { body } = await crear(ana, { title: 'T' });
    const put = (extra) => api.put(`/tasks/${body.id}`).set(conToken(ana)).send({ title: 'T', ...extra });
    expect((await put({ prioridad: 'nunca' })).status).toBe(400);
    expect((await put({ completada: 1 })).status).toBe(400);
  });

  it('el cliente no puede fijar userId, createdAt ni updatedAt', async () => {
    const otro = await User.findOne({ email: 'beto@correo.cl' });
    const falso = '2001-01-01T00:00:00.000Z';
    const antes = Date.now();
    const res = await crear(ana, { title: 'Mía', userId: otro.id, createdAt: falso, updatedAt: falso });
    expect(res.status).toBe(201);
    expect(new Date(res.body.createdAt).getTime()).toBeGreaterThanOrEqual(antes - 1000);
    expect(new Date(res.body.updatedAt).getTime()).toBeGreaterThanOrEqual(antes - 1000);
    expect((await api.get('/tasks').set(conToken(beto))).body).toHaveLength(0);

    const editada = await api.put(`/tasks/${res.body.id}`).set(conToken(ana))
      .send({ title: 'Otra', userId: otro.id, createdAt: falso, updatedAt: falso });
    expect(editada.body.createdAt).toBe(res.body.createdAt);
    expect(editada.body.updatedAt).not.toBe(falso);
    expect((await api.get('/tasks').set(conToken(beto))).body).toHaveLength(0);
  });

  it('clientId duplicado del mismo usuario responde 409 y no crea otra tarea', async () => {
    expect((await crear(ana, { title: 'Una', clientId: UUID })).status).toBe(201);
    const dup = await crear(ana, { title: 'Repetida', clientId: UUID });
    expect(dup.status).toBe(409);
    expect((await api.get('/tasks').set(conToken(ana))).body).toHaveLength(1);
  });

  it('el mismo clientId en otro usuario es válido, y varias tareas sin clientId conviven', async () => {
    expect((await crear(ana, { title: 'Una', clientId: UUID })).status).toBe(201);
    expect((await crear(beto, { title: 'De Beto', clientId: UUID })).status).toBe(201);
    expect((await crear(ana, { title: 'Sin id 1' })).status).toBe(201);
    expect((await crear(ana, { title: 'Sin id 2' })).status).toBe(201);
  });
});

describe('sincronización: ?since, borrado lógico y última escritura', () => {
  let ana;
  let beto;
  const crear = (token, body) => api.post('/tasks').set(conToken(token)).send(body);
  const lista = (token, query = '') => api.get(`/tasks${query}`).set(conToken(token));
  const pausa = (ms = 15) => new Promise((r) => setTimeout(r, ms));
  beforeEach(async () => {
    ana = (await registrar('ana@correo.cl')).body.token;
    beto = (await registrar('beto@correo.cl', { nombre: 'Beto' })).body.token;
  });

  it('GET /tasks?since devuelve solo lo cambiado después de esa fecha', async () => {
    const vieja = await crear(ana, { title: 'Vieja' });
    await pausa();
    const corte = new Date().toISOString();
    await pausa();
    const nueva = await crear(ana, { title: 'Nueva' });
    const res = await lista(ana, `?since=${encodeURIComponent(corte)}`);
    expect(res.status).toBe(200);
    expect(res.body.map((t) => t.id)).toEqual([nueva.body.id]);

    await pausa();
    await api.put(`/tasks/${vieja.body.id}`).set(conToken(ana)).send({ title: 'Vieja editada' });
    const tras = await lista(ana, `?since=${encodeURIComponent(corte)}`);
    expect(tras.body.map((t) => t.title).sort()).toEqual(['Nueva', 'Vieja editada']);
  });

  it('?since no muestra tareas de otros usuarios', async () => {
    await crear(beto, { title: 'De Beto' });
    expect((await lista(ana, '?since=2000-01-01T00:00:00.000Z')).body).toEqual([]);
  });

  it('valida el parámetro since', async () => {
    for (const malo of ['?since=ayer', '?since=', '?since=2020-13-45', '?since=a&since=b']) {
      expect([malo, (await lista(ana, malo)).status]).toEqual([malo, 400]);
    }
  });

  it('borrar es lógico: sale del listado normal y aparece como tumba en ?since', async () => {
    const t = await crear(ana, { title: 'Efímera', clientId: '3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b', foto: { url: FOTO } });
    const antes = new Date(Date.now() - 1000).toISOString();
    expect((await api.delete(`/tasks/${t.body.id}`).set(conToken(ana))).status).toBe(204);

    expect((await lista(ana)).body).toEqual([]);
    const delta = await lista(ana, `?since=${encodeURIComponent(antes)}`);
    expect(delta.body).toHaveLength(1);
    expect(delta.body[0]).toMatchObject({ id: t.body.id, clientId: '3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b' });
    expect(delta.body[0].deletedAt).toBeTruthy();
    expect(delta.body[0].foto).toBeUndefined(); // la tumba no arrastra la foto
    expect(await Task.countDocuments({ _id: t.body.id })).toBe(1); // sigue en la BD
  });

  it('una tarea borrada no se puede editar ni borrar de nuevo (404) y no cuenta en /users', async () => {
    const t = await crear(ana, { title: 'Borrada' });
    await api.delete(`/tasks/${t.body.id}`).set(conToken(ana));
    expect((await api.put(`/tasks/${t.body.id}`).set(conToken(ana)).send({ title: 'X' })).status).toBe(404);
    expect((await api.delete(`/tasks/${t.body.id}`).set(conToken(ana))).status).toBe(404);

    const admin = (await login('admin@demo.cl', 'Admin123!')).body.token;
    const usuarios = await api.get('/users').set(conToken(admin));
    expect(usuarios.body.find((u) => u.email === 'ana@correo.cl').tareas).toBe(0);
  });

  it('reintentar el create de una tarea borrada sigue dando 409 (no la resucita)', async () => {
    const cid = '11111111-2222-4333-8444-555555555555';
    const t = await crear(ana, { title: 'Una', clientId: cid });
    await api.delete(`/tasks/${t.body.id}`).set(conToken(ana));
    expect((await crear(ana, { title: 'Una', clientId: cid })).status).toBe(409);
    expect((await lista(ana)).body).toEqual([]);
  });

  it('un PUT sin foto no la borra; con foto: null sí', async () => {
    const t = await crear(ana, { title: 'Con foto', foto: { url: FOTO, latitude: 1, longitude: 2, accuracy: 3 } });
    const sin = await api.put(`/tasks/${t.body.id}`).set(conToken(ana)).send({ title: 'Editada' });
    expect(sin.body.foto).toMatchObject({ url: FOTO });
    const con = await api.put(`/tasks/${t.body.id}`).set(conToken(ana)).send({ title: 'Editada', foto: null });
    expect(con.body.foto).toBeNull();
  });

  it('última escritura gana: una edición más antigua (editadoEn) no pisa a una más reciente', async () => {
    const t = await crear(ana, { title: 'Original' });
    const put = (body) => api.put(`/tasks/${t.body.id}`).set(conToken(ana)).send({ title: 'x', ...body });
    const t1 = new Date(Date.now() - 60_000).toISOString();
    const t2 = new Date(Date.now() - 30_000).toISOString();

    expect((await put({ title: 'Segunda', editadoEn: t2 })).body.title).toBe('Segunda');
    const tardia = await put({ title: 'Primera (llegó tarde)', editadoEn: t1 });
    expect(tardia.status).toBe(200);
    expect(tardia.body.title).toBe('Segunda'); // se ignora y se devuelve la vigente
    expect((await lista(ana)).body[0].title).toBe('Segunda');

    // Las ediciones en orden (como las de una misma cola) sí se aplican, aunque updatedAt avance.
    expect((await put({ title: 'Tercera', editadoEn: new Date().toISOString() })).body.title).toBe('Tercera');
    // Sin editadoEn (cliente antiguo) siempre se aplica.
    expect((await put({ title: 'Sin fecha' })).body.title).toBe('Sin fecha');
  });

  it('editadoEn futuro se acota a la hora del servidor y uno inválido da 400', async () => {
    const t = await crear(ana, { title: 'T' });
    const put = (body) => api.put(`/tasks/${t.body.id}`).set(conToken(ana)).send({ title: 'x', ...body });
    expect((await put({ editadoEn: 'no-es-fecha' })).status).toBe(400);
    expect((await put({ editadoEn: 12345 })).status).toBe(400);
    await put({ title: 'Futura', editadoEn: '2999-01-01T00:00:00.000Z' });
    const doc = await Task.findById(t.body.id);
    expect(doc.editadoEn.getTime()).toBeLessThanOrEqual(Date.now());
    // Una edición legítima posterior todavía puede aplicarse.
    expect((await put({ title: 'Después', editadoEn: new Date().toISOString() })).body.title).toBe('Después');
  });
});

describe('usuarios (solo admin)', () => {
  it('un usuario normal recibe 403 y un admin lista con conteo de tareas', async () => {
    const ana = (await registrar()).body.token;
    await api.post('/tasks').set(conToken(ana)).send({ title: 'T1' });
    await api.post('/tasks').set(conToken(ana)).send({ title: 'T2' });

    expect((await api.get('/users').set(conToken(ana))).status).toBe(403);
    expect((await api.get('/users')).status).toBe(401);

    const admin = (await login('admin@demo.cl', 'Admin123!')).body.token;
    const res = await api.get('/users').set(conToken(admin));
    expect(res.status).toBe(200);
    expect(res.body.map((u) => u.email)).toEqual(['admin@demo.cl', 'ana@correo.cl']);
    expect(res.body.find((u) => u.email === 'ana@correo.cl').tareas).toBe(2);
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
  });

  it('el admin elimina cuentas (y sus tareas) pero no la propia', async () => {
    const { body } = await registrar();
    await api.post('/tasks').set(conToken(body.token)).send({ title: 'T1' });
    const adminRes = await login('admin@demo.cl', 'Admin123!');
    const admin = adminRes.body.token;

    expect((await api.delete(`/users/${body.user.id}`).set(conToken(body.token))).status).toBe(403);
    expect((await api.delete(`/users/${adminRes.body.user.id}`).set(conToken(admin))).status).toBe(400);
    expect((await api.delete(`/users/${body.user.id}`).set(conToken(admin))).status).toBe(204);
    expect(await Task.countDocuments()).toBe(0);
    expect(await User.countDocuments({ email: 'ana@correo.cl' })).toBe(0);
  });
});

describe('autorización contra la BD', () => {
  it('un token de un usuario borrado deja de funcionar (401)', async () => {
    const { body } = await registrar();
    expect((await api.get('/tasks').set(conToken(body.token))).status).toBe(200);
    await User.deleteOne({ _id: body.user.id });
    expect((await api.get('/tasks').set(conToken(body.token))).status).toBe(401);
    expect((await api.post('/tasks').set(conToken(body.token)).send({ title: 'x' })).status).toBe(401);
  });

  it('un admin degradado a usuario pierde el acceso a rutas admin aunque su token diga admin', async () => {
    const adminRes = await login('admin@demo.cl', 'Admin123!');
    const admin = adminRes.body.token;
    expect((await api.get('/users').set(conToken(admin))).status).toBe(200);
    await User.updateOne({ _id: adminRes.body.user.id }, { rol: 'user' });
    expect((await api.get('/users').set(conToken(admin))).status).toBe(403);
  });

  it('un usuario ascendido a admin gana acceso sin volver a iniciar sesión', async () => {
    const { body } = await registrar();
    expect((await api.get('/users').set(conToken(body.token))).status).toBe(403);
    await User.updateOne({ _id: body.user.id }, { rol: 'admin' });
    expect((await api.get('/users').set(conToken(body.token))).status).toBe(200);
  });

  it('un admin borrado recibe 401 en rutas admin', async () => {
    const adminRes = await login('admin@demo.cl', 'Admin123!');
    await User.deleteOne({ _id: adminRes.body.user.id });
    expect((await api.get('/users').set(conToken(adminRes.body.token))).status).toBe(401);
  });
});

describe('secretos de ejemplo y seed', () => {
  const guardado = { ...process.env };
  afterEach(() => { process.env = { ...guardado }; });

  it('rechaza JWT_SECRET vacío o con el valor de ejemplo', async () => {
    for (const valor of ['', 'CAMBIAR_ESTO']) {
      process.env.JWT_SECRET = valor;
      expect(() => firmarToken({ id: 'x', rol: 'user' })).toThrow(/JWT_SECRET/);
    }
  });

  it('seedAdmin rechaza ADMIN_DEMO_PASSWORD vacía o de ejemplo', async () => {
    await User.deleteMany({});
    for (const valor of ['', 'CAMBIAR_ESTO']) {
      process.env.ADMIN_DEMO_PASSWORD = valor;
      await expect(seedAdmin()).rejects.toThrow(/CAMBIAR_ESTO/);
    }
  });

  it('seedAdmin no crea el admin con NODE_ENV=production', async () => {
    await User.deleteMany({});
    process.env.NODE_ENV = 'production';
    expect(await seedAdmin()).toBe(false);
    expect(await User.countDocuments()).toBe(0);
  });
});

describe('validación de ubicación', () => {
  const con = (foto) => validarTarea({ title: 't', foto: { url: FOTO, ...foto } });
  it('acepta valores dentro de rango y rechaza los imposibles', () => {
    expect(con({ latitude: -33.4, longitude: -70.6, accuracy: 12 }).error).toBeUndefined();
    expect(con({ latitude: 90, longitude: 180, accuracy: 0 }).error).toBeUndefined();
    expect(con({}).error).toBeUndefined();
    expect(con({ latitude: 91 }).error).toBeTruthy();
    expect(con({ latitude: -90.1 }).error).toBeTruthy();
    expect(con({ longitude: 181 }).error).toBeTruthy();
    expect(con({ longitude: -180.5 }).error).toBeTruthy();
    expect(con({ accuracy: -1 }).error).toBeTruthy();
    expect(con({ accuracy: 1e9 }).error).toBeTruthy();
    expect(con({ latitude: '10' }).error).toBeTruthy();
  });
});

describe('trust proxy', () => {
  it('parseTrustProxy: desactivado por defecto, acepta número y booleanos', () => {
    expect(parseTrustProxy(undefined)).toBe(false);
    expect(parseTrustProxy('')).toBe(false);
    expect(parseTrustProxy('false')).toBe(false);
    expect(parseTrustProxy('true')).toBe(true);
    expect(parseTrustProxy('1')).toBe(1);
  });

  it('createApp aplica la opción', () => {
    expect(createApp().get('trust proxy')).toBe(false);
    expect(createApp({ trustProxy: '2' }).get('trust proxy')).toBe(2);
    expect(createApp({ trustProxy: 'true' }).get('trust proxy')).toBe(true);
  });
});

describe('registro concurrente', () => {
  afterEach(() => jest.restoreAllMocks());

  it('un error E11000 al guardar (carrera por correo duplicado) devuelve 409', async () => {
    jest.spyOn(User, 'create').mockRejectedValueOnce(Object.assign(new Error('E11000 duplicate key'), { code: 11000 }));
    const res = await registrar('carrera@correo.cl');
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Correo ya registrado');
  });

  it('otros errores al guardar siguen siendo 500', async () => {
    jest.spyOn(User, 'create').mockRejectedValueOnce(new Error('boom'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    expect((await registrar('otro@correo.cl')).status).toBe(500);
  });
});

describe('abuso', () => {
  it('limita los intentos de login', async () => {
    const limitado = request(createApp({ loginMaxIntentos: 3 }));
    const intento = () => limitado.post('/auth/login').send({ email: 'a@correo.cl', password: 'x' });
    for (let i = 0; i < 3; i++) expect((await intento()).status).toBe(401);
    expect((await intento()).status).toBe(429);
  });

  it('un login exitoso repetido no consume cupo (solo cuentan los fallidos)', async () => {
    const limitado = request(createApp({ loginMaxIntentos: 2 }));
    await registrar();
    for (let i = 0; i < 5; i++) {
      expect((await limitado.post('/auth/login').send({ email: 'ana@correo.cl', password: 'Clave1234' })).status).toBe(200);
    }
    const mal = () => limitado.post('/auth/login').send({ email: 'ana@correo.cl', password: 'Mala12345' });
    expect((await mal()).status).toBe(401);
    expect((await mal()).status).toBe(401);
    expect((await mal()).status).toBe(429);
  });

  it('registro y login tienen limitadores separados', async () => {
    const limitado = request(createApp({ loginMaxIntentos: 1, registroMaxIntentos: 2 }));
    const reg = (email) => limitado.post('/auth/register').send({ nombre: 'Ana', email, password: 'Clave1234' });
    expect((await reg('r1@correo.cl')).status).toBe(201);
    expect((await reg('r2@correo.cl')).status).toBe(201);
    expect((await reg('r3@correo.cl')).status).toBe(429);
    // El login sigue disponible: no comparte contador con el registro.
    expect((await limitado.post('/auth/login').send({ email: 'r1@correo.cl', password: 'Clave1234' })).status).toBe(200);
  });
});
