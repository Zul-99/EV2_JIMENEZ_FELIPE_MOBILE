import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';
import { LoginPage } from './login.page';

describe('LoginPage', () => {
  let component: LoginPage;
  let fixture: ComponentFixture<LoginPage>;
  let auth: AuthService;
  let navegar: ReturnType<typeof jest.spyOn>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    auth = TestBed.inject(AuthService);
    navegar = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(LoginPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('shows the welcome screen with both paths and the demo account', () => {
    const texto = fixture.nativeElement.textContent;
    expect(texto).toContain('Bienvenido');
    expect(texto).toContain('Iniciar sesión');
    expect(texto).toContain('Crear usuario');
    expect(texto).toContain(environment.demoAdmin.email);
  });

  it('fills the form with the demo account', () => {
    component.usarCuentaDemo();
    expect(component.form.getRawValue()).toEqual(environment.demoAdmin);
  });

  it('does not call the API with an empty form', async () => {
    const login = jest.spyOn(auth, 'login');
    await component.entrar();
    expect(login).not.toHaveBeenCalled();
    expect(component.form.touched).toBe(true);
  });

  it('goes to /home after a successful login', async () => {
    jest.spyOn(auth, 'login').mockResolvedValue();
    component.form.setValue({ email: ' ana@correo.cl ', password: 'Clave1234' });
    await component.entrar();
    expect(auth.login).toHaveBeenCalledWith('ana@correo.cl', 'Clave1234');
    expect(navegar).toHaveBeenCalledWith('/home');
  });

  it('shows the server message and stays on the page when login fails', async () => {
    const { HttpErrorResponse } = await import('@angular/common/http');
    jest.spyOn(auth, 'login').mockRejectedValue(
      new HttpErrorResponse({ status: 401, error: { error: 'Credenciales inválidas' } }));
    component.form.setValue({ email: 'ana@correo.cl', password: 'mala' });
    await component.entrar();
    await fixture.whenStable();
    expect(navegar).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Credenciales inválidas');
    expect(component.enviando()).toBe(false);
  });
});
