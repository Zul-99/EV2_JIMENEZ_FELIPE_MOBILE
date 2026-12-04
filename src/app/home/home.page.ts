import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { addIcons} from 'ionicons';
import { trash, createOutline, cameraOutline, locationOutline, logOutOutline, closeCircleOutline } from 'ionicons/icons';
import { FotoTarea, Task } from '../models/task';
import { Camera, CameraDirection, CameraResultType, CameraSource } from '@capacitor/camera';
import { AuthService } from '../auth/auth.service';
import { TaskService } from '../services/task.service';
import { LocationService, Ubicacion } from '../services/location.service';
import { IonHeader, IonToolbar, IonTitle, IonContent, IonList, 
IonItem, IonLabel, IonButton, IonButtons, IonInput, IonIcon, IonNote, AlertController
 } from '@ionic/angular';

/** Sobre este error (en metros) la ubicación se marca como "aproximada" en el pie de foto. */
export const UMBRAL_APROXIMADA = 1000;

/** Formato chileno: 1.277 (miles con punto) y 2,5 (decimales con coma). */
const formatoCL = (maxDecimales: number) =>
  new Intl.NumberFormat('es-CL', { maximumFractionDigits: maxDecimales });

/** "± 8 m", "± 2,5 km", "± 1.277 km". */
export function formatearPrecision(metros: number): string {
  if (metros < 1000) return `± ${formatoCL(0).format(metros)} m`;
  const km = metros / 1000;
  return `± ${formatoCL(km < 10 ? 1 : 0).format(km)} km`;
}

export const TITULO_MAX = 60;
export const DESCRIPCION_MAX = 200;

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  imports: [IonHeader, IonToolbar, IonTitle, 
    IonContent, IonList, IonItem, IonLabel, 
    IonButton, IonButtons, IonInput, IonIcon, IonNote, FormsModule, RouterLink, DecimalPipe],
})
export class HomePage implements OnInit {
  readonly tituloMax = TITULO_MAX;
  readonly descripcionMax = DESCRIPCION_MAX;

  private taskService = inject(TaskService);
  private locationService = inject(LocationService);
  private alertController = inject(AlertController);
  private auth = inject(AuthService);
  private router = inject(Router);

  title = '';
  description = '';
  editingTaskId: string | null = null;

  /** true mientras se espera la respuesta de la API al guardar. */
  readonly guardando = signal(false);
  readonly esAdmin = this.auth.isAdmin;
  readonly nombreUsuario = computed(() => this.auth.user()?.nombre ?? '');

  constructor() {
    addIcons({ trash, createOutline, cameraOutline, locationOutline, logOutOutline, closeCircleOutline });
  }

  ngOnInit(): void {
    // Si al abrir la app no se pudo cargar el perfil (sin red), se reintenta al entrar a las tareas.
    if (this.auth.perfilPendiente()) void this.auth.cargarPerfil();
  }

  /** Último error de la API al guardar o cargar tareas. */
  get errorServidor(): string {
    return this.taskService.error();
  }

  async cerrarSesion(): Promise<void> {
    await this.auth.logout();
    await this.router.navigateByUrl('/login');
  }

  tieneUbicacion(foto: FotoTarea | null | undefined): boolean {
    return typeof foto?.latitude === 'number' && typeof foto?.longitude === 'number';
  }

  linkMapaDe(foto: FotoTarea): string {
    return `https://www.google.com/maps/search/?api=1&query=${foto.latitude},${foto.longitude}`;
  }

  get tasks() {
    return this.taskService.getAll();
  }

  /** Mensaje de error del formulario de tareas, o '' si es válido. */
  get errorTarea(): string {
    const title = this.title.trim();
    const description = this.description.trim();
    if (this.title && !title) return 'El título no puede ser solo espacios.';
    if (title.length > TITULO_MAX) return `El título admite máximo ${TITULO_MAX} caracteres.`;
    if (description.length > DESCRIPCION_MAX) return `La descripción admite máximo ${DESCRIPCION_MAX} caracteres.`;
    return '';
  }

  get puedeGuardar(): boolean {
    return !!this.title.trim() && !this.errorTarea && !this.guardando() && !this.buscandoUbicacion();
  }

  /** La foto recién tomada con su ubicación (si ya llegó), lista para adjuntarla a la tarea. */
  private fotoParaGuardar(): FotoTarea | null {
    const url = this.foto();
    if (!url) return null;
    const u = this.ubicacion();
    return u ? { url, latitude: u.latitude, longitude: u.longitude, accuracy: u.accuracy } : { url };
  }

  async addTask(): Promise<void> {
    if (!this.puedeGuardar) return;
    const title = this.title.trim();
    const description = this.description.trim();
    const nueva = this.fotoParaGuardar();

    this.guardando.set(true);
    try {
      if (this.editingTaskId === null) {
        await this.taskService.add(title, description, nueva);
      } else {
        // Sin foto nueva, la tarea conserva la que ya tenía.
        const actual = this.tasks.find(t => t.id === this.editingTaskId);
        await this.taskService.update({ id: this.editingTaskId, title, description, foto: nueva ?? actual?.foto ?? null });
      }
    } finally {
      this.guardando.set(false);
    }
    if (this.taskService.error()) return; // se conserva el formulario para reintentar
    this.cancelEdit(); // también descarta la foto y la ubicación ya guardadas
  }

  editTask(task: Task): void {
    this.editingTaskId = task.id;
    this.title = task.title;
    this.description = task.description;
  }

