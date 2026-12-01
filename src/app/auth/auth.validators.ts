import { AbstractControl, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';

/** Exige algo@dominio.ext (Validators.email solo acepta también "a@b", sin dominio). */
export const EMAIL_CON_DOMINIO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const NOMBRE_MAX = 50;
export const EMAIL_MAX = 100;

/** Política de contraseña (igual que en la API): 8+ caracteres, una mayúscula y un número. */
export const passwordPolicy: ValidatorFn[] = [
  Validators.required,
  Validators.minLength(8),
  Validators.maxLength(72),
  Validators.pattern(/[A-Z]/),
  Validators.pattern(/\d/),
];

/** Marca error `noCoincide` en el grupo si `confirmacion` es distinta de `password`. */
export const passwordsIguales: ValidatorFn = (group: AbstractControl): ValidationErrors | null => {
  const password = group.get('password')?.value;
  const confirmacion = group.get('confirmacion')?.value;
  return password === confirmacion ? null : { noCoincide: true };
};

/** Mensaje del primer requisito de contraseña que falla ('' si cumple todos). */
export function errorPassword(control: AbstractControl): string {
  const e = control.errors;
  if (!e) return '';
  if (e['required']) return 'La contraseña es obligatoria.';
  if (e['minlength']) return 'Debe tener al menos 8 caracteres.';
  if (e['maxlength']) return 'Admite máximo 72 caracteres.';
  if (e['pattern']?.requiredPattern === String(/[A-Z]/)) return 'Debe incluir una mayúscula.';
  if (e['pattern']) return 'Debe incluir un número.';
  return '';
}
