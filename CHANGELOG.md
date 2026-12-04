# Changelog

Historial de versiones del proyecto. La descripción actual está en [README.md](README.md).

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