  cancelEdit(): void {
    this.editingTaskId = null;
    this.title = '';
    this.description = '';
    this.quitarFoto();
  }

  /**
   * Descarta la foto pendiente y su ubicación. También invalida la búsqueda de ubicación en curso
   * (fotoActual cambia y se cancela el GPS), así una ubicación que llegue tarde se ignora.
   */
  quitarFoto(): void {
    this.cancelarBusqueda();
    this.foto.set(undefined);
    this.ubicacion.set(null);
    this.mensajeDispositivo.set('');
  }

  async deleteTask(id: string) {
    const alert = await this.alertController.create({
      header: 'Borrar tarea',
      message: '¿Estás seguro que deseas borrar la tarea?',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Borrar',
          role: 'destructive',
          handler: async () => {
            await this.taskService.remove(id);
            if (this.editingTaskId === id) this.cancelEdit();
          },
        },
      ],
    });
    await alert.present();
  }

  // Foto con ubicación: al tomar una foto se le adjuntan las coordenadas
  // de donde se tomó, que se muestran como pie de foto (link a Google Maps).
  //
  // Son `signal` porque la app funciona sin zone.js: un valor normal que cambia después
  // de un `await` (cámara, GPS) no redibuja la pantalla hasta el siguiente clic.

  readonly foto = signal<string | undefined>(undefined);
  readonly ubicacion = signal<Ubicacion | null>(null);
  readonly buscandoUbicacion = signal(false);
  readonly mensajeDispositivo = signal('');

  /** Link de Google Maps (en Android abre la app de Maps si está instalada). */
  readonly linkMapa = computed(() => {
    const u = this.ubicacion();
    return u ? `https://www.google.com/maps/search/?api=1&query=${u.latitude},${u.longitude}` : '';
  });

  /** Precisión legible: "± 8 m" o "± 1.277 km". */
  readonly precisionTexto = computed(() => {
    const u = this.ubicacion();
    return u ? formatearPrecision(u.accuracy) : '';
  });

  /** true si el error es tan grande que la ubicación es solo aproximada (ej: por IP en un PC). */
  readonly esAproximada = computed(() => (this.ubicacion()?.accuracy ?? 0) > UMBRAL_APROXIMADA);

  /** Identifica la búsqueda de ubicación vigente: si cambia, los resultados de las anteriores se ignoran. */
  private fotoActual = 0;
  private busqueda: AbortController | null = null;

  /** Invalida la búsqueda en curso (si hay) y detiene el GPS. */
  private cancelarBusqueda(): void {
    this.fotoActual++;
    this.busqueda?.abort();
    this.busqueda = null;
    this.buscandoUbicacion.set(false);
  }

  async tomarFoto(): Promise<void> {
    this.mensajeDispositivo.set('');
    const ubicacionPrevia = this.ubicacion();

    // El GPS se empieza a calentar en cuanto se abre la cámara, mientras el usuario encuadra.
    const busqueda = this.adjuntarUbicacion();
    try {
      const image = await Camera.getPhoto({
        quality: 70,
        width: 800, // la foto viaja a la API como data URL: se reduce para que pese poco
        resultType: CameraResultType.DataUrl,
        // Siempre la cámara (no la galería). En el navegador abre la webcam con
        // @ionic/pwa-elements; si el equipo no tiene cámara, Capacitor ofrece elegir un archivo.
        source: CameraSource.Camera,
        direction: CameraDirection.Rear,
        webUseInput: false,
      });
      this.foto.set(image.dataUrl);
    } catch (e) {
      // Sin foto nueva: se descarta la búsqueda y se conserva lo que hubiera antes.
      this.cancelarBusqueda();
      this.ubicacion.set(ubicacionPrevia);
      void busqueda; // ya descartada: su resultado se ignora y no hay que esperarla
      const mensaje = e instanceof Error ? e.message : String((e as { message?: unknown } | null)?.message ?? e);
      if (!/cancel/i.test(mensaje)) { // cancelar la cámara no es un error
        this.mensajeDispositivo.set('Error al tomar foto, por favor intentalo nuevamente.');
      }
      return;
    }

    await busqueda;
  }

  /** Busca la ubicación actual y la asocia a la foto (en curso o recién tomada). */
  async adjuntarUbicacion(): Promise<void> {
    this.busqueda?.abort();
    const controlador = new AbortController();
    this.busqueda = controlador;
    const foto = ++this.fotoActual;
    this.ubicacion.set(null);
    this.buscandoUbicacion.set(true);

    try {
      const ubicacion = await this.locationService.obtenerMejorUbicacion(undefined, undefined, controlador.signal);
      if (foto !== this.fotoActual) return; // búsqueda descartada (otra foto, cancelación o foto quitada)
      this.ubicacion.set(ubicacion);

      if (await this.locationService.soloUbicacionAproximada()) {
        this.mensajeDispositivo.set(
          'Solo diste permiso de ubicación aproximada. Actívala como "precisa" en los ajustes de la app.');
      } else if (ubicacion.accuracy > 100) {
        this.mensajeDispositivo.set(
          'Ubicación poco precisa. Activa el GPS, sal a un lugar abierto o toma la foto de nuevo.');
      }
    } catch {
      if (foto !== this.fotoActual) return;
      this.mensajeDispositivo.set(
        'No se pudo obtener la ubicación de la foto. Revisa los permisos y el GPS.');
    } finally {
      if (foto === this.fotoActual) this.buscandoUbicacion.set(false);
    }
  }
}
