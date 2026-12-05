# Changelog

Historial de versiones del proyecto. La descripción actual está en [README.md](README.md).

---

## v3: EVU3 (emuladores, offline, seguridad y pruebas)

### Añadido

- **Emuladores en cuatro versiones de Android**: Pixel 4 (API 30), Pixel 6 (API 33), Pixel 8 Pro (API 35) y Medium Phone (API 37), con imagen x86_64. Guía de preparación en `docs/guia-entorno-emuladores.md`.
- **Pruebas E2E con Appium 4** (UiAutomator2 + WebdriverIO desde Jest) en `e2e/`: 6 casos por emulador (login y logout, tarea con GPS, foto con cámara, permiso denegado, sin conexión con sincronización, importación). Matriz con `npm run e2e:matriz`. Resultado: 6/6 en los cuatro AVD.
- **Enriquecimiento de tareas** (F3): al crear una tarea, la API consulta el clima de Open-Meteo y la dirección de Nominatim en paralelo, con timeout de 3 s. Es de mejor esfuerzo: si un servicio no responde, la tarea se guarda igual. Variable `ENRIQUECER` para desactivarlo.
- **Modo sin conexión** (F4): caché local por usuario, cifrada, y cola de cambios con reintentos. Cada alta lleva un `clientId` para que reintentar no duplique. La app sincroniza cada 30 s, al reanudar y al volver la red. `GET /tasks?since=<ISO>` devuelve los cambios desde una fecha, con borrado lógico.
- **Importar tareas de ejemplo** (F5): `POST /tasks/import` trae tareas de JSONPlaceholder (`/todos`), hasta 20 por vez y sin duplicados.
- **Almacenamiento cifrado** (F6): token y caché en Android Keystore con `@aparajita/capacitor-secure-storage`, con migración automática desde Preferences.
- **Auditoría de seguridad** (F7): escaneo activo con OWASP ZAP, análisis estático con MobSF y pentest manual con curl. Reportes en `docs/evidencia/seguridad/`.
- **Paleta nueva con contraste WCAG AA** (F8): los textos cumplen 4,5:1 y los componentes de interfaz 3:1. Medición en `docs/evidencia/accesibilidad/contraste.md`.

### Cambiado

- **Pruebas con Jest** (F1): Jest 30 reemplaza a Vitest. La app usa jest-preset-angular 17 y la API usa Jest con soporte ESM. Cifras actuales: 134 pruebas en la app (10 suites), 109 en la API (4 suites) y 6 E2E por emulador.
- **Helmet con CSP** y `sanitizeFilter` y `strictQuery` en Mongoose (F6).
- **Límites de intentos** también en registro e importación (F6).
- **`network_security_config.xml`**: HTTP en claro solo hacia `10.0.2.2` y `localhost`. Se quitó `cleartext: true` de `capacitor.config.ts`.
- **Build `android` optimizado** (F9): minificado, sin source maps y con hash en los nombres. La versión con depuración queda en `npm run build:android:debug`.
- **Arranque sin bloqueo** (F9): `AuthService.restore()` ya no espera `GET /auth/me` antes de mostrar la pantalla. Si el token ya no sirve, el interceptor lleva al login.
- **Barra de estado** (B6): estilo `DARK` con `insetsHandling: 'native'` y fondo oscuro de la ventana.
- **Rutas inexistentes** responden JSON 404 `{"error":"Ruta no encontrada"}` en vez de la página HTML de Express (hallazgo ZAP).
- **Login con objeto en el correo** (`{"$gt": ""}`) responde 400 y no 401 (prueba de seguridad).

### Corregido

