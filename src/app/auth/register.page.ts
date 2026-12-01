import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonButton, IonContent, IonInput, IonItem, IonList, IonNote, IonSpinner } from '@ionic/angular';
import { AuthService } from './auth.service';
import { mensajeDeError } from './auth.errors';
import {
  EMAIL_CON_DOMINIO, EMAIL_MAX, NOMBRE_MAX, errorPassword, passwordPolicy, passwordsIguales,
} from './auth.validators';

/** "Crear usuario": registro con nombre, correo y contraseña (con confirmación). */
@Component({
  selector: 'app-register',
  templateUrl: 'register.page.html',
  styleUrls: ['auth.page.scss'],
  imports: [ReactiveFormsModule, RouterLink, IonButton, IonContent, IonInput, IonItem, IonList, IonNote, IonSpinner],
})
export class RegisterPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly nombreMax = NOMBRE_MAX;
  readonly emailMax = EMAIL_MAX;
  readonly enviando = signal(false);
  readonly error = signal('');
  readonly errorPassword = errorPassword;

  readonly form = this.formBuilder.nonNullable.group({
    nombre: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(NOMBRE_MAX)]],
    email: ['', [Validators.required, Validators.email, Validators.pattern(EMAIL_CON_DOMINIO), Validators.maxLength(EMAIL_MAX)]],
    password: ['', passwordPolicy],
    confirmacion: ['', [Validators.required]],
  }, { validators: passwordsIguales });

  async registrar(): Promise<void> {
    const value = this.form.getRawValue();
    this.form.patchValue({ nombre: value.nombre.trim(), email: value.email.trim() });
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { nombre, email, password } = this.form.getRawValue();
    this.error.set('');
    this.enviando.set(true);
    try {
      await this.auth.register(nombre, email, password);
      await this.router.navigateByUrl('/home');
    } catch (e) {
      this.error.set(mensajeDeError(e, 'No se pudo crear el usuario.'));
    } finally {
      this.enviando.set(false);
    }
  }
}
