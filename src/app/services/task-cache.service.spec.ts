import { TestBed } from '@angular/core/testing';
import { Preferences } from '@capacitor/preferences';
import { SecureStoreFalso } from '../testing/secure-store-fake';
import { SECURE_STORE } from './secure-store';
import { TaskCacheService } from './task-cache.service';

describe('TaskCacheService', () => {
  let cache: TaskCacheService;
  let seguro: SecureStoreFalso;
  beforeEach(() => {
    seguro = TestBed.inject(SECURE_STORE) as SecureStoreFalso;
    cache = TestBed.inject(TaskCacheService);
  });

  it('returns null when nothing is stored or the stored data is corrupt', async () => {
    expect(await cache.get('u1')).toBeNull();
    await seguro.set('eva3.tareas.u1', '{no es json');
    expect(await cache.get('u1')).toBeNull();
  });

  it('stores one entry per user and never the photos (neither in tasks nor in queued operations)', async () => {
    const foto = { url: 'data:image/png;base64,AAA=' };
    await cache.set('u1', {
      tareas: [{ id: '1', title: 'A', description: '', foto }],
      cola: [{ opId: 'o1', tipo: 'crear', clientId: 'c-12345678', datos: { title: 'B', description: '', foto } }],
    });
    await cache.set('u2', { tareas: [], cola: [] });
    const guardado = (await cache.get('u1'))!;
    expect(guardado.tareas[0]).toMatchObject({ id: '1', tieneFoto: true });
    expect(JSON.stringify(guardado)).not.toContain('data:image');
    expect((await cache.get('u2'))!.tareas).toEqual([]);
  });

  it('clear removes every user entry but leaves other keys (e.g. the session token)', async () => {
    await seguro.set('token', 'abc');
    await cache.set('u1', { tareas: [], cola: [] });
    await cache.set('u2', { tareas: [], cola: [] });
    await cache.clear();
    expect(await cache.get('u1')).toBeNull();
    expect(await cache.get('u2')).toBeNull();
    expect(await seguro.get('token')).toBe('abc');
  });

  it('stores the cache in secure storage and never in Preferences or localStorage', async () => {
    await cache.set('u1', { tareas: [{ id: '1', title: 'Secreta', description: '' }], cola: [] });
    expect(seguro.datos.get('eva3.tareas.u1')).toContain('Secreta');
    expect((await Preferences.keys()).keys).toEqual([]);
    expect(JSON.stringify({ ...localStorage })).not.toContain('Secreta');
  });
});
