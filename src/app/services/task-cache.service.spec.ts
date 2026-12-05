import { TestBed } from '@angular/core/testing';
import { Preferences } from '@capacitor/preferences';
import { TaskCacheService } from './task-cache.service';

describe('TaskCacheService', () => {
  let cache: TaskCacheService;
  beforeEach(() => {
    cache = TestBed.inject(TaskCacheService);
  });

  it('returns null when nothing is stored or the stored data is corrupt', async () => {
    expect(await cache.get('u1')).toBeNull();
    await Preferences.set({ key: 'eva3.tareas.u1', value: '{no es json' });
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
    await Preferences.set({ key: 'token', value: 'abc' });
    await cache.set('u1', { tareas: [], cola: [] });
    await cache.set('u2', { tareas: [], cola: [] });
    await cache.clear();
    expect(await cache.get('u1')).toBeNull();
    expect(await cache.get('u2')).toBeNull();
    expect((await Preferences.get({ key: 'token' })).value).toBe('abc');
  });
});
