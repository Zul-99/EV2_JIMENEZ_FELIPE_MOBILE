import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

/** Agrega `Authorization: Bearer <token>` a las peticiones a la API y cierra la sesión si responde 401. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!req.url.startsWith(environment.apiUrl)) return next(req);

  const token = auth.token();
  const peticion = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
  return next(peticion).pipe(
    catchError((error: unknown) => {
      // Un 401 en login/registro es "credenciales inválidas", no una sesión vencida.
      const esAcceso = /\/auth\/(login|register)$/.test(req.url);
      if (error instanceof HttpErrorResponse && error.status === 401 && !esAcceso && auth.isLoggedIn()) {
        void auth.logout().then(() => router.navigateByUrl('/login'));
      }
      return throwError(() => error);
    }),
  );
};
