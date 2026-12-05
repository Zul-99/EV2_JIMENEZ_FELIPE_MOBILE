import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import { createApp } from '../src/app.js';
import { Task, User } from '../src/models.js';
import { seedAdmin } from '../src/seed.js';

const SECRETO = 'secreto-de-pruebas-bastante-largo';
process.env.JWT_SECRET = SECRETO;
process.env.ADMIN_DEMO_PASSWORD = 'Admin123!';
process.env.ENRIQUECER = 'false';

let mongod;
let api;
const ORIGEN_OK = 'http://localhost';

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Task.init();
  api = request(createApp({ corsOrigins: [ORIGEN_OK], loginMaxIntentos: 1000, registroMaxIntentos: 1000 }));
}, 120_000);

afterAll(async () => {
  await mongoose.disconnect();
  await mongod?.stop();
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), Task.deleteMany({})]);
  await seedAdmin();
});

const bearer = (t) => ({ Authorization: `Bearer ${t}` });
const registrar = (email, extra = {}) =>
  api.post('/auth/register').send({ nombre: 'Persona', email, password: 'Clave1234', ...extra });
const b64url = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

describe('seguridad: JWT', () => {
  it('rechaza un token con alg:none', async () => {
    const { body } = await registrar('a@correo.cl');
    const sub = body.user.id;
    const sinFirma = `${b64url({ alg: 'none', typ: 'JWT' })}.${b64url({ sub, rol: 'user' })}.`;
    expect((await api.get('/auth/me').set(bearer(sinFirma))).status).toBe(401);
  });

  it('rechaza un token con la firma alterada o firmado con otro secreto', async () => {
    const { body } = await registrar('a@correo.cl');
    const [h, p, f] = body.token.split('.');
    const alterado = `${h}.${p}.${f.slice(0, -2)}${f.endsWith('AA') ? 'BB' : 'AA'}`;
    expect((await api.get('/auth/me').set(bearer(alterado))).status).toBe(401);
    const ajeno = jwt.sign({ sub: body.user.id, rol: 'user' }, 'otro-secreto-totalmente-distinto', { algorithm: 'HS256' });
    expect((await api.get('/auth/me').set(bearer(ajeno))).status).toBe(401);
  });

  it('rechaza un token expirado', async () => {
    const { body } = await registrar('a@correo.cl');
    const vencido = jwt.sign({ sub: body.user.id, rol: 'user' }, SECRETO, { algorithm: 'HS256', expiresIn: -10 });
    expect((await api.get('/auth/me').set(bearer(vencido))).status).toBe(401);
  });

  it('rechaza el token de un usuario que ya fue borrado', async () => {
    const { body } = await registrar('a@correo.cl');
    await User.findByIdAndDelete(body.user.id);
    expect((await api.get('/tasks').set(bearer(body.token))).status).toBe(401);
  });

  it('toma el rol de la BD y no del token (un token que dice admin no da acceso)', async () => {
    const { body } = await registrar('a@correo.cl');
    const falso = jwt.sign({ sub: body.user.id, rol: 'admin' }, SECRETO, { algorithm: 'HS256', expiresIn: '1h' });
    expect((await api.get('/users').set(bearer(falso))).status).toBe(403);
  });

  it('exige token en /tasks/import y en /tasks?since', async () => {
    expect((await api.post('/tasks/import').send({ userId: 1 })).status).toBe(401);
    expect((await api.get('/tasks?since=2020-01-01T00:00:00.000Z')).status).toBe(401);
  });
});

describe('seguridad: IDOR y escalada de privilegios', () => {
  let ana;
  let luis;
  let tareaDeAna;
  beforeEach(async () => {
    ana = (await registrar('ana@correo.cl')).body;
    luis = (await registrar('luis@correo.cl')).body;
    tareaDeAna = (await api.post('/tasks').set(bearer(ana.token)).send({ title: 'Privada', description: '' })).body;
  });

  it('no deja leer, editar ni borrar la tarea de otro usuario (404) y no la lista', async () => {
    expect((await api.get('/tasks').set(bearer(luis.token))).body).toEqual([]);
    const put = await api.put(`/tasks/${tareaDeAna.id}`).set(bearer(luis.token)).send({ title: 'Hackeada' });
    expect(put.status).toBe(404);
    expect((await api.delete(`/tasks/${tareaDeAna.id}`).set(bearer(luis.token))).status).toBe(404);
    const intacta = await Task.findById(tareaDeAna.id);
    expect(intacta.title).toBe('Privada');
    expect(intacta.deletedAt).toBeNull();
  });

  it('ignora rol:"admin" en el registro', async () => {
    const res = await registrar('mal@correo.cl', { rol: 'admin' });
    expect(res.body.user.rol).toBe('user');
    expect((await User.findOne({ email: 'mal@correo.cl' })).rol).toBe('user');
  });

  it('ignora rol y userId en un PUT: no hay escalada ni traspaso de tarea', async () => {
    const res = await api.put(`/tasks/${tareaDeAna.id}`).set(bearer(ana.token))
      .send({ title: 'Editada', rol: 'admin', userId: luis.user.id });
    expect(res.status).toBe(200);
    expect((await Task.findById(tareaDeAna.id)).userId.toString()).toBe(ana.user.id);
    expect((await User.findById(ana.user.id)).rol).toBe('user');
  });

  it('un usuario normal recibe 403 en /users (listar y borrar)', async () => {
    expect((await api.get('/users').set(bearer(ana.token))).status).toBe(403);
    expect((await api.delete(`/users/${luis.user.id}`).set(bearer(ana.token))).status).toBe(403);
    expect(await User.exists({ _id: luis.user.id })).toBeTruthy();
  });
});

