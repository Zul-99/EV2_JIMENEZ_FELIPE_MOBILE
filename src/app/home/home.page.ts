import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { addIcons} from 'ionicons';
import { trash, createOutline, cloudUploadOutline, imageOutline, cameraOutline, locationOutline, logOutOutline, closeCircleOutline, cloudDownloadOutline,
  sunnyOutline, partlySunnyOutline, cloudyOutline, cloudOutline, rainyOutline, snowOutline, thunderstormOutline } from 'ionicons/icons';
import { ClimaTarea, FotoTarea, PRIORIDADES, Prioridad, Task, UbicacionTarea, iconoClima } from '../models/task';
import { Camera, CameraDirection, CameraResultType, CameraSource } from '@capacitor/camera';
import { mensajeDeError } from '../auth/auth.errors';
import { AuthService } from '../auth/auth.service';
import { TaskService, nuevoClientId } from '../services/task.service';
import { LocationService, Ubicacion } from '../services/location.service';
import { ConnectivityService } from '../services/connectivity.service';
import { IonHeader, IonToolbar, IonTitle, IonContent, IonList, 
IonItem, IonLabel, IonBadge, IonButton, IonButtons, IonInput, IonIcon, IonNote, IonSelect, IonSelectOption, IonToggle, AlertController, LoadingController, ToastController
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

/** Opciones del selector de importación. */
export const CANTIDADES_IMPORTAR = [5, 10, 20];
export const TITULO_MAX = 60;
export const DESCRIPCION_MAX = 200;
/** Espera máxima (ms) a la ubicación de la tarea al pulsar "Agregar", si el GPS aún no responde. */
export const ESPERA_UBICACION_TAREA = 8000;
/**
 * Una lectura de GPS ya terminada más vieja que esto (ms) se descarta y se busca de nuevo antes de usarla:
 * si el usuario se movió, la tarea no debe quedar con el lugar anterior.
 */
export const UBICACION_TAREA_MAX_EDAD = 20000;

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  imports: [IonHeader, IonToolbar, IonTitle, 
    IonContent, IonList, IonItem, IonLabel, IonBadge, 
    IonButton, IonButtons, IonInput, IonIcon, IonNote, IonSelect, IonSelectOption, IonToggle, FormsModule, RouterLink, DecimalPipe],
})
export class HomePage implements OnInit, OnDestroy {
  readonly tituloMax = TITULO_MAX;
  readonly descripcionMax = DESCRIPCION_MAX;

  private taskService = inject(TaskService);
  private locationService = inject(LocationService);
  private alertController = inject(AlertController);
  private loadingController = inject(LoadingController);
  private toastController = inject(ToastController);
  private auth = inject(AuthService);
  readonly enLinea = inject(ConnectivityService).enLinea;
  private router = inject(Router);

  title = '';
  description = '';
  editingTaskId: string | null = null;
  prioridad: Prioridad = 'media';
  readonly prioridades = PRIORIDADES;

  /** Aviso no bloqueante cuando la tarea se guardó (o se guardará) sin ubicación. */
  readonly avisoUbicacionTarea = signal('');
  /** true mientras el GPS de la tarea sigue calentando. */
  readonly buscandoGpsTarea = signal(false);
  /** `lecturaEn` es la hora en que terminó la lectura (undefined mientras la búsqueda sigue en curso). */
  private gpsTarea: { promesa: Promise<UbicacionTarea | null>; lecturaEn?: number; cancelar: AbortController } | null = null;

  /** true mientras se espera la respuesta de la API al guardar. */
  readonly guardando = signal(false);
  readonly esAdmin = this.auth.isAdmin;
  readonly nombreUsuario = computed(() => this.auth.user()?.nombre ?? '');

  constructor() {
    addIcons({ trash, createOutline, cloudUploadOutline, imageOutline, cameraOutline, locationOutline, logOutOutline, closeCircleOutline, cloudDownloadOutline,
      sunnyOutline, partlySunnyOutline, cloudyOutline, cloudOutline, rainyOutline, snowOutline, thunderstormOutline });
  }

