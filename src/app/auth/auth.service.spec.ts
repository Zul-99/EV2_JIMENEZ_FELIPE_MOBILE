import { waitFor } from '../testing/wait-for';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Preferences } from '@capacitor/preferences';
import { SECURE_STORE } from '../services/secure-store';
import { SecureStoreFalso } from '../testing/secure-store-fake';
import { environment } from '../../environments/environment';
import { AuthService, leerRol, tokenVigente } from './auth.service';
import { authInterceptor } from './auth.interceptor';
import { adminGuard, authGuard, guestGuard } from './auth.guards';

/** Crea un JWT de mentira (solo importa el payload; la firma la verifica la API). */
export function jwtFalso(payload: object): string {
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${b64({ alg: 'HS256' })}.${b64(payload)}.firma`;
}
const enUnaHora = () => Math.floor(Date.now() / 1000) + 3600;
const usuario = { id: 'u1', nombre: 'Ana', email: 'ana@correo.cl', rol: 'user' as const };

describe('AuthService', () => {
  let auth: AuthService;
  let http: HttpTestingController;
  let seguro: SecureStoreFalso;

  beforeEach(async () => {
    await Preferences.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
    });
    seguro = TestBed.inject(SECURE_STORE) as SecureStoreFalso;
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the role and expiry from the JWT payload', () => {
    expect(leerRol(jwtFalso({ sub: '1', rol: 'admin', exp: enUnaHora() }))).toBe('admin');
    expect(leerRol('basura')).toBeNull();
    expect(leerRol(null)).toBeNull();
    expect(tokenVigente(jwtFalso({ sub: '1', rol: 'user', exp: enUnaHora() }))).toBe(true);
    expect(tokenVigente(jwtFalso({ sub: '1', rol: 'user', exp: 1 }))).toBe(false);
  });

  it('logs in, stores the token and exposes the session', async () => {
    const token = jwtFalso({ sub: 'u1', rol: 'user', exp: enUnaHora() });
    const pendiente = auth.login('ana@correo.cl', 'Clave1234');
    const req = http.expectOne(`${environment.apiUrl}/auth/login`);
    expect(req.request.body).toEqual({ email: 'ana@correo.cl', password: 'Clave1234' });
    req.flush({ token, user: usuario });
    await pendiente;
    expect(auth.isLoggedIn()).toBe(true);
    expect(auth.rol()).toBe('user');
    expect(auth.isAdmin()).toBe(false);
    expect(auth.user()?.nombre).toBe('Ana');
    expect(seguro.datos.get('token')).toBe(token);
    // El token no queda en claro ni en Preferences ni en localStorage.
    expect((await Preferences.get({ key: 'token' })).value).toBeNull();
    expect(JSON.stringify({ ...localStorage })).not.toContain(token);
  });

  it('registers a user and opens the session', async () => {
    const token = jwtFalso({ sub: 'u1', rol: 'user', exp: enUnaHora() });
    const pendiente = auth.register('Ana', 'ana@correo.cl', 'Clave1234');
    const req = http.expectOne(`${environment.apiUrl}/auth/register`);
    expect(req.request.body).toEqual({ nombre: 'Ana', email: 'ana@correo.cl', password: 'Clave1234' });
    req.flush({ token, user: usuario });
    await pendiente;
    expect(auth.isLoggedIn()).toBe(true);
  });

  it('does not open a session when the credentials are invalid', async () => {
    const pendiente = auth.login('ana@correo.cl', 'mala');
    http.expectOne(`${environment.apiUrl}/auth/login`)
      .flush({ error: 'Credenciales inválidas' }, { status: 401, statusText: 'Unauthorized' });
    await expect(pendiente).rejects.toBeTruthy();
    expect(auth.isLoggedIn()).toBe(false);
  });

  it('logout clears the token from memory and from Preferences', async () => {
    await seguro.set('token', 'x');
    auth.token.set('x');
    await auth.logout();
    expect(auth.isLoggedIn()).toBe(false);
    expect(seguro.datos.has('token')).toBe(false);
  });

  it('restores a valid saved session and drops an expired one', async () => {
    const vigente = jwtFalso({ sub: 'u1', rol: 'user', exp: enUnaHora() });
    await seguro.set('token', vigente);
    const restaurando = auth.restore();
    await waitFor(() => http.expectOne(`${environment.apiUrl}/auth/me`).flush(usuario));
    await restaurando;
    expect(auth.token()).toBe(vigente);
    expect(auth.user()?.email).toBe('ana@correo.cl');

    await auth.logout();
    await seguro.set('token', jwtFalso({ sub: 'u1', rol: 'user', exp: 1 }));
    await auth.restore();
    expect(auth.isLoggedIn()).toBe(false);
    expect(seguro.datos.has('token')).toBe(false);
  });

  it('logout clears the token and the offline cache from secure storage', async () => {
    await seguro.set('token', 'x');
    await seguro.set('eva3.tareas.u1', '{"tareas":[],"cola":[]}');
    await auth.logout();
    expect([...seguro.datos.keys()]).toEqual([]);
  });

  it('migrates the token and cache left in Preferences to secure storage and deletes them from Preferences', async () => {
    const vigente = jwtFalso({ sub: 'u1', rol: 'user', exp: enUnaHora() });
    await Preferences.set({ key: 'token', value: vigente });
    await Preferences.set({ key: 'eva3.tareas.u1', value: '{"tareas":[],"cola":[]}' });
    await Preferences.set({ key: 'otra.clave', value: 'se queda' });
    const restaurando = auth.restore();
    await waitFor(() => http.expectOne(`${environment.apiUrl}/auth/me`).flush(usuario));
    await restaurando;
    expect(auth.token()).toBe(vigente);
    expect(seguro.datos.get('token')).toBe(vigente);
    expect(seguro.datos.get('eva3.tareas.u1')).toBe('{"tareas":[],"cola":[]}');
    expect((await Preferences.keys()).keys).toEqual(['otra.clave']);
  });

  it('keeps the old Preferences key when it cannot be written to secure storage', async () => {
    await Preferences.set({ key: 'token', value: 'viejo' });
    jest.spyOn(seguro, 'set').mockRejectedValue(new Error('keystore'));
    await auth.restore();
    expect((await Preferences.get({ key: 'token' })).value).toBe('viejo');
  });

  it('closes the session when /auth/me answers 401 while restoring', async () => {
    const navegar = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const vigente = jwtFalso({ sub: 'u1', rol: 'user', exp: enUnaHora() });
    await seguro.set('token', vigente);
    const restaurando = auth.restore();
    await waitFor(() => http.expectOne(`${environment.apiUrl}/auth/me`)
      .flush({ error: 'x' }, { status: 401, statusText: 'Unauthorized' }));
    await restaurando;
    await waitFor(() => expect(navegar).toHaveBeenCalled());
    expect(auth.isLoggedIn()).toBe(false);
    expect(auth.perfilPendiente()).toBe(false);
    expect(seguro.datos.has('token')).toBe(false);
  });

  it('keeps the session as "profile pending" when /auth/me fails by network or 5xx, and retries later', async () => {
    const vigente = jwtFalso({ sub: 'u1', rol: 'user', exp: enUnaHora() });
    await seguro.set('token', vigente);
    const restaurando = auth.restore();
    await waitFor(() => http.expectOne(`${environment.apiUrl}/auth/me`)
      .flush({}, { status: 503, statusText: 'Service Unavailable' }));
    await restaurando;
    expect(auth.isLoggedIn()).toBe(true);
    expect(auth.user()).toBeNull();
    expect(auth.perfilPendiente()).toBe(true);

    const reintento = auth.cargarPerfil();
    await waitFor(() => http.expectOne(`${environment.apiUrl}/auth/me`).flush(usuario));
    await reintento;
    expect(auth.user()?.email).toBe('ana@correo.cl');
    expect(auth.perfilPendiente()).toBe(false);
  });

  it('does not add the Bearer header to URLs that merely start with the API url', () => {
    auth.token.set('abc');
    const cliente = TestBed.inject(HttpClient);
    const parecida = `${environment.apiUrl}.evil.com/tasks`;
    cliente.get(parecida).subscribe();
    expect(http.expectOne(parecida).request.headers.has('Authorization')).toBe(false);
    cliente.get(environment.apiUrl).subscribe();
    expect(http.expectOne(environment.apiUrl).request.headers.get('Authorization')).toBe('Bearer abc');
  });

  it('adds the Bearer header only to API requests', () => {
    auth.token.set('abc');
    const cliente = TestBed.inject(HttpClient);
    cliente.get(`${environment.apiUrl}/tasks`).subscribe();
    expect(http.expectOne(`${environment.apiUrl}/tasks`).request.headers.get('Authorization')).toBe('Bearer abc');
    cliente.get('https://otro.sitio/datos').subscribe();
    expect(http.expectOne('https://otro.sitio/datos').request.headers.has('Authorization')).toBe(false);
  });

  it('closes the session and goes to /login when the API answers 401', async () => {
    const router = TestBed.inject(Router);
    const navegar = jest.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    auth.token.set('vencido');
    TestBed.inject(HttpClient).get(`${environment.apiUrl}/tasks`).subscribe({ error: () => undefined });
    http.expectOne(`${environment.apiUrl}/tasks`).flush({}, { status: 401, statusText: 'Unauthorized' });
    await waitFor(() => expect(navegar).toHaveBeenCalledWith('/login'));
    expect(auth.isLoggedIn()).toBe(false);
  });

  describe('guards', () => {
    const correr = (guard: typeof authGuard) =>
      TestBed.runInInjectionContext(() => guard({} as never, {} as never));
    const ruta = (r: unknown) => TestBed.inject(Router).serializeUrl(r as never);

    it('authGuard sends visitors to /login', () => {
      expect(ruta(correr(authGuard))).toBe('/login');
      auth.token.set(jwtFalso({ sub: '1', rol: 'user', exp: enUnaHora() }));
      expect(correr(authGuard)).toBe(true);
    });

    it('adminGuard lets only admins in', () => {
      auth.token.set(jwtFalso({ sub: '1', rol: 'user', exp: enUnaHora() }));
      expect(ruta(correr(adminGuard))).toBe('/home');
      auth.token.set(jwtFalso({ sub: '1', rol: 'admin', exp: enUnaHora() }));
      expect(correr(adminGuard)).toBe(true);
    });

    it('guestGuard sends logged-in users to /home', () => {
      expect(correr(guestGuard)).toBe(true);
      auth.token.set(jwtFalso({ sub: '1', rol: 'user', exp: enUnaHora() }));
      expect(ruta(correr(guestGuard))).toBe('/home');
    });
  });
});
