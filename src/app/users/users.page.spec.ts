import { waitFor } from '../testing/wait-for';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AlertController } from '@ionic/angular';
import { environment } from '../../environments/environment';
import { AuthService } from '../auth/auth.service';
import { User } from '../models/user';
import { UsersPage } from './users.page';

const URL = `${environment.apiUrl}/users`;
const admin: User = { id: 'a1', nombre: 'Administrador Demo', email: 'admin@demo.cl', rol: 'admin', tareas: 0 };
const ana: User = { id: 'u1', nombre: 'Ana Pérez', email: 'ana@correo.cl', rol: 'user', tareas: 2 };

describe('UsersPage', () => {
  let component: UsersPage;
  let fixture: ComponentFixture<UsersPage>;
  let http: HttpTestingController;
  let confirmDelete: () => void;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UsersPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), {
        provide: AlertController,
        useValue: {
          create: async (options: { buttons: Array<{ role: string; handler?: () => void }> }) => {
            confirmDelete = options.buttons.find(button => button.role === 'destructive')!.handler!;
            return { present: async () => undefined };
          },
        },
      }],
    }).compileComponents();
    TestBed.inject(AuthService).user.set(admin);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(UsersPage);
    component = fixture.componentInstance;
    fixture.detectChanges(); // ngOnInit → GET /users
    http.expectOne(URL).flush([admin, ana]);
    await waitFor(() => expect(component.users).toHaveLength(2));
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  it('lists every registered user with the number of tasks', () => {
    const texto = fixture.nativeElement.textContent;
    expect(texto).toContain('ana@correo.cl');
    expect(texto).toContain('2 tareas');
    expect(texto).toContain('0 tareas');
    expect(fixture.nativeElement.querySelector('.rol-badge').textContent).toContain('admin');
  });

  it('does not offer to delete the account in use', () => {
    expect(component.esCuentaActual('a1')).toBe(true);
    expect(fixture.nativeElement.querySelectorAll('ion-button[color="danger"]')).toHaveLength(1);
  });

  it('only deletes the user after confirming', async () => {
    await component.deleteUser('u1');
    expect(fixture.nativeElement.textContent).toContain('ana@correo.cl');
    confirmDelete();
    const req = http.expectOne(`${URL}/u1`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    await waitFor(() => expect(component.users).toHaveLength(1));
    await fixture.whenStable();
    // La pantalla debe actualizarse sola, sin otro clic.
    expect(fixture.nativeElement.textContent).not.toContain('ana@correo.cl');
  });

  it('builds avatar initials from the name', () => {
    expect(component.initials('Ana Pérez Soto')).toBe('AP');
    expect(component.initials('felipe')).toBe('F');
  });
});
