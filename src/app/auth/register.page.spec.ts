import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from './auth.service';
import { RegisterPage } from './register.page';

describe('RegisterPage', () => {
  let component: RegisterPage;
  let fixture: ComponentFixture<RegisterPage>;
  let auth: AuthService;
  let navegar: ReturnType<typeof jest.spyOn>;

  const llenar = (valores: Partial<Record<'nombre' | 'email' | 'password' | 'confirmacion', string>> = {}) =>
    component.form.setValue({
      nombre: 'Ana', email: 'ana@correo.cl', password: 'Clave1234', confirmacion: 'Clave1234', ...valores });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RegisterPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    auth = TestBed.inject(AuthService);
    navegar = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(RegisterPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('registers with trimmed values and goes to /home', async () => {
    const registrar = jest.spyOn(auth, 'register').mockResolvedValue();
    llenar({ nombre: '  Ana  ', email: ' ana@correo.cl ' });
    await component.registrar();
    expect(registrar).toHaveBeenCalledWith('Ana', 'ana@correo.cl', 'Clave1234');
    expect(navegar).toHaveBeenCalledWith('/home');
  });

  it.each([
    ['nombre corto', { nombre: ' A ' }],
    ['correo sin dominio', { email: 'ana@correo' }],
    ['contraseña de menos de 8 caracteres', { password: 'Cla1', confirmacion: 'Cla1' }],
    ['contraseña sin mayúscula', { password: 'clave1234', confirmacion: 'clave1234' }],
    ['contraseña sin número', { password: 'ClaveClave', confirmacion: 'ClaveClave' }],
    ['confirmación distinta', { confirmacion: 'Clave12345' }],
  ])('rejects %s', async (_caso, valores) => {
    const registrar = jest.spyOn(auth, 'register').mockResolvedValue();
    llenar(valores);
    await component.registrar();
    expect(registrar).not.toHaveBeenCalled();
    expect(navegar).not.toHaveBeenCalled();
  });

  it('explains which password requirement is missing', () => {
    llenar({ password: 'clave1234' });
    expect(component.errorPassword(component.form.controls.password)).toBe('Debe incluir una mayúscula.');
    llenar({ password: 'ClaveClave' });
    expect(component.errorPassword(component.form.controls.password)).toBe('Debe incluir un número.');
  });

  it('shows the API error (e.g. duplicated email)', async () => {
    const { HttpErrorResponse } = await import('@angular/common/http');
    jest.spyOn(auth, 'register').mockRejectedValue(
      new HttpErrorResponse({ status: 409, error: { error: 'Correo ya registrado' } }));
    llenar();
    await component.registrar();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Correo ya registrado');
    expect(navegar).not.toHaveBeenCalled();
  });
});
