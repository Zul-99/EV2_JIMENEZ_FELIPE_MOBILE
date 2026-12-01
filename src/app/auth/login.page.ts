import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonButton, IonContent, IonInput, IonItem, IonList, IonNote, IonSpinner } from '@ionic/angular';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';
import { mensajeDeError } from './auth.errors';

/** Pantalla inicial ("Bienvenido"): iniciar sesión o ir a crear un usuario. */
@Component({
  selector: 'app-login',
  templateUrl: 'login.page.html',
  styleUrls: ['auth.page.scss'],
  imports: [ReactiveFormsModule, RouterLink, IonButton, IonContent, IonInput, IonItem, IonList, IonNote, IonSpinner],
})
export class LoginPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly cuentaDemo = environment.mostrarCuentaDemo ? environment.demoAdmin : null;
  readonly enviando = signal(false);
  readonly error = signal('');

  readonly form = this.formBuilder.nonNullable.group({
    email: ['', [Validators.required]],
    password: ['', [Validators.required]],
  });

  /** Rellena el formulario con la cuenta de administrador de demostración. */
  usarCuentaDemo(): void {
    if (this.cuentaDemo) this.form.setValue({ email: this.cuentaDemo.email, password: this.cuentaDemo.password });
  }

  async entrar(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { email, password } = this.form.getRawValue();
    this.error.set('');
    this.enviando.set(true);
    try {
      await this.auth.login(email.trim(), password);
      await this.router.navigateByUrl('/home');
    } catch (e) {
      this.error.set(mensajeDeError(e, 'No se pudo iniciar sesión.'));
    } finally {
      this.enviando.set(false);
    }
  }
}