- **B1, pantalla oscura en API 30**: `??=` no lo soporta el WebView 83. Se actualizó Android System WebView a la versión 139.
- **B2, WebView no se instalaba en API 30**: el AVD usaba una imagen x86 de 32 bits. Se cambió a la imagen x86_64.
- **B3, cierres del emulador**: errores de gfxstream (`glFenceSync`, `Failed to create EGL fence sync`). Se usa `hw.gpu.mode=swiftshader_indirect` y 3 GB de RAM.
- **B4, clima y ubicación ausentes**: la API corría con código anterior. Se usa `npm run dev` (`node --watch`) y se reinstala la app.
- **B5, JWT visible en Logcat**: Capacitor imprimía el token. Se fijó `loggingBehavior: 'none'` y se guarda cifrado. Logcat ya no registra el token.
- **B6, barra de estado ilegible en API 37**: la hora y los iconos seguían el tema claro del sistema sobre fondo oscuro.
- **B7/R1, arranque lento y APK inflado**: el build optimizado reduce la web dentro del APK 83 % (8,96 a 1,51 MiB) y quita los source maps. El arranque mejora sobre todo al no bloquear la primera pantalla con `/auth/me`.

### Limitaciones conocidas

- Sin conexión no se puede iniciar sesión la primera vez.
- Al cerrar sesión se pierden los cambios pendientes de sincronizar.
- Una foto de tarea creada sin conexión se pierde si la app se cierra antes de subirla.
- El JWT no se puede revocar antes de 1 hora.
- En la versión web no hay cifrado real del almacenamiento local.
- Las pruebas E2E y las mediciones de rendimiento son de emuladores. El celular real no tiene suite automatizada.

---

## v2: cuentas, sesiones seguras y base de datos

### Añadido

- **Cuentas de usuario**: pantalla inicial "Bienvenido" (`/login`), registro (`/register`) e inicio de sesión.
- **Roles** `user` y `admin`. El registro público siempre crea `user`. El admin puede ver la pantalla **Usuarios** (`/users`).
- **API REST** en `server/` con Express 5 y MongoDB (Mongoose): colecciones `users` y `tasks`. Cada tarea pertenece a un usuario.
- **Contraseñas con bcrypt** (12 rondas) y **sesión con JWT** (HS256, expira en 1 hora, payload `sub` y `rol`).
- **Middleware de autenticación que consulta la BD** en cada petición: usuario borrado responde 401 y el rol se toma de la BD, así que un cambio de rol surte efecto de inmediato.
- **Política de contraseña** (8 a 72 caracteres, una mayúscula, un número), aplicada en la app y en la API.
- **Validaciones en el servidor** con límites explícitos: nombre 2 a 50, correo hasta 100, título 60, descripción 200, foto hasta 2.000.000 caracteres (PNG, JPEG o WebP), latitud, longitud y precisión con rangos, y cuerpo JSON hasta 3 MB.
- **Límites de intentos (rate limit)**: login y registro con limitadores separados, ventana de 15 minutos. En login solo cuentan los intentos fallidos.
- **Variable `TRUST_PROXY`** para usar la IP real del cliente detrás de un proxy inverso.
- **Admin de demostración** (`admin@demo.cl`), creado por `server/src/seed.js` si no existe y no estamos en `NODE_ENV=production`. Botón "cuenta demo" en la app de desarrollo.
- **Foto y ubicación guardadas en la tarea** dentro de MongoDB.
- **Sesión en el dispositivo**: token guardado con `@capacitor/preferences`, interceptor `Authorization: Bearer`, y restauración de la sesión al abrir la app.
- **Pruebas**: 29 pruebas en la API (`server/test/api.test.js`) y 71 en la app (incluye las pruebas de auth, login, registro, usuarios, tareas y GPS).

### Cambiado

- `TaskService` y `UserService` usan `HttpClient` contra la API en lugar de `localStorage`.
- `capacitor.config.ts`: `appId` pasa a `cl.felipejimenez.tareas` y `appName` a `EV2_JIMENEZ_FELIPE`.
- CORS limitado a los orígenes de `CORS_ORIGIN`.
- El login responde un mensaje genérico ("Credenciales inválidas") para no revelar si el correo existe.
- Los errores inesperados responden 500 sin detalles internos.

### Arreglos y ajustes

