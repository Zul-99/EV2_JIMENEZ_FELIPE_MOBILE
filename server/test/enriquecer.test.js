import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createApp } from '../src/app.js';
import {
  DESCRIPCION_WMO, USER_AGENT, consultarClima, crearEnriquecedor, crearLimitador, descripcionClima, direccionCorta,
} from '../src/enriquecer.js';
import { Task, User } from '../src/models.js';

process.env.JWT_SECRET = 'secreto-de-pruebas-bastante-largo';

const UBI = { latitude: -33.4489, longitude: -70.6693, accuracy: 10 };
const CLIMA_OK = { current: { temperature_2m: 18.4, weather_code: 3 } };
const DIR_OK = {
  display_name: 'Avenida Providencia 1234, Providencia, Región Metropolitana, Chile',
  address: { road: 'Avenida Providencia', house_number: '1234', suburb: 'Providencia', city: 'Santiago' },
};
const respuesta = (cuerpo, ok = true, status = 200) => ({ ok, status, json: async () => cuerpo });

/** fetch simulado: enruta por host y registra las llamadas. Nunca toca la red. */
function fetchFalso({ clima = () => respuesta(CLIMA_OK), direccion = () => respuesta(DIR_OK) } = {}) {
  return jest.fn(async (url, opciones) => (String(url).includes('open-meteo') ? clima(url, opciones) : direccion(url, opciones)));
}
/** Se queda colgado hasta que el AbortController lo cancela (simula un timeout). */
const colgado = (_url, { signal }) => new Promise((_ok, fallo) => {
  signal.addEventListener('abort', () => fallo(Object.assign(new Error('abortado'), { name: 'AbortError' })));
});

beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => undefined));

describe('tabla WMO', () => {
  it('describe los grupos principales en español', () => {
    expect(descripcionClima(0)).toBe('Despejado');
    expect(descripcionClima(3)).toBe('Nublado');
    expect(descripcionClima(45)).toBe('Niebla');
    expect(descripcionClima(51)).toMatch(/Llovizna/);
    expect(descripcionClima(63)).toBe('Lluvia');
    expect(descripcionClima(73)).toBe('Nieve');
    expect(descripcionClima(95)).toBe('Tormenta');
    expect(descripcionClima(1234)).toBe('Clima desconocido');
    expect(Object.values(DESCRIPCION_WMO).every((d) => d.length > 0)).toBe(true);
  });
});

describe('direccionCorta', () => {
  it('arma calle + número, comuna y ciudad', () => {
    expect(direccionCorta(DIR_OK)).toBe('Avenida Providencia 1234, Providencia, Santiago');
  });
  it('usa display_name si no hay address', () => {
    expect(direccionCorta({ display_name: 'Plaza X, Comuna Y, Chile' })).toBe('Plaza X, Comuna Y');
  });
});

