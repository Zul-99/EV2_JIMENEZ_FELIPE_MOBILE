import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { mensajeDeError } from '../auth/auth.errors';
import { User } from '../models/user';

const URL = `${environment.apiUrl}/users`;

/** Usuarios registrados (solo el administrador puede consultarlos y eliminarlos; la API lo verifica). */
@Injectable({ providedIn: 'root' })
export class UserService {
  private readonly http = inject(HttpClient);

  private readonly users = signal<User[]>([]);
  readonly error = signal('');

  getAll(): readonly User[] {
    return this.users();
  }

  async load(): Promise<void> {
    await this.ejecutar(async () => this.users.set(await firstValueFrom(this.http.get<User[]>(URL))));
  }

  async remove(id: string): Promise<void> {
    await this.ejecutar(async () => {
      await firstValueFrom(this.http.delete<void>(`${URL}/${id}`));
      this.users.update(users => users.filter(user => user.id !== id));
    });
  }

  private async ejecutar(operacion: () => Promise<void>): Promise<void> {
    this.error.set('');
    try {
      await operacion();
    } catch (e) {
      this.error.set(mensajeDeError(e));
    }
  }
}