- **GPS en paralelo con la cámara**: la búsqueda de ubicación empieza al abrir la cámara, para que el GPS se caliente mientras se encuadra.
- **Búsqueda de ubicación**: `watchPosition` con alta precisión, se detiene al llegar a 20 m o a los 15 segundos, y se queda con la lectura más precisa.
- **Respaldo de baja precisión** (`getCurrentPosition`, `maximumAge` 20 s) solo si no llegó ninguna lectura y el error no fue de permiso.
- **Cancelar la cámara** no muestra error y descarta la búsqueda de ubicación en curso.
- **Botón "Quitar foto"**. **Cancelar edición** descarta también la foto y la ubicación pendientes.
- **Registro con correo repetido** responde 409, también cuando dos registros llegan a la vez (error 11000 del índice único).
- **Sesión al abrir la app**: si `/auth/me` responde 401, se cierra la sesión. Si falla por red o por 5xx, la sesión se mantiene con perfil pendiente y se reintenta al entrar a la pantalla de tareas.
- **Login**: solo cuentan los intentos fallidos para el límite de intentos.
- **Seguridad de la configuración**: la API rechaza `JWT_SECRET` vacío, con el valor de ejemplo `CAMBIAR_ESTO`, o de menos de 16 caracteres. El seed rechaza una `ADMIN_DEMO_PASSWORD` vacía, de ejemplo o que no cumpla la política.
- **Android**: `android:allowBackup="false"` en `AndroidManifest.xml`.

### Limitaciones conocidas

- GPS con cámara en paralelo y cancelación nativa: probados solo con tests unitarios (mocks), no en dispositivo real.
- La detección de cancelación depende de que el plugin de cámara incluya "cancel" en el mensaje del error.
- El JWT no se puede revocar antes de que expire (1 hora). El borrado de la cuenta sí corta el acceso de inmediato.
- El token se guarda en Preferences sin cifrar.
- La foto viaja como data URL dentro del documento de la tarea.
- Si `ADMIN_DEMO_PASSWORD` cambia después de crear el admin, el admin conserva la contraseña anterior.

---

## v1: tareas en el dispositivo (sin base de datos)

Primera versión funcional. Todo se guardaba en el navegador o dispositivo, sin servidor ni cuentas.

### Qué tenía

- Lista de tareas con título y descripción: agregar, editar y borrar (con confirmación). Validaciones de título (no solo espacios, máximo 60) y descripción (máximo 200).
- Foto con la cámara trasera y coordenadas GPS adjuntas como pie de foto con enlace a Google Maps. La ubicación se buscaba con `watchPosition` y se elegía la lectura más precisa.
- Pantalla de **gestión de usuarios** (`/users`) con nombre y correo, validaciones de formulario reactivo y correo sin repetir. Sin autenticación: solo administraba una lista.
- Servicios con `signal`, persistencia en `localStorage` y pruebas con Vitest (incluían una prueba de "recarga" con `localStorage`).

### Persistencia con `localStorage` (obsoleto en v2)

- `TaskService` leía al crearse las tareas guardadas con `loadFromStorage('tasks')` y un `effect` las volvía a guardar con `saveToStorage` cada vez que cambiaba el signal.
- `UserService` hacía lo mismo con la clave `users`. El `id` del siguiente usuario continuaba desde el mayor id guardado.
- Si `localStorage` no estaba disponible o el JSON estaba dañado, la app arrancaba con la lista vacía.
- Limitación: los datos vivían solo en ese navegador o dispositivo, no se compartían entre usuarios ni equipos, y se perdían al limpiar los datos del navegador o de la app.

### "Base de datos pendiente" (resuelto en v2)

La evaluación pedía integrar una base de datos, y en v1 no quedó implementada. La propuesta era cambiar `TaskService` y `UserService` para que hablaran con un backend o con SQLite (`@capacitor-community/sqlite`), sin tocar las páginas. En v2 se implementó con una API Express y MongoDB, y los servicios usan `HttpClient`.

### Preguntas de evaluación de v1 (obsoletas)

Algunas respuestas de v1 ya no valen: "¿Por qué no se pierden las tareas al recargar?" (respondía con `localStorage`), "¿`localStorage` es una base de datos?" y "¿Cómo se valida un correo repetido?" (respondía con un validador que consultaba `UserService` local). Hoy las tareas y usuarios viven en MongoDB y el correo repetido se rechaza en la API con 409.
