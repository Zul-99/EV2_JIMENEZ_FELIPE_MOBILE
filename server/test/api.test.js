import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { Task, User } from '../src/models.js';
import { seedAdmin } from '../src/seed.js';

process.env.JWT_SECRET = 'secreto-de-pruebas-bastante-largo';
process.env.ADMIN_DEMO_PASSWORD = 'Admin123!';

let mongod;
let api;
const FOTO = 'data:image/png;base64,iVBORw0KGgo=';

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  api = request(createApp({ loginMaxIntentos: 1000 }));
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

describe('abuso', () => {
  it('limita los intentos de login', async () => {
    const limitado = request(createApp({ loginMaxIntentos: 3 }));
    const intento = () => limitado.post('/auth/login').send({ email: 'a@correo.cl', password: 'x' });
    for (let i = 0; i < 3; i++) expect((await intento()).status).toBe(401);
    expect((await intento()).status).toBe(429);
  });
});
