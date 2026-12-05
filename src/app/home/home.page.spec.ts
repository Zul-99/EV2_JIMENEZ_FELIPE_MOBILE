import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AlertController, LoadingController, ToastController } from '@ionic/angular';
import { Camera } from '@capacitor/camera';
import { HomePage, UBICACION_TAREA_MAX_EDAD, formatearPrecision } from './home.page';
import { AuthService } from '../auth/auth.service';
import { FotoTarea, Task } from '../models/task';
import { NuevaTareaExtra, TaskService } from '../services/task.service';
import { LocationService, Ubicacion } from '../services/location.service';
import { ConnectivityService } from '../services/connectivity.service';

// El plugin real es un proxy de Capacitor (no se puede espiar): se reemplaza solo `getPhoto`.
jest.mock('@capacitor/camera', () => ({
  ...jest.requireActual<typeof import('@capacitor/camera')>('@capacitor/camera'),
  Camera: { getPhoto: jest.fn() },
}));

/** TaskService en memoria: aquí se prueba la página, no la API (eso está en task.service.spec.ts). */
class TaskServiceFalso {
  readonly lista = signal<Task[]>([]);
  readonly error = signal('');
  readonly aviso = signal('');
  readonly pendientesIds = signal<string[]>([]);
  private siguiente = 1;
  getAll() { return this.lista(); }
  esPendiente(task: Task) { return this.pendientesIds().includes(task.id); }
  cerrarAviso() { this.aviso.set(''); }
  async add(title: string, description: string, foto: FotoTarea | null = null, extra: NuevaTareaExtra = {}) {
    this.lista.update(l => [...l, { id: String(this.siguiente++), title, description, foto, ...extra }]);
  }
  async update(task: Task) { this.lista.update(l => l.map(t => (t.id === task.id ? { ...task } : t))); }
  async remove(id: string) { this.lista.update(l => l.filter(t => t.id !== id)); }
  importar = jest.fn(async (_limite: number) => ({ importadas: 0, omitidas: 0 }));
}