describe('seguridad: inyección NoSQL', () => {
  it('login rechaza objetos en email o password con 400 (no entra con {"$gt": ""})', async () => {
    await registrar('ana@correo.cl');
    const a = await api.post('/auth/login').send({ email: { $gt: '' }, password: { $gt: '' } });
    const b = await api.post('/auth/login').send({ email: 'ana@correo.cl', password: { $ne: null } });
    const c = await api.post('/auth/login').send({ email: { $ne: null }, password: 'Clave1234' });
    expect([a.status, b.status, c.status]).toEqual([400, 400, 400]);
    expect(a.body.token).toBeUndefined();
  });

  it('registro rechaza objetos donde se esperan strings con 400', async () => {
    const res = await api.post('/auth/register').send({ nombre: { $gt: '' }, email: { $ne: 'x' }, password: { $gt: '' } });
    expect(res.status).toBe(400);
    const res2 = await api.post('/auth/register').send({ nombre: 'Ana', email: 'a@correo.cl', password: { $gt: '' } });
    expect(res2.status).toBe(400);
    expect(await User.countDocuments({ email: 'a@correo.cl' })).toBe(0);
  });

  it('operadores en ?since y en :id no filtran datos ajenos ni producen errores 500', async () => {
    const ana = (await registrar('ana@correo.cl')).body;
    const luis = (await registrar('luis@correo.cl')).body;
    const t = (await api.post('/tasks').set(bearer(ana.token)).send({ title: 'De Ana', description: '' })).body;

    const since = await api.get('/tasks?since[$gt]=2000-01-01').set(bearer(luis.token));
    expect(since.status).toBeLessThan(500);
    expect(since.body).toEqual([]);
    expect((await api.get('/tasks?since=1&userId[$ne]=x').set(bearer(luis.token))).body).toEqual([]);
    expect((await api.get('/tasks?userId[$ne]=x').set(bearer(luis.token))).body).toEqual([]);

    const put = await api.put('/tasks/%7B%22%24ne%22%3Anull%7D').set(bearer(luis.token)).send({ title: 'x' });
    expect(put.status).toBe(404);
    // Un clientId/título con forma de operador se trata como dato (o se rechaza), nunca como consulta.
    const raro = await api.post('/tasks').set(bearer(luis.token)).send({ title: 'x', clientId: { $ne: null } });
    expect(raro.status).toBe(400);
    expect((await Task.findById(t.id)).deletedAt).toBeNull();
  });
});

describe('seguridad: límites y cabeceras', () => {
  it('limita los intentos fallidos de login con 429', async () => {
    const limitada = request(createApp({ loginMaxIntentos: 3 }));
    const intento = () => limitada.post('/auth/login').send({ email: 'nadie@correo.cl', password: 'Mala12345' });
    const estados = [];
    for (let i = 0; i < 5; i++) estados.push((await intento()).status);
    expect(estados.slice(0, 3)).toEqual([401, 401, 401]);
    expect(estados.slice(3)).toEqual([429, 429]);
  });

  it('rechaza un cuerpo de más de 3 MB con 413', async () => {
    const res = await api.post('/auth/login').send({ email: 'a@correo.cl', password: 'x'.repeat(3.5 * 1024 * 1024) });
    expect(res.status).toBe(413);
  });

  it('envía las cabeceras de helmet y no revela X-Powered-By', async () => {
    const res = await api.get('/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['strict-transport-security']).toBeDefined();
    expect(res.headers['x-frame-options']).toBeDefined();
    expect(res.headers['content-security-policy']).toContain("default-src 'none'");
    expect(res.headers['referrer-policy']).toBeDefined();
  });

  it('CORS: solo responde con Access-Control-Allow-Origin a los orígenes permitidos', async () => {
    const malo = await api.get('/health').set('Origin', 'https://sitio-malo.example');
    expect(malo.headers['access-control-allow-origin']).toBeUndefined();
    const bueno = await api.get('/health').set('Origin', ORIGEN_OK);
    expect(bueno.headers['access-control-allow-origin']).toBe(ORIGEN_OK);
    const preflight = await api.options('/tasks').set('Origin', 'https://sitio-malo.example')
      .set('Access-Control-Request-Method', 'POST');
    expect(preflight.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('rutas inexistentes responden JSON 404 (sin la página HTML de Express)', async () => {
    const get = await api.get('/no-existe');
    expect(get.status).toBe(404);
    expect(get.headers['content-type']).toContain('application/json');
    expect(get.body).toEqual({ error: 'Ruta no encontrada' });
    const trace = await api.trace('/tasks');
    expect(trace.status).toBe(404);
    expect(trace.headers['content-type']).toContain('application/json');
  });
});