describe('crearEnriquecedor', () => {
  const sinEspera = { esperar: async () => undefined, limitador: crearLimitador(0) };

  it('obtiene clima y dirección en paralelo y envía el User-Agent a Nominatim', async () => {
    const fetchFn = fetchFalso();
    const extra = await crearEnriquecedor({ fetchFn, ...sinEspera })(UBI);
    expect(extra.clima).toMatchObject({ temperatura: 18.4, codigo: 3, descripcion: 'Nublado' });
    expect(extra.clima.obtenidoEn).toBeInstanceOf(Date);
    expect(extra.direccion).toEqual({ corta: 'Avenida Providencia 1234, Providencia, Santiago', completa: DIR_OK.display_name });
    const [urlClima] = fetchFn.mock.calls.find(([u]) => u.includes('open-meteo'));
    expect(urlClima).toContain('latitude=-33.4489');
    expect(urlClima).toContain('current=temperature_2m,weather_code');
    const [urlDir, opDir] = fetchFn.mock.calls.find(([u]) => u.includes('nominatim'));
    expect(urlDir).toContain('accept-language=es');
    expect(urlDir).toContain('zoom=18');
    expect(opDir.headers['User-Agent']).toBe(USER_AGENT);
    expect(USER_AGENT).not.toMatch(/@/);
  });

  it('si Open-Meteo falla guarda igual la dirección', async () => {
    const fetchFn = fetchFalso({ clima: () => respuesta({}, false, 503) });
    const extra = await crearEnriquecedor({ fetchFn, ...sinEspera })(UBI);
    expect(extra.clima).toBeUndefined();
    expect(extra.direccion.corta).toBeTruthy();
  });

  it('si Nominatim hace timeout guarda igual el clima', async () => {
    const fetchFn = fetchFalso({ direccion: colgado });
    const extra = await crearEnriquecedor({ fetchFn, timeoutMs: 20, ...sinEspera })(UBI);
    expect(extra.direccion).toBeUndefined();
    expect(extra.clima.codigo).toBe(3);
  });

  it('descarta respuestas malformadas', async () => {
    const fetchFn = fetchFalso({
      clima: () => respuesta({ current: { temperature_2m: 'frío', weather_code: 3 } }),
      direccion: () => respuesta({ display_name: 5 }),
    });
    expect(await crearEnriquecedor({ fetchFn, ...sinEspera })(UBI)).toBeUndefined();
    const roto = fetchFalso({ clima: () => ({ ok: true, json: async () => { throw new Error('no es JSON'); } }) });
    expect((await crearEnriquecedor({ fetchFn: roto, ...sinEspera })(UBI)).clima).toBeUndefined();
  });

  it('no consulta nada sin ubicación o con ENRIQUECER desactivado', async () => {
    const fetchFn = fetchFalso();
    expect(await crearEnriquecedor({ fetchFn })(null)).toBeUndefined();
    expect(await crearEnriquecedor({ fetchFn, habilitado: false })(UBI)).toBeUndefined();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('un fetch que lanza no rompe nada', async () => {
    const fetchFn = jest.fn(async () => { throw new TypeError('red caída'); });
    expect(await crearEnriquecedor({ fetchFn, ...sinEspera })(UBI)).toBeUndefined();
  });

  it('espera el turno del limitador antes de llamar a Nominatim y omite la dirección si la cola es larga', async () => {
    let t = 0;
    const limitador = crearLimitador(1000, () => t);
    expect(limitador.reservar()).toBe(0);
    expect(limitador.reservar()).toBe(1000);
    expect(limitador.reservar(500)).toBeNull();
    const esperas = [];
    const fetchFn = fetchFalso();
    const enr = crearEnriquecedor({ fetchFn, limitador, esperar: async (ms) => { esperas.push(ms); } });
    const extra = await enr(UBI); // el turno ya está a 2000 ms: ok (no supera el máximo)
    expect(esperas).toEqual([2000]);
    expect(extra.direccion).toBeDefined();
    const extra2 = await enr(UBI); // ahora la espera sería 3000 ms: se omite
    expect(extra2.direccion).toBeUndefined();
    expect(extra2.clima).toBeDefined();
  });
});

describe('consultarClima', () => {
  it('rechaza si el servicio responde con error HTTP', async () => {
    await expect(consultarClima(UBI, { fetchFn: async () => respuesta({}, false, 500) })).rejects.toThrow('HTTP 500');
  });
});

describe('POST /tasks con enriquecimiento', () => {
  let mongod;
  let token;
  const montar = (opciones) => request(createApp({ loginMaxIntentos: 1000, registroMaxIntentos: 1000, ...opciones }));

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    await Task.init();
  }, 120_000);
  afterAll(async () => {
    await mongoose.disconnect();
    await mongod?.stop();
  });
  beforeEach(async () => {
    await Promise.all([User.deleteMany({}), Task.deleteMany({})]);
    const reg = await montar().post('/auth/register').send({ nombre: 'Ana', email: 'ana@correo.cl', password: 'Clave1234' });
    token = reg.body.token;
  });
  const crear = (api, cuerpo) => api.post('/tasks').set({ Authorization: `Bearer ${token}` }).send(cuerpo);
  const enriquecedor = (fetchFn, extra = {}) => crearEnriquecedor({ fetchFn, ...extra, limitador: crearLimitador(0) });

  it('guarda y devuelve clima y dirección', async () => {
    const fetchFn = fetchFalso();
    const api = montar({ enriquecer: enriquecedor(fetchFn) });
    const res = await crear(api, { title: 'Con datos', ubicacion: UBI });
    expect(res.status).toBe(201);
    expect(res.body.extra.clima).toMatchObject({ temperatura: 18.4, codigo: 3, descripcion: 'Nublado' });
    expect(res.body.extra.direccion.corta).toContain('Providencia');
    const lista = await api.get('/tasks').set({ Authorization: `Bearer ${token}` });
    expect(lista.body[0].extra.clima.descripcion).toBe('Nublado');
  });

  it('guarda la tarea aunque los servicios fallen', async () => {
    const fetchFn = fetchFalso({ clima: () => respuesta({}, false, 500), direccion: colgado });
    const api = montar({ enriquecer: enriquecedor(fetchFn, { timeoutMs: 20 }) });
    const res = await crear(api, { title: 'Sin datos', ubicacion: UBI });
    expect(res.status).toBe(201);
    expect(res.body.extra).toBeNull();
  });

  it('una tarea sin ubicación no llama a fetch', async () => {
    const fetchFn = fetchFalso();
    const res = await crear(montar({ enriquecer: enriquecedor(fetchFn) }), { title: 'Sin ubicación' });
    expect(res.status).toBe(201);
    expect(res.body.extra).toBeNull();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('el cliente no puede inyectar extra', async () => {
    const falso = { clima: { temperatura: 99, codigo: 0, descripcion: 'Hackeado' }, direccion: { corta: 'X', completa: 'X' } };
    const sinUbicacion = await crear(montar({ enriquecer: enriquecedor(fetchFalso()) }), { title: 'A', extra: falso });
    expect(sinUbicacion.status).toBe(201);
    expect(sinUbicacion.body.extra).toBeNull();
    const fetchFn = fetchFalso({ clima: () => respuesta({}, false, 500), direccion: () => respuesta({}, false, 500) });
    const conUbicacion = await crear(montar({ enriquecer: enriquecedor(fetchFn) }), { title: 'B', ubicacion: UBI, extra: falso });
    expect(conUbicacion.body.extra).toBeNull();
  });

  it('el PUT no modifica extra', async () => {
    const api = montar({ enriquecer: enriquecedor(fetchFalso()) });
    const { body } = await crear(api, { title: 'Original', ubicacion: UBI });
    const res = await api.put(`/tasks/${body.id}`).set({ Authorization: `Bearer ${token}` })
      .send({ title: 'Editada', extra: { clima: { temperatura: 1, codigo: 0, descripcion: 'x' } } });
    expect(res.status).toBe(200);
    expect(res.body.extra.clima.descripcion).toBe('Nublado');
  });

  it('ENRIQUECER=false desactiva las consultas', async () => {
    const previo = process.env.ENRIQUECER;
    process.env.ENRIQUECER = 'false';
    try {
      const fetchGlobal = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => { throw new Error('sin red'); });
      const res = await crear(montar(), { title: 'Offline', ubicacion: UBI });
      expect(res.status).toBe(201);
      expect(res.body.extra).toBeNull();
      expect(fetchGlobal).not.toHaveBeenCalled();
      fetchGlobal.mockRestore();
    } finally {
      if (previo === undefined) delete process.env.ENRIQUECER; else process.env.ENRIQUECER = previo;
    }
  });
});