describe('HomePage', () => {
  let component: HomePage;
  let fixture: ComponentFixture<HomePage>;
  let service: TaskServiceFalso;
  let auth: AuthService;
  let confirmDelete: () => Promise<void>;
  let alertaImportar: { opciones?: { inputs: Array<{ value: number }> }; resultado: { role: string; data?: { values?: number } } };
  const toastCreate = jest.fn(async (_o: { message: string; color: string }) => ({ present: async () => undefined }));
  const cargando = { present: jest.fn(async () => undefined), dismiss: jest.fn(async () => true) };
  let enLinea: ReturnType<typeof signal<boolean>>;
  let ubicacionFalsa: (cancelacion?: AbortSignal) => Promise<Ubicacion>;

  beforeEach(async () => {
    // Por defecto el GPS responde enseguida (cada prueba puede cambiarlo).
    ubicacionFalsa = async () => ({ latitude: -33.4, longitude: -70.6, accuracy: 10 });
    enLinea = signal(true);
    alertaImportar = { resultado: { role: 'confirm', data: { values: 10 } } };
    toastCreate.mockClear();
    await TestBed.configureTestingModule({
      imports: [HomePage],
      providers: [provideRouter([]), { provide: TaskService, useClass: TaskServiceFalso },
        { provide: ConnectivityService, useValue: { enLinea, enPrimerPlano: signal(true) } }, {
        provide: LocationService,
        useValue: {
          obtenerMejorUbicacion: (_p?: number, _t?: number, cancelacion?: AbortSignal) => ubicacionFalsa(cancelacion),
          soloUbicacionAproximada: async () => false,
        },
      }, {
        provide: AlertController,
        useValue: {
          create: async (options: { inputs?: Array<{ value: number }>; buttons: Array<{ role: string; handler?: () => Promise<void> }> }) => {
            if (options.inputs) {
              alertaImportar.opciones = { inputs: options.inputs };
              return { present: async () => undefined, onDidDismiss: async () => alertaImportar.resultado };
            }
            confirmDelete = options.buttons.find(button => button.role === 'destructive')!.handler!;
            return { present: async () => undefined };
          },
        },
      }, { provide: ToastController, useValue: { create: toastCreate } },
      { provide: LoadingController, useValue: { create: async () => cargando } }],
    }).compileComponents();
    fixture = TestBed.createComponent(HomePage);
    component = fixture.componentInstance;
    service = TestBed.inject(TaskService) as unknown as TaskServiceFalso;
    auth = TestBed.inject(AuthService);
    fixture.detectChanges();
  });

  it('updates the existing task without creating another', async () => {
    await service.add('Original', 'Descripción');
    const id = service.getAll()[0].id;
    component.editTask(service.getAll()[0]);
    component.title = 'Editada';
    component.description = 'Nueva descripción';
    await component.addTask();
    expect(service.getAll()).toEqual([{ id, title: 'Editada', description: 'Nueva descripción', foto: null, prioridad: 'media' }]);
    expect(component.editingTaskId).toBeNull();
  });

  it('cancels editing without changing the task', async () => {
    await service.add('Original', 'Descripción');
    component.editTask(service.getAll()[0]);
    component.title = 'Cambio sin guardar';
    component.cancelEdit();
    expect(service.getAll()[0].title).toBe('Original');
    expect(component.title).toBe('');
  });

  it('renders deletion after one confirmation without another click', async () => {
    await service.add('Tarea a borrar', 'Descripción');
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Tarea a borrar');
    await component.deleteTask(service.getAll()[0].id);
    expect(service.getAll()).toHaveLength(1);
    await confirmDelete();
    await fixture.whenStable();
    expect(service.getAll()).toHaveLength(0);
    expect(fixture.nativeElement.textContent).not.toContain('Tarea a borrar');
    expect(fixture.nativeElement.textContent).toContain('No hay tareas todavía');
  });

  it('clears editing when the edited task is deleted', async () => {
    await service.add('Original', 'Descripción');
    component.editTask(service.getAll()[0]);
    await component.deleteTask(service.getAll()[0].id);
    await confirmDelete();
    expect(component.editingTaskId).toBeNull();
    expect(component.title).toBe('');
  });

  it('attaches the photo with its location to the new task and then clears it', async () => {
    ubicacionFalsa = async () => ({ latitude: -33.4, longitude: -70.6, accuracy: 9 });
    component.foto.set('data:image/jpeg;base64,AAA=');
    await component.adjuntarUbicacion();
    component.title = 'Con foto';
    await component.addTask();
    expect(service.getAll()[0].foto).toEqual({
      url: 'data:image/jpeg;base64,AAA=', latitude: -33.4, longitude: -70.6, accuracy: 9 });
    expect(component.foto()).toBeUndefined();
    expect(component.ubicacion()).toBeNull();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.task-thumb')).not.toBeNull();
  });

  it('keeps the existing photo when editing a task without taking a new one', async () => {
    const foto = { url: 'data:image/png;base64,AAA=', latitude: 1, longitude: 2, accuracy: 3 };
    await service.add('Original', 'Desc', foto);
    component.editTask(service.getAll()[0]);
    component.title = 'Editada';
    await component.addTask();
    expect(service.getAll()[0].foto).toEqual(foto);
  });

  it('clears the form after saving: the task is already stored locally even if the API is unreachable', async () => {
    service.error.set('No se pudo conectar con el servidor.');
    component.title = 'Guardada sin red';
    await component.addTask();
    expect(component.title).toBe('');
    expect(service.getAll()).toHaveLength(1);
  });

  describe('sin conexión', () => {
    const tarea: Task = { id: 'a', title: 'Una', description: '', foto: null };

    it('shows the "Sin conexión" badge only when there is no network', async () => {
      await fixture.whenStable();
      expect(fixture.nativeElement.querySelector('.badge-offline')).toBeNull();
      enLinea.set(false);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.badge-offline')!.textContent).toContain('Sin conexión');
      enLinea.set(true);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.badge-offline')).toBeNull();
    });

    it('marks only the tasks that are pending synchronization', async () => {
      service.lista.set([tarea, { ...tarea, id: 'b', title: 'Otra' }]);
      service.pendientesIds.set(['b']);
      await fixture.whenStable();
      const items = fixture.nativeElement.querySelectorAll('.task-item');
      expect(items[0].querySelector('.task-pendiente')).toBeNull();
      expect(items[1].querySelector('.task-pendiente')).not.toBeNull();
    });

    it('shows a "photo not available offline" marker for cached tasks that had a photo', async () => {
      service.lista.set([{ ...tarea, tieneFoto: true }, { ...tarea, id: 'b', foto: { url: 'data:image/png;base64,AAA=' } }]);
      await fixture.whenStable();
      const items = fixture.nativeElement.querySelectorAll('.task-item');
      expect(items[0].textContent).toContain('Foto no disponible sin conexión');
      expect(items[1].textContent).not.toContain('Foto no disponible');
      expect(items[1].querySelector('.task-thumb')).not.toBeNull();
    });

    it('shows and dismisses the notice about discarded changes', async () => {
      service.aviso.set('No se pudo sincronizar «Una»');
      await fixture.whenStable();
      expect(fixture.nativeElement.querySelector('.aviso-sync')!.textContent).toContain('No se pudo sincronizar');
      component.cerrarAvisoSync();
      await fixture.whenStable();
      expect(fixture.nativeElement.querySelector('.aviso-sync')).toBeNull();
    });
  });


  it('does not allow saving while the photo location is being searched', async () => {
    ubicacionFalsa = () => new Promise(() => undefined);
    void component.adjuntarUbicacion();
    component.title = 'Tarea';
    expect(component.puedeGuardar).toBe(false);
  });

  it('shows the Usuarios button only to admins and logs out', async () => {
    expect(fixture.nativeElement.textContent).not.toContain('Usuarios');
    auth.token.set('x.' + btoa(JSON.stringify({ sub: '1', rol: 'admin' })) + '.y');
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Usuarios');

    const navegar = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    await component.cerrarSesion();
    expect(auth.isLoggedIn()).toBe(false);
    expect(navegar).toHaveBeenCalledWith('/login');
  });

  it('rejects a title made only of spaces', async () => {
    component.title = '    ';
    expect(component.puedeGuardar).toBe(false);
    expect(component.errorTarea).toContain('solo espacios');
    await component.addTask();
    expect(service.getAll()).toHaveLength(0);
  });

  it('rejects texts longer than the maximum', async () => {
    component.title = 'x'.repeat(61);
    expect(component.errorTarea).toContain('máximo 60');
    component.title = 'Ok';
    component.description = 'x'.repeat(201);
    expect(component.errorTarea).toContain('máximo 200');
    await component.addTask();
    expect(service.getAll()).toHaveLength(0);
  });

  it('shows the photo location as a Google Maps link caption', async () => {
    ubicacionFalsa = async () => ({ latitude: -33.4489, longitude: -70.6693, accuracy: 8 });
    component.foto.set('blob:foto');
    await component.adjuntarUbicacion();
    // Sin detectChanges(): la pantalla debe actualizarse sola gracias a los signals.
    await fixture.whenStable();
    const link: HTMLAnchorElement = fixture.nativeElement.querySelector('.photo-caption a');
    expect(link.href).toBe('https://www.google.com/maps/search/?api=1&query=-33.4489,-70.6693');
    expect(link.textContent).toContain('-33.44890, -70.66930');
    expect(fixture.nativeElement.querySelector('.photo-caption').textContent).toContain('± 8 m');
  });

  it('ignores a late location from a previous photo', async () => {
    let resolverPrimera!: (u: Ubicacion) => void;
    ubicacionFalsa = () => new Promise(resolve => (resolverPrimera = resolve));
    const primera = component.adjuntarUbicacion();
    ubicacionFalsa = async () => ({ latitude: 2, longitude: 2, accuracy: 5 });
    await component.adjuntarUbicacion(); // segunda foto
    resolverPrimera({ latitude: 1, longitude: 1, accuracy: 5 });
    await primera;
    expect(component.ubicacion()).toEqual({ latitude: 2, longitude: 2, accuracy: 5 });
    expect(component.buscandoUbicacion()).toBe(false);
  });

  it('shows a message when the photo location cannot be obtained', async () => {
    ubicacionFalsa = async () => { throw new Error('sin GPS'); };
    await component.adjuntarUbicacion();
    expect(component.ubicacion()).toBeNull();
    expect(component.mensajeDispositivo()).toContain('No se pudo obtener la ubicación');
  });

  it('shows the photo and the caption update without another click', async () => {
    let resolver!: (u: Ubicacion) => void;
    ubicacionFalsa = () => new Promise(resolve => (resolver = resolve));
    component.foto.set('blob:foto');
    const pendiente = component.adjuntarUbicacion();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.device-photo')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Obteniendo ubicación');

    resolver({ latitude: 1, longitude: 2, accuracy: 5 });
    await pendiente;
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).not.toContain('Obteniendo ubicación');
    expect(fixture.nativeElement.querySelector('.photo-caption a')).not.toBeNull();
  });

  it('formats the accuracy in meters or kilometers (Chilean format)', () => {
    expect(formatearPrecision(8.4)).toBe('± 8 m');
    expect(formatearPrecision(999)).toBe('± 999 m');
    expect(formatearPrecision(2500)).toBe('± 2,5 km');
    expect(formatearPrecision(1277201)).toBe('± 1.277 km');
  });

  it('marks a very imprecise location as approximate', async () => {
    ubicacionFalsa = async () => ({ latitude: -33.45285, longitude: -70.6347, accuracy: 1277201 });
    component.foto.set('blob:foto');
    await component.adjuntarUbicacion();
    await fixture.whenStable();
    const caption = fixture.nativeElement.querySelector('.photo-caption').textContent;
    expect(caption).toContain('± 1.277 km');
    expect(caption).toContain('(aproximada)');
  });

  it('does not mark a precise location as approximate', async () => {
    ubicacionFalsa = async () => ({ latitude: 1, longitude: 1, accuracy: 12 });
    component.foto.set('blob:foto');
    await component.adjuntarUbicacion();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.photo-caption').textContent).not.toContain('(aproximada)');
  });

  describe('foto y ubicación pendientes', () => {
    const foto = { dataUrl: 'data:image/jpeg;base64,AAA=' };

    it('cancelEdit discards the pending photo and location, and ignores a late location', async () => {
      let resolver!: (u: Ubicacion) => void;
      ubicacionFalsa = () => new Promise(resolve => (resolver = resolve));
      component.foto.set('blob:foto');
      const pendiente = component.adjuntarUbicacion();
      component.cancelEdit();
      expect(component.foto()).toBeUndefined();
      expect(component.buscandoUbicacion()).toBe(false);

      resolver({ latitude: 1, longitude: 1, accuracy: 5 });
      await pendiente;
      expect(component.ubicacion()).toBeNull();
    });

    it('quitarFoto removes the photo before saving and the task is created without it', async () => {
      ubicacionFalsa = async () => ({ latitude: 1, longitude: 2, accuracy: 5 });
      component.foto.set('blob:foto');
      await component.adjuntarUbicacion();
      await fixture.whenStable();
      (fixture.nativeElement.querySelector('.remove-photo') as HTMLElement).click();
      expect(component.foto()).toBeUndefined();
      expect(component.ubicacion()).toBeNull();
      component.title = 'Sin foto';
      await component.addTask();
      expect(service.getAll()[0].foto).toBeNull();
    });

    it('starts the location search while the camera is still open', async () => {
      let busquedaIniciada = false;
      ubicacionFalsa = async () => { busquedaIniciada = true; return { latitude: 1, longitude: 2, accuracy: 5 }; };
      let busquedaAlAbrirCamara = false;
      jest.mocked(Camera.getPhoto).mockImplementation(async () => {
        busquedaAlAbrirCamara = busquedaIniciada;
        return foto as never;
      });
      await component.tomarFoto();
      expect(busquedaAlAbrirCamara).toBe(true);
      expect(component.foto()).toBe(foto.dataUrl);
      expect(component.ubicacion()).toEqual({ latitude: 1, longitude: 2, accuracy: 5 });
    });

    it('a cancelled camera shows no error, aborts the search and discards its result', async () => {
      let senal: AbortSignal | undefined;
      let resolver!: (u: Ubicacion) => void;
      ubicacionFalsa = (cancelacion) => { senal = cancelacion; return new Promise(resolve => (resolver = resolve)); };
      jest.mocked(Camera.getPhoto).mockRejectedValue(new Error('User cancelled photos app'));
      await component.tomarFoto();
      expect(senal?.aborted).toBe(true);
      resolver({ latitude: 1, longitude: 1, accuracy: 5 });
      await Promise.resolve();
      expect(component.mensajeDispositivo()).toBe('');
      expect(component.foto()).toBeUndefined();
      expect(component.ubicacion()).toBeNull();
      expect(component.buscandoUbicacion()).toBe(false);
    });

    it('a camera failure shows the error message and discards the search', async () => {
      let senal: AbortSignal | undefined;
      ubicacionFalsa = (cancelacion) => { senal = cancelacion; return new Promise(() => undefined); };
      jest.mocked(Camera.getPhoto).mockRejectedValue(new Error('Camera not available'));
      await component.tomarFoto();
      expect(senal?.aborted).toBe(true);
      expect(component.mensajeDispositivo()).toContain('Error al tomar foto');
      expect(component.buscandoUbicacion()).toBe(false);
    });
  });

  describe('ubicación de la tarea (GPS)', () => {
    const UBI = { latitude: -33.4489, longitude: -70.6693, accuracy: 8 };

    it('starts warming the GPS when the page opens and saves that location on create', async () => {
      const llamadas = jest.fn(async () => UBI);
      ubicacionFalsa = llamadas;
      const f2 = TestBed.createComponent(HomePage);
      f2.detectChanges();
      expect(llamadas).toHaveBeenCalledTimes(1);
      f2.componentInstance.title = 'Con ubicación';
      await f2.componentInstance.addTask();
      const creada = service.getAll()[0];
      expect(creada.ubicacion).toEqual(UBI);
      expect(creada.prioridad).toBe('media');
      expect(creada.clientId).toMatch(/^[0-9a-f-]{36}$/);
      expect(f2.componentInstance.avisoUbicacionTarea()).toBe('');
    });

    it('does not reuse a GPS reading older than the allowed age when "Agregar" is pressed', async () => {
      jest.useFakeTimers();
      try {
        const lecturas = [
          { latitude: 1, longitude: 1, accuracy: 5 }, // la que se calienta al abrir
          { latitude: 2, longitude: 2, accuracy: 5 }, // la lectura fresca
        ];
        const llamadas = jest.fn(async () => lecturas.shift()!);
        ubicacionFalsa = llamadas;
        await component.calentarGps(true);
        expect(llamadas).toHaveBeenCalledTimes(1);

        await jest.advanceTimersByTimeAsync(UBICACION_TAREA_MAX_EDAD + 1000); // el usuario se movió
        component.title = 'Movido';
        await component.addTask();
        // La tarea lleva la lectura fresca, no la vieja (después se calienta otra búsqueda para la siguiente tarea).
        expect(service.getAll()[0].ubicacion).toMatchObject({ latitude: 2, longitude: 2 });
        expect(llamadas.mock.calls.length).toBeGreaterThanOrEqual(2);
      } finally {
        jest.useRealTimers();
      }
    });

    it('reuses a recent GPS reading without searching again', async () => {
      const lecturas = [{ latitude: 1, longitude: 1, accuracy: 5 }, { latitude: 9, longitude: 9, accuracy: 5 }];
      ubicacionFalsa = jest.fn(async () => lecturas.shift()!);
      await component.calentarGps(true);
      component.title = 'Reciente';
      await component.addTask();
      expect(service.getAll()[0].ubicacion).toMatchObject({ latitude: 1, longitude: 1 }); // sin buscar otra vez
    });

    it('keeps the task location separate from the photo location', async () => {
      ubicacionFalsa = async () => UBI;
      await component.calentarGps(true);
      component.foto.set('data:image/jpeg;base64,AAA=');
      component.ubicacion.set({ latitude: 1, longitude: 2, accuracy: 3 });
      component.title = 'Ambas';
      await component.addTask();
      const creada = service.getAll()[0];
      expect(creada.ubicacion).toEqual(UBI);
      expect(creada.foto).toMatchObject({ latitude: 1, longitude: 2 });
    });

    it('waits for the search in progress when "Agregar" is pressed', async () => {
      let resolver!: (u: Ubicacion) => void;
      ubicacionFalsa = () => new Promise(resolve => (resolver = resolve));
      void component.calentarGps(true);
      component.title = 'Espera';
      const guardado = component.addTask();
      await Promise.resolve();
      expect(service.getAll()).toHaveLength(0);
      resolver(UBI);
      await guardado;
      expect(service.getAll()[0].ubicacion).toEqual(UBI);
    });

    it('saves without location and warns (without blocking) when permission is denied', async () => {
      ubicacionFalsa = async () => { throw { code: 1, message: 'User denied Geolocation' }; };
      await component.calentarGps(true);
      component.title = 'Sin permiso';
      await component.addTask();
      expect(service.getAll()).toHaveLength(1);
      expect(service.getAll()[0].ubicacion).toBeNull();
      expect(component.avisoUbicacionTarea()).toContain('sin ella');
      await fixture.whenStable();
      expect(fixture.nativeElement.textContent).toContain('sin ella');
    });

    it('saves without location when the GPS takes too long', async () => {
      jest.useFakeTimers();
      try {
        ubicacionFalsa = () => new Promise(() => undefined);
        void component.calentarGps(true);
        component.title = 'Lento';
        const guardado = component.addTask();
        await jest.advanceTimersByTimeAsync(9000);
        await guardado;
        expect(service.getAll()[0].ubicacion).toBeNull();
        expect(component.avisoUbicacionTarea()).toContain('tardó demasiado');
      } finally {
        jest.useRealTimers();
      }
    });

    it('does not change the original location when editing', async () => {
      await service.add('Original', 'Desc', null, { ubicacion: UBI, prioridad: 'baja', clientId: 'abc-12345' });
      const llamadas = jest.fn(async () => ({ latitude: 50, longitude: 50, accuracy: 1 }));
      ubicacionFalsa = llamadas;
      component.editTask(service.getAll()[0]);
      expect(component.prioridad).toBe('baja');
      component.title = 'Editada';
      component.prioridad = 'alta';
      await component.addTask();
      expect(service.getAll()[0]).toMatchObject({ title: 'Editada', prioridad: 'alta', ubicacion: UBI, clientId: 'abc-12345' });
    });

    it('toggles completed on a task and keeps the rest of its data', async () => {
      await service.add('Tarea', 'Desc', null, { ubicacion: UBI });
      await component.alternarCompletada(service.getAll()[0]);
      expect(service.getAll()[0]).toMatchObject({ completada: true, ubicacion: UBI });
      await component.alternarCompletada(service.getAll()[0]);
      expect(service.getAll()[0].completada).toBe(false);
    });

    it('sends the selected priority when creating', async () => {
      component.prioridad = 'alta';
      component.title = 'Urgente';
      await component.addTask();
      expect(service.getAll()[0].prioridad).toBe('alta');
      expect(component.prioridad).toBe('media'); // el formulario vuelve a su valor inicial
    });

    it('shows location (link and accuracy) and priority on each task', async () => {
      await service.add('Con lugar', 'Desc', null, { ubicacion: UBI, prioridad: 'alta' });
      await fixture.whenStable();
      const item: HTMLElement = fixture.nativeElement.querySelector('.task-item');
      const link = item.querySelector('.task-ubicacion a') as HTMLAnchorElement;
      expect(link.href).toBe('https://www.google.com/maps/search/?api=1&query=-33.4489,-70.6693');
      expect(item.textContent).toContain('± 8 m');
      expect(item.textContent).toContain('Prioridad alta');
      expect(item.querySelector('.task-completada')).not.toBeNull();
    });

    it('re-warms the GPS after creating a task so the next one gets a fresh reading', async () => {
      const llamadas = jest.fn(async () => UBI);
      ubicacionFalsa = llamadas;
      await component.calentarGps(true);
      component.title = 'Primera';
      await component.addTask();
      expect(llamadas).toHaveBeenCalledTimes(2);
    });
  });

  describe('datos extra de cada tarea', () => {
    const base = { id: '1', title: 'T', description: '', ubicacion: { latitude: -33.45, longitude: -70.66, accuracy: 10 } };

    it('muestra la dirección corta con el link a Maps y el clima con su icono', async () => {
      service.lista.set([{
        ...base,
        extra: {
          direccion: { corta: 'Av. Providencia 1234, Providencia' },
          clima: { temperatura: 18.4, codigo: 3, descripcion: 'Nublado' },
        },
      }]);
      await fixture.whenStable();
      const el: HTMLElement = fixture.nativeElement;
      const link = el.querySelector('.task-ubicacion a') as HTMLAnchorElement;
      expect(link.textContent).toContain('Av. Providencia 1234, Providencia');
      expect(link.textContent).not.toContain('-33.45');
      expect(link.href).toContain('google.com/maps');
      expect(el.querySelector('.task-clima-texto')!.textContent).toBe('18 °C · Nublado');
      expect(el.querySelector('.task-clima ion-icon')!.getAttribute('name')).toBe('cloudy-outline');
    });

    it('sin extra muestra las coordenadas y no muestra clima', async () => {
      service.lista.set([{ ...base, extra: null }]);
      await fixture.whenStable();
      const el: HTMLElement = fixture.nativeElement;
      expect(el.querySelector('.task-ubicacion a')!.textContent).toContain('-33.45000, -70.66000');
      expect(el.querySelector('.task-clima')).toBeNull();
    });

    it('solo clima: coordenadas y clima', async () => {
      service.lista.set([{ ...base, extra: { clima: { temperatura: -2, codigo: 73, descripcion: 'Nieve' } } }]);
      await fixture.whenStable();
      const el: HTMLElement = fixture.nativeElement;
      expect(el.querySelector('.task-ubicacion a')!.textContent).toContain('-33.45000');
      expect(el.querySelector('.task-clima-texto')!.textContent).toBe('-2 °C · Nieve');
      expect(el.querySelector('.task-clima ion-icon')!.getAttribute('name')).toBe('snow-outline');
    });
  });
  describe('importar tareas', () => {
    const boton = () => fixture.nativeElement.querySelector('.import-button') as HTMLElement & { disabled: boolean };

    it('ofrece 5, 10 y 20, muestra el cargando y avisa con las cifras', async () => {
      service.importar.mockResolvedValue({ importadas: 8, omitidas: 2 });
      await component.importarTareas();
      expect(alertaImportar.opciones!.inputs.map(i => i.value)).toEqual([5, 10, 20]);
      expect(service.importar).toHaveBeenCalledWith(10);
      expect(cargando.present).toHaveBeenCalled();
      expect(cargando.dismiss).toHaveBeenCalled();
      expect(toastCreate).toHaveBeenCalledWith(expect.objectContaining({
        message: 'Se importaron 8 tareas (2 ya existían)', color: 'success' }));
      expect(component.importando()).toBe(false);
    });

    it('si se cancela el selector no importa nada', async () => {
      alertaImportar.resultado = { role: 'cancel' };
      await component.importarTareas();
      expect(service.importar).not.toHaveBeenCalled();
      expect(toastCreate).not.toHaveBeenCalled();
    });

    it('con el botón deshabilitado sin conexión y con el texto que lo explica', async () => {
      enLinea.set(false);
      fixture.detectChanges();
      expect(boton().hasAttribute('disabled') || boton().disabled).toBe(true);
      expect(fixture.nativeElement.textContent).toContain('Necesitas conexión para importar');
      await component.importarTareas();
      expect(service.importar).not.toHaveBeenCalled();
      enLinea.set(true);
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).not.toContain('Necesitas conexión para importar');
    });

    it.each([
      [502, 'No se pudo obtener las tareas del servicio externo. Inténtalo más tarde.'],
      [429, 'Demasiadas importaciones. Prueba de nuevo en unos minutos.'],
    ])('muestra el mensaje del error %i en un toast de error', async (status, error) => {
      service.importar.mockRejectedValue(new HttpErrorResponse({ status, error: { error } }));
      await component.importarTareas();
      expect(toastCreate).toHaveBeenCalledWith(expect.objectContaining({ message: error, color: 'danger' }));
      expect(cargando.dismiss).toHaveBeenCalled();
    });

    it('un fallo de red da un mensaje claro en español', async () => {
      service.importar.mockRejectedValue(new HttpErrorResponse({ status: 0 }));
      await component.importarTareas();
      expect(toastCreate).toHaveBeenCalledWith(expect.objectContaining({
        message: 'No se pudo conectar con el servidor. Revisa tu conexión.' }));
    });

    it('muestra la etiqueta JSONPlaceholder solo en las tareas importadas', async () => {
      service.lista.set([
        { id: '1', title: 'De la app', description: '', origen: 'app' },
        { id: '2', title: 'Importada', description: '', origen: 'jsonplaceholder' },
      ]);
      await fixture.whenStable();
      fixture.detectChanges();
      const etiquetas = fixture.nativeElement.querySelectorAll('.task-origen');
      expect(etiquetas).toHaveLength(1);
      expect(etiquetas[0].textContent).toBe('JSONPlaceholder');
      expect(etiquetas[0].closest('ion-item').textContent).toContain('Importada');
    });
  });
});
