import { waitFor } from '../testing/wait-for';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { AuthService } from '../auth/auth.service';
import { Task } from '../models/task';
import { TaskService, nuevoClientId } from './task.service';

const URL = `${environment.apiUrl}/tasks`;
const tarea = (id: string, title = 'Tarea'): Task => ({ id, title, description: 'Desc', foto: null });

describe('TaskService', () => {
  let service: TaskService;
  let http: HttpTestingController;
  let auth: AuthService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    service = TestBed.inject(TaskService);
  });

  afterEach(() => http.verify());

  it('should be created and start empty', () => {
    expect(service).toBeTruthy();
    expect(service.getAll()).toEqual([]);
  });

  it('loads the tasks from the API when a session starts and clears them on logout', async () => {
    auth.token.set('token-1');
    TestBed.tick();
    http.expectOne(URL).flush([tarea('1')]);
    await Promise.resolve();
    expect(service.getAll().map(t => t.id)).toEqual(['1']);

    auth.token.set(null);
    TestBed.tick();
    expect(service.getAll()).toEqual([]);
  });

  it('clears the error signal when the session closes', async () => {
    auth.token.set('token-1');
    TestBed.tick();
    http.expectOne(URL).flush({}, { status: 500, statusText: 'Server Error' });
    await waitFor(() => expect(service.error()).not.toBe(''));

    auth.token.set(null);
    TestBed.tick();
    expect(service.error()).toBe('');
  });

  it('adds a task through the API (with its photo) and keeps it in the list', async () => {
    const foto = { url: 'data:image/png;base64,AAA=', latitude: 1, longitude: 2, accuracy: 5 };
    const pendiente = service.add('Nueva', 'Desc', foto);
    const req = http.expectOne(URL);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ title: 'Nueva', description: 'Desc', foto });
    req.flush({ id: 'a1', title: 'Nueva', description: 'Desc', foto });
    await pendiente;
    expect(service.getAll().map(t => t.id)).toEqual(['a1']);
    expect(service.error()).toBe('');
  });

  it('updates and removes tasks', async () => {
    const alta = service.add('Una', 'Desc');
    http.expectOne(URL).flush(tarea('a1', 'Una'));
    await alta;

    const edicion = service.update({ id: 'a1', title: 'Editada', description: 'Desc' });
    const put = http.expectOne(`${URL}/a1`);
    expect(put.request.method).toBe('PUT');
    put.flush(tarea('a1', 'Editada'));
    await edicion;
    expect(service.getAll()[0].title).toBe('Editada');

    const baja = service.remove('a1');
    const del = http.expectOne(`${URL}/a1`);
    expect(del.request.method).toBe('DELETE');
    del.flush(null, { status: 204, statusText: 'No Content' });
    await baja;
    expect(service.getAll()).toEqual([]);
  });

  it('keeps the list and exposes the message when the API fails', async () => {
    const pendiente = service.add('Nueva', 'Desc');
    http.expectOne(URL).flush({ error: 'El título es obligatorio.' }, { status: 400, statusText: 'Bad Request' });
    await pendiente;
    expect(service.getAll()).toEqual([]);
    expect(service.error()).toBe('El título es obligatorio.');
  });

  it('sends location, priority and clientId when creating, and never the location when editing', async () => {
    const ubicacion = { latitude: -33.4, longitude: -70.6, accuracy: 9 };
    const alta = service.add('Con lugar', 'Desc', null, { ubicacion, prioridad: 'alta', clientId: 'uuid-1234-5678' });
    const post = http.expectOne(URL);
    expect(post.request.body).toEqual({
      title: 'Con lugar', description: 'Desc', foto: null, ubicacion, prioridad: 'alta', clientId: 'uuid-1234-5678' });
    post.flush({ id: 'a1', title: 'Con lugar', description: 'Desc', ubicacion, prioridad: 'alta', completada: false });
    await alta;

    const edicion = service.update({ ...service.getAll()[0], completada: true });
    const put = http.expectOne(`${URL}/a1`);
    expect(put.request.body.ubicacion).toBeUndefined();
    expect(put.request.body).toMatchObject({ completada: true, prioridad: 'alta' });
    put.flush({ ...service.getAll()[0], completada: true });
    await edicion;
    expect(service.getAll()[0].completada).toBe(true);
  });

  it('generates a UUID clientId', () => {
    expect(nuevoClientId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(nuevoClientId()).not.toBe(nuevoClientId());
  });
});