  ngOnInit(): void {
    // Si al abrir la app no se pudo cargar el perfil (sin red), se reintenta al entrar a las tareas.
    if (this.auth.perfilPendiente()) void this.auth.cargarPerfil();
    void this.calentarGps();
  }

  /** Al volver a esta pantalla (Ionic reutiliza la página) se vuelve a calentar el GPS si hace falta. */
  ionViewWillEnter(): void {
    void this.calentarGps();
  }

  ngOnDestroy(): void {
    this.gpsTarea?.cancelar.abort();
  }

  /**
   * Empieza a buscar la ubicación de la tarea nueva (reutiliza LocationService). Si ya hay una búsqueda
   * en curso o una lectura reciente no hace nada; `forzar` descarta lo anterior y empieza de nuevo.
   * Nunca rechaza: devuelve null (y deja un aviso) si no hay permiso o lectura.
   */
  calentarGps(forzar = false): Promise<UbicacionTarea | null> {
    const actual = this.gpsTarea;
    const vigente = actual && (actual.lecturaEn === undefined || Date.now() - actual.lecturaEn < UBICACION_TAREA_MAX_EDAD);
    if (actual && !forzar && vigente) return actual.promesa;
    actual?.cancelar.abort();

    const cancelar = new AbortController();
    const promesa = (async (): Promise<UbicacionTarea | null> => {
      this.buscandoGpsTarea.set(true);
      try {
        const u = await this.locationService.obtenerMejorUbicacion(undefined, undefined, cancelar.signal);
        if (this.gpsTarea?.cancelar === cancelar) this.avisoUbicacionTarea.set('');
        return { latitude: u.latitude, longitude: u.longitude, accuracy: u.accuracy };
      } catch {
        if (!cancelar.signal.aborted && this.gpsTarea?.cancelar === cancelar) {
          this.avisoUbicacionTarea.set(
            'No se pudo obtener la ubicación: la tarea se guardará sin ella. Revisa los permisos y el GPS.');
        }
        return null;
      } finally {
        if (this.gpsTarea?.cancelar === cancelar) {
          this.buscandoGpsTarea.set(false);
          this.gpsTarea.lecturaEn = Date.now(); // también si falló: se reintenta pasado el margen
        }
      }
    })();
    this.gpsTarea = { promesa, cancelar };
    return promesa;
  }

  /** Mejor lectura disponible para la tarea nueva: espera la búsqueda en curso, como máximo unos segundos. */
  private async ubicacionParaTarea(): Promise<UbicacionTarea | null> {
    let temporizador: ReturnType<typeof setTimeout> | undefined;
    const limite = new Promise<null>(resolve => (temporizador = setTimeout(() => resolve(null), ESPERA_UBICACION_TAREA)));
    try {
      const u = await Promise.race([this.calentarGps(), limite]);
      if (!u && !this.avisoUbicacionTarea()) {
        this.avisoUbicacionTarea.set('La ubicación tardó demasiado: la tarea se guardó sin ella.');
      }
      return u;
    } finally {
      clearTimeout(temporizador);
    }
  }

  /** Último error de la API al guardar o cargar tareas. */
  get errorServidor(): string {
    return this.taskService.error();
  }

  /** Aviso de cambios que la API rechazó y se descartaron. */
  get avisoSync(): string {
    return this.taskService.aviso();
  }

  cerrarAvisoSync(): void {
    this.taskService.cerrarAviso();
  }

  /** true si la tarea tiene cambios que todavía no se suben a la API. */
  esPendiente(task: Task): boolean {
    return this.taskService.esPendiente(task);
  }

  /** true mientras se importan tareas de la API externa. */
  readonly importando = signal(false);

