import { Component, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonAvatar, IonButton, IonButtons, IonContent, IonHeader, IonIcon,
  IonItem, IonLabel, IonList, IonNote, IonTitle, IonToolbar, AlertController,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { trash } from 'ionicons/icons';
import { AuthService } from '../auth/auth.service';
import { UserService } from '../services/user.service';

/** Pantalla exclusiva del administrador: usuarios registrados, sus tareas y borrado de cuentas. */
@Component({
  selector: 'app-users',
  templateUrl: 'users.page.html',
  styleUrls: ['users.page.scss'],
  imports: [RouterLink, IonAvatar, IonButton, IonButtons, IonContent, IonHeader, IonIcon,
    IonItem, IonLabel, IonList, IonNote, IonTitle, IonToolbar],
})
export class UsersPage implements OnInit {
  private readonly userService = inject(UserService);
  private readonly auth = inject(AuthService);
  private readonly alertController = inject(AlertController);

  constructor() {
    addIcons({ trash });
  }

  ngOnInit(): void {
    void this.userService.load();
  }

  get users() {
    return this.userService.getAll();
  }

  get error() {
    return this.userService.error();
  }

  /** La cuenta con la que se inició sesión no se puede eliminar (la API también lo impide). */
  esCuentaActual(id: string): boolean {
    return this.auth.user()?.id === id;
  }

  /** Iniciales para el avatar: "Ana Pérez" -> "AP", "Ana" -> "A". */
  initials(nombre: string): string {
    return nombre
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(parte => parte[0].toUpperCase())
      .join('');
  }

  async deleteUser(id: string): Promise<void> {
    const alert = await this.alertController.create({
      header: 'Borrar usuario',
      message: '¿Estás seguro que deseas borrar este usuario? También se borrarán sus tareas.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Borrar',
          role: 'destructive',
          handler: () => { void this.userService.remove(id); },
        },
      ],
    });
    await alert.present();
  }
}