  /** Pregunta cuántas tareas importar (5/10/20) y las importa; al terminar avisa con un toast. */
  async importarTareas(): Promise<void> {
    if (!this.enLinea() || this.importando()) return;
    const alerta = await this.alertController.create({
      header: 'Importar tareas',
      message: 'Se traerán tareas de ejemplo desde JSONPlaceholder. ¿Cuántas?',
      inputs: CANTIDADES_IMPORTAR.map(n => ({ type: 'radio' as const, label: `${n} tareas`, value: n, checked: n === 10 })),
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Importar', role: 'confirm' },
      ],
    });
    await alerta.present();
    const { role, data } = await alerta.onDidDismiss<{ values?: number }>();
    const limite = Number(data?.values);
    if (role !== 'confirm' || !CANTIDADES_IMPORTAR.includes(limite)) return;
    await this.ejecutarImportacion(limite);
  }

  private async ejecutarImportacion(limite: number): Promise<void> {
    this.importando.set(true);
    const cargando = await this.loadingController.create({ message: 'Importando tareas…' });
    await cargando.present();
    let mensaje: string;
    let color: 'success' | 'danger' = 'success';
    try {
      const r = await this.taskService.importar(limite);
      mensaje = r.importadas === 1
        ? `Se importó 1 tarea (${r.omitidas} ya ${r.omitidas === 1 ? 'existía' : 'existían'})`
        : `Se importaron ${r.importadas} tareas (${r.omitidas} ya ${r.omitidas === 1 ? 'existía' : 'existían'})`;
    } catch (e) {
      color = 'danger';
      mensaje = mensajeDeError(e, 'No se pudo importar las tareas.');
    } finally {
      this.importando.set(false);
      await cargando.dismiss();
    }
    const toast = await this.toastController.create({ message: mensaje, color, duration: 3500, position: 'bottom' });
    await toast.present();
  }

  async cerrarSesion(): Promise<void> {
    await this.auth.logout();
    await this.router.navigateByUrl('/login');
  }

  readonly iconoClima = iconoClima;

  /** «18 °C · Nublado» */
  textoClima(c: ClimaTarea): string {
    return `${Math.round(c.temperatura)} °C · ${c.descripcion}`;
  }

  tieneUbicacion(lugar: { latitude?: number; longitude?: number } | null | undefined): boolean {
    return typeof lugar?.latitude === 'number' && typeof lugar?.longitude === 'number';
  }

  linkMapaDe(lugar: { latitude?: number; longitude?: number }): string {
    return `https://www.google.com/maps/search/?api=1&query=${lugar.latitude},${lugar.longitude}`;
  }

  /** "± 8 m" para la ubicación de una tarea ('' si no hay precisión). */
  precisionDe(lugar: { accuracy?: number } | null | undefined): string {
    return typeof lugar?.accuracy === 'number' ? formatearPrecision(lugar.accuracy) : '';
  }

  esAproximadaDe(lugar: { accuracy?: number } | null | undefined): boolean {
    return (lugar?.accuracy ?? 0) > UMBRAL_APROXIMADA;
  }

  async alternarCompletada(task: Task): Promise<void> {
    await this.taskService.update({ ...task, completada: !task.completada });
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
    const creando = this.editingTaskId === null;
    try {
      if (creando) {
        const ubicacion = await this.ubicacionParaTarea();
        await this.taskService.add(title, description, nueva, {
          ubicacion, prioridad: this.prioridad, clientId: nuevoClientId() });
      } else {
        // Sin foto nueva, la tarea conserva la que ya tenía. La ubicación original no se toca.
        const actual = this.tasks.find(t => t.id === this.editingTaskId);
        await this.taskService.update({
          ...actual, id: this.editingTaskId!, title, description, foto: nueva ?? actual?.foto,
          prioridad: this.prioridad });
      }
    } finally {
      this.guardando.set(false);
    }
    // La tarea ya quedó guardada en el dispositivo (y en la cola si no hay red): el formulario se limpia siempre.
    this.cancelEdit(); // también descarta la foto y la ubicación ya guardadas
    if (creando) void this.calentarGps(true); // la siguiente tarea es en otro momento (y quizá otro lugar)
  }

  editTask(task: Task): void {
    this.editingTaskId = task.id;
    this.title = task.title;
    this.description = task.description;
    this.prioridad = task.prioridad ?? 'media';
  }

  cancelEdit(): void {
    this.editingTaskId = null;
    this.title = '';
    this.description = '';
    this.prioridad = 'media';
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
