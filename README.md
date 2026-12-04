# App de Tareas (EV2): Ionic + Angular + API Express + MongoDB

Versión actual: **v2**. El historial de cambios está en [CHANGELOG.md](CHANGELOG.md).

App de lista de tareas con cuentas de usuario. Cada persona se registra, inicia sesión y ve solo sus tareas. Las tareas pueden llevar una foto tomada con la cámara del dispositivo y la ubicación GPS de donde se tomó. Existe un rol `admin` que, además, puede ver y eliminar usuarios.

---

## 1. Arquitectura

```
┌──────────────────────────────┐   HTTP/JSON, Bearer JWT   ┌────────────────────────────┐   Mongoose   ┌──────────────┐
│ App Ionic/Angular (raíz)     │ ────────────────────────▶ │ API Express 5 (server/)    │ ───────────▶ │ MongoDB      │
│ Capacitor 8 (Android)        │                           │ JWT + bcrypt + rate limit  │              │ (Atlas/local)│
└──────────────────────────────┘                           └────────────────────────────┘              └──────────────┘
```

### Frontend (raíz del proyecto)

- **Angular 22** con componentes standalone y **signals**; **Ionic 9**; **Capacitor 8** para Android.
- Rutas (`src/app/app.routes.ts`): `/login`, `/register`, `/home` (tareas), `/users` (solo admin). `''` y cualquier otra ruta redirigen a `/login`.
- Guards (`src/app/auth/auth.guards.ts`): `authGuard` (requiere sesión), `adminGuard` (requiere rol admin), `guestGuard` (login y registro; si ya hay sesión, va a `/home`).
  Los guards solo ocultan pantallas. La autorización real está en la API.
- `src/main.ts` registra `HttpClient` con `authInterceptor`, que agrega el header `Authorization: Bearer <token>` a las peticiones a `apiUrl`.
- Servicios: `AuthService` (sesión y token), `TaskService` y `UserService` (llaman a la API), `LocationService` (GPS).

### Backend (`server/`)

| Archivo | Responsabilidad |
|---|---|
| `src/index.js` | Arranque: lee `.env`, conecta a MongoDB, crea el admin demo y levanta Express. |
| `src/app.js` | Rutas, CORS, límites de intentos (rate limit) y manejo de errores. |
| `src/auth.js` | Firma de JWT, middleware `auth` (verifica token y usuario en BD) y `soloAdmin`. |
| `src/validation.js` | Reglas de validación de registro, tareas y foto (las que valen: la app también valida, pero se puede saltar). |
| `src/models.js` | Esquemas de Mongoose (`users`, `tasks`) y formas públicas que se devuelven al cliente. |
| `src/seed.js` | Crea el admin de demostración si no existe. |
| `test/api.test.js` | Pruebas de la API (Vitest + Supertest + MongoDB en memoria). |

---

## 2. Seguridad y roles

- **Contraseñas**: se guardan como hash con **bcrypt, 12 rondas**. El campo `passwordHash` tiene `select: false`, así que no sale en las consultas normales.
- **Sesión**: **JWT firmado con HS256**, que expira en **1 hora**. El payload solo lleva `sub` (id del usuario) y `rol`. La verificación acepta solo HS256.
- **Comprobación en cada petición**: el middleware `auth` busca al usuario en la BD. Si ya no existe, responde 401. El rol se toma de la BD y no del token, así que:
  - un usuario borrado pierde el acceso al instante, aunque su token siga vigente;
  - un cambio de rol surte efecto de inmediato, sin volver a iniciar sesión (un admin degradado recibe 403 en las rutas de admin).
- **Roles**:

  | Rol | Puede |
  |---|---|
  | `user` | Crear, ver, editar y borrar **sus propias** tareas. |
  | `admin` | Todo lo anterior, más listar usuarios y eliminar cuentas (`GET /users`, `DELETE /users/:id`). |

  El registro público siempre crea `user`. Si el cliente envía un campo `rol`, se ignora.
- **Aislamiento de tareas**: el `userId` sale siempre del token, nunca del cuerpo de la petición. Si pides, editas o borras una tarea ajena, la API responde 404 (no revela que existe).
- **Mensajes genéricos**: el login responde "Credenciales inválidas" tanto si el correo no existe como si la contraseña está mal.
- **Errores**: los errores inesperados responden 500 con un mensaje genérico, sin detalles internos.
- **CORS**: solo permite los orígenes de `CORS_ORIGIN`.
- **Sin cierre de sesión en el servidor**: no hay lista de revocación. Cerrar sesión borra el token del dispositivo; una copia del token sigue siendo válida hasta que expire (máximo 1 hora), salvo que la cuenta se borre.

---

## 3. Requisitos

- **Node.js** (el proyecto no declara una versión mínima en `package.json`; se recomienda la LTS actual).
- **npm**.
- **MongoDB**: un clúster gratuito M0 de MongoDB Atlas, o una instancia local.
- Para Android: **Android Studio** y un emulador o un dispositivo con depuración USB.
- La primera vez que corren las pruebas de la API, `mongodb-memory-server` descarga un binario de `mongod`.

---

## 4. Instalación y configuración

### 4.1 Dependencias

```bash
# En la raíz del proyecto (la app)
npm install

# En server/ (la API)
cd server
npm install
```

### 4.2 Variables de entorno de la API

Copia la plantilla y completa los valores. El archivo `.env` nunca debe subirse al repositorio (`server/.gitignore` lo excluye).

```bash
cd server
cp .env.example .env        # en Windows: copy .env.example .env
```

Valores a definir en `server/.env`:

- **`MONGODB_URI`**: cadena de conexión de Atlas o de tu MongoDB local (la plantilla trae `mongodb://127.0.0.1:27017/ev2_tareas`).
- **`JWT_SECRET`**: tu propio secreto, de **al menos 16 caracteres**. La plantilla trae `CAMBIAR_ESTO`, y la API **rechaza** ese valor (y cualquier valor que empiece por `CAMBIAR_ESTO`). Un secreto largo y aleatorio se puede generar con:
  ```bash
  node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
  ```
- **`ADMIN_DEMO_PASSWORD`**: contraseña del admin de demostración (`admin@demo.cl`). Debe cumplir la política de contraseñas (8 a 72 caracteres, al menos una mayúscula y un número). Para que funcione el botón **"cuenta demo"** de la app en desarrollo, debe ser **`Admin123!`**, la misma que trae `src/environments/environment.ts`.

Comportamiento del admin demo:

- Se crea al arrancar la API **solo si no existe** `admin@demo.cl` en la BD y `NODE_ENV` no es `production`. Con `NODE_ENV=production` no se crea.
- Si el admin ya existe, el seed **no lo recrea ni actualiza**. Si cambias `ADMIN_DEMO_PASSWORD` después, el admin conserva la contraseña anterior.
- Si falta `ADMIN_DEMO_PASSWORD`, tiene el valor de ejemplo o no cumple la política, y el admin todavía no existe, la API **no arranca** con un error claro.

### 4.3 Tabla de variables de entorno (`server/.env`)

| Variable | Obligatoria | Por defecto | Descripción |
|---|---|---|---|
| `PORT` | No | `3000` | Puerto en el que escucha Express. |
| `MONGODB_URI` | **Sí** | (ninguno) | Cadena de conexión de MongoDB. Si falta, la API no arranca. |
| `JWT_SECRET` | **Sí** | (ninguno) | Secreto para firmar los JWT. Mínimo 16 caracteres; `CAMBIAR_ESTO` no se acepta. |
| `ADMIN_DEMO_PASSWORD` | Sí, salvo con `NODE_ENV=production` o si el admin ya existe | (ninguno) | Contraseña de `admin@demo.cl`. Debe cumplir la política de contraseñas. |
| `CORS_ORIGIN` | Recomendable | vacío (ningún origen permitido) | Orígenes permitidos, separados por comas. La plantilla trae `http://localhost:4200,http://localhost,https://localhost,capacitor://localhost`. |
| `TRUST_PROXY` | No | `false` | Ver nota de abajo. |
| `NODE_ENV` | No | (no definido) | Si vale `production`, no se crea el admin demo. |

**`TRUST_PROXY`** controla si Express confía en la cabecera `X-Forwarded-For` para saber la IP real del cliente (lo usa el límite de intentos):

- `false` (por defecto), vacío: no confía en el proxy.
- `true`: confía en todos los saltos de la cabecera `X-Forwarded-For` (no lo uses si la API está expuesta directamente a internet, porque cualquiera podría falsear la IP).
- Un número, por ejemplo `1`: número de saltos de proxy de confianza. Úsalo si hay un **proxy inverso** delante de la API (Nginx, Render, Railway, etc.).
- Si no lo activas detrás de un proxy, el límite de intentos verá la IP del proxy y no la del cliente: todos los usuarios compartirían el mismo cupo.

### 4.4 Configuración de la app

| Archivo | Cuándo se usa | Contenido relevante |
|---|---|---|
| `src/environments/environment.ts` | `npm start` (`ng serve`, configuración `development`) | `apiUrl: 'http://localhost:3000'` (valor actual); `mostrarCuentaDemo: true`; `demoAdmin` con `admin@demo.cl` / `Admin123!`. |
| `src/environments/environment.prod.ts` | `npm run build` (configuración `production`, la que usa `angular.json` por defecto) | `apiUrl: 'https://tu-api.example.com'`, que es un **placeholder** y hay que cambiarlo por la URL HTTPS de tu despliegue. No se modificó. `mostrarCuentaDemo: false`. |

Notas:

- En `environment.ts`, el valor actual de `apiUrl` es `http://localhost:3000`. El comentario del propio archivo indica que en el **emulador de Android** hay que usar `http://10.0.2.2:3000`, porque `localhost` dentro del emulador apunta al propio emulador. Ese cambio hay que hacerlo a mano.
- `angular.json` define `build` con `defaultConfiguration: "production"` y un `fileReplacements` que cambia `environment.ts` por `environment.prod.ts`. Por eso, un `npm run build` a secas usa el placeholder de producción.

---

## 5. Ejecutar en desarrollo

### 5.1 API

```bash
cd server
npm start        # node src/index.js
# o, con recarga automática:
npm run dev      # node --watch src/index.js
```

Al arrancar debe aparecer `API escuchando en http://localhost:3000`. La primera vez también aparece `Admin de demostración creado: admin@demo.cl`.

Comprobación rápida: `GET http://localhost:3000/health` responde `{"ok":true}`.

### 5.2 App en el navegador

```bash
# En la raíz del proyecto
npm start        # ng serve, http://localhost:4200
```

Se abre la pantalla **"Bienvenido"** (`/login`). Con `mostrarCuentaDemo: true`, el botón de cuenta demo rellena el formulario con `admin@demo.cl` / `Admin123!`.

En el navegador de un PC no hay GPS: la ubicación sale del Wi-Fi o de la IP, así que puede tener cientos de metros de error o incluso más (la app lo marca como "aproximada" si supera 1 km).

---

## 6. Probar en Android

Capacitor usa `http://localhost` como origen dentro de la app, por eso `CORS_ORIGIN` incluye `http://localhost` y `capacitor://localhost` en la plantilla.

### 6.1 Configuración de Capacitor (`capacitor.config.ts`)

- `appId`: `cl.felipejimenez.tareas`; `appName`: `EV2_JIMENEZ_FELIPE`; `webDir`: `www`.
- Bloque `server` con **`cleartext: true`** y **`androidScheme: 'http'`**. Solo sirven para desarrollo: permiten que la WebView hable con una API local por HTTP (sin TLS). El propio archivo indica que, en producción, la API debe ir por HTTPS y que estas dos líneas se pueden quitar.

### 6.2 Emulador

1. En `src/environments/environment.ts`, pon `apiUrl: 'http://10.0.2.2:3000'`.
2. Arranca la API (`cd server && npm start`).
3. Genera el build con la configuración de desarrollo, para que se use `environment.ts` y no el placeholder de producción:
   ```bash
   npx ng build --configuration development
   npx cap sync android
   npx cap open android     # ejecutar desde Android Studio
   ```
   Esto se deduce de `angular.json`; no lo he probado en un emulador real.

### 6.3 Dispositivo físico

1. PC y celular deben estar en la **misma red Wi-Fi**.
2. Averigua la IP LAN del PC (en Windows, `ipconfig`; busca la IPv4 del adaptador Wi-Fi o Ethernet).
3. Permite el puerto 3000 de entrada en el firewall de Windows (red privada). Sin esto, el celular no llega a la API.
4. Pon en `environment.ts`: `apiUrl: 'http://<IP_LAN_DEL_PC>:3000'` (por ejemplo `http://192.168.1.20:3000`, valor ilustrativo).
5. Revisa que `CORS_ORIGIN` incluya `http://localhost` (ya viene así en la plantilla).
6. Compila, sincroniza y ejecuta como en el emulador (`npx ng build --configuration development`, `npx cap sync android`, `npx cap open android`).

Antes de publicar:

- Despliega la API en un servicio con HTTPS (Render, Railway, etc.), con MongoDB Atlas y `NODE_ENV=production`.
- Cambia `apiUrl` en `environment.prod.ts` por esa URL HTTPS.
- Quita `cleartext` y `androidScheme` de `capacitor.config.ts`.
- Define `CORS_ORIGIN` con los orígenes reales y `TRUST_PROXY` si hay proxy.

### 6.4 Android: permisos y copias de seguridad

- `android/app/src/main/AndroidManifest.xml` declara `INTERNET`, `ACCESS_FINE_LOCATION` y `ACCESS_COARSE_LOCATION`.
- `android:allowBackup="false"` impide que Android incluya los datos de la app (entre ellos el token) en las copias de seguridad del sistema.

---

## 7. Funcionalidades

### 7.1 Cuentas y sesión

- **Registro** (`/register`): nombre, correo y contraseña. Tras registrarse, la sesión queda iniciada.
- **Inicio de sesión** (`/login`).
- **Token**: se guarda con `@capacitor/preferences` (clave `token`). Preferences no cifra el valor; es una limitación conocida.
- **Al abrir la app** (`AuthService.restore()`):
  - Si el token guardado ya venció según su campo `exp`, se borra y se muestra el login.
  - Si sigue vigente, se pide `GET /auth/me`:
    - **401** (token rechazado o usuario borrado): se cierra la sesión.
    - **Error de red o 5xx**: la sesión se mantiene con `perfilPendiente = true`. La pantalla de tareas reintenta `GET /auth/me` al entrar.
- **Respuesta 401 en cualquier otra petición** (con sesión iniciada): el interceptor cierra la sesión y lleva a `/login`. En login y registro, un 401 significa credenciales incorrectas y no cierra nada.
- **Cerrar sesión**: botón en la pantalla de tareas. Borra el token del dispositivo.

### 7.2 Tareas (`/home`)

- **Título**: obligatorio, máximo 60 caracteres (sin contar espacios sobrantes; no puede ser solo espacios).
- **Descripción**: opcional, máximo 200 caracteres.
- **Agregar**, **editar** (el botón cambia a "Guardar cambios"; "Cancelar edición" sale del modo edición) y **borrar** (pide confirmación).
- Si la API falla al guardar o cargar, se muestra el error y el formulario se conserva para reintentar.
- Al editar sin tomar una foto nueva, la tarea conserva su foto.

### 7.3 Foto con ubicación

La ubicación se adjunta a la foto. No hay un botón aparte.

1. **Al pulsar la cámara** (`tomarFoto()`), la app **empieza a buscar la ubicación en paralelo** con la apertura de la cámara, para que el GPS se caliente mientras se encuadra.
   - La cámara es la trasera, siempre (`CameraSource.Camera`, no la galería). Calidad 70 y ancho máximo 800 px, como data URL.
2. **Búsqueda de ubicación** (`LocationService.obtenerMejorUbicacion()`):
   - `watchPosition` con `enableHighAccuracy: true`, `maximumAge: 0` y tiempo máximo de **15 segundos**.
   - Se queda con la lectura de **menor precisión** (`coords.accuracy`). Se detiene al llegar a **20 m o menos**, o al cumplirse los 15 segundos, y luego llama a `clearWatch`.
   - Los errores de "tiempo agotado" o "posición no disponible" no cortan la búsqueda. Solo el **permiso denegado** la corta.
   - **Respaldo de baja precisión**: solo si no llegó **ninguna** lectura y el error no fue de permiso. Usa `getCurrentPosition` con `enableHighAccuracy: false`, `maximumAge: 20000` y `timeout: 10000`.
3. **Pie de foto**: muestra las coordenadas como enlace a Google Maps (en Android abre la app de Maps si está instalada), la precisión (`± 8 m`, `± 2,5 km`) y "(aproximada)" si el error supera 1 km.
4. **Avisos**:
   - Si Android 12+ solo dio permiso de ubicación **aproximada**, se avisa que la active como precisa.
   - Si la precisión es peor que **100 m**, se avisa que active el GPS o salga a un lugar abierto.
5. **Cancelar la cámara**: no se muestra ningún error. La búsqueda en curso se descarta y su resultado se ignora.
   - Cualquier otro fallo de la cámara muestra "Error al tomar foto, por favor intentalo nuevamente."
   - La detección de cancelación se basa en que el mensaje del error contenga "cancel" (ver sección 10).
6. **Quitar foto**: botón que descarta la foto pendiente y su ubicación. **Cancelar edición** también descarta la foto y la ubicación pendientes.
7. **Guardar**: no se puede guardar mientras se busca la ubicación. La foto se envía como `{ url, latitude, longitude, accuracy }`. Si la ubicación no llegó (o falló), se envía solo `{ url }`.

### 7.4 Usuarios (`/users`, solo admin)

- El botón **Usuarios** de la pantalla de tareas aparece solo si el rol del token es `admin`. La ruta tiene `adminGuard`, pero la protección real es `GET /users`, que responde 403 a un usuario normal.
- La pantalla lista los usuarios registrados con el número de tareas de cada uno, y permite eliminar una cuenta tras confirmar. No ofrece borrar la cuenta en uso. Eliminar una cuenta borra también sus tareas.
- No hay alta de usuarios desde esta pantalla: las cuentas se crean con el registro.

---

## 8. API REST

Base: `http://localhost:3000` (o la URL de tu despliegue). Las rutas privadas requieren el header `Authorization: Bearer <token>`.

Formato de errores: `{ "error": "mensaje" }`.

| Método y ruta | Acceso | Códigos de respuesta | Descripción |
|---|---|---|---|
| `GET /health` | Público | 200 | Comprobación de estado: `{ "ok": true }`. |
| `POST /auth/register` | Público (límite de registro) | **201** `{ token, user }`, **400** validación, **409** correo ya registrado, **429** | Crea un usuario con rol `user` y devuelve un JWT. |
| `POST /auth/login` | Público (límite de login) | **200** `{ token, user }`, **401** credenciales inválidas, **429** | Inicia sesión. El 401 es genérico (no revela si el correo existe). |
| `GET /auth/me` | Token | **200** `{ id, nombre, email, rol }`, **401** | Datos del usuario del token. |
| `GET /tasks` | Token | **200** (array), **401** | Solo las tareas del usuario del token, por fecha de creación. |
| `POST /tasks` | Token | **201** tarea, **400** validación, **401** | Crea una tarea. `userId` sale del token. |
| `PUT /tasks/:id` | Token (dueño) | **200** tarea, **400** validación, **404** no existe / id mal formado / tarea ajena, **401** | Reemplaza título, descripción y foto. **Si no envías `foto`, la tarea queda sin foto.** |
| `DELETE /tasks/:id` | Token (dueño) | **204**, **404** no existe / id mal formado / tarea ajena, **401** | Borra una tarea. |
| `GET /users` | Solo admin | **200** (array), **401**, **403** | Lista usuarios con `tareas` (cantidad). No incluye el hash. |
| `DELETE /users/:id` | Solo admin | **204**, **400** intento de borrar la propia cuenta, **404** no existe / id mal formado, **401**, **403** | Borra el usuario y todas sus tareas. |

Notas:

- **401** en rutas privadas significa token ausente, mal firmado, vencido o usuario inexistente (borrado). El mensaje es el mismo en todos los casos.
- **403** significa que el token es válido pero el rol no es `admin`.
- En `PUT /tasks/:id`, la validación del cuerpo se comprueba antes que el id: un cuerpo inválido responde 400 aunque el id no exista.
- Errores globales: **400** `JSON inválido.` si el cuerpo no es JSON válido; **413** `La petición es demasiado grande.` si supera 3 MB; **500** `Error interno del servidor` para el resto.

Forma de una tarea (`publicTask`):

```json
{ "id": "...", "title": "Comprar pan", "description": "", "foto": { "url": "data:image/jpeg;base64,...", "latitude": -33.45, "longitude": -70.66, "accuracy": 12 } }
```

`foto` es `null` si la tarea no tiene foto. Los campos de ubicación pueden faltar si la foto se guardó sin GPS.

Ejemplo de inicio de sesión:

```bash
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@demo.cl","password":"<ADMIN_DEMO_PASSWORD>"}'
```

### 8.1 Límites de validación

Los valores vienen de `server/src/validation.js` y `server/src/models.js`. La app aplica las mismas reglas en el formulario, pero la API es la que vale.

| Campo | Regla |
|---|---|
| Nombre | Entre **2 y 50** caracteres después de quitar espacios sobrantes (`NOMBRE_MAX = 50`). |
| Correo | Formato `algo@dominio.ext` (exige dominio). Máximo **100** caracteres (`EMAIL_MAX`). Se guarda en minúsculas y sin espacios. |
| Contraseña | Entre **8 y 72** caracteres (72 es el límite de bcrypt), al menos **una mayúscula** y **un número**. |
| Título | Obligatorio tras quitar espacios; máximo **60** (`TITULO_MAX`). |
| Descripción | Opcional; máximo **200** (`DESCRIPCION_MAX`). |
| Foto | Data URL `data:image/png`, `jpeg` o `webp` en base64. Máximo **2.000.000** caracteres (`FOTO_MAX`, ~1,5 MB de imagen). |
| Latitud | Número entre **-90 y 90** (opcional). |
| Longitud | Número entre **-180 y 180** (opcional). |
| Precisión (`accuracy`) | Número entre **0 y 100.000** metros (`ACCURACY_MAX`). |
| Cuerpo JSON | Máximo **3 MB** (`express.json({ limit: '3mb' })`). |

El esquema de Mongoose repite los límites de nombre (50), correo (100), título (60) y descripción (200).

### 8.2 Límite de intentos (rate limit)

- Ventana de **15 minutos**, por dirección IP.
- **Login**: **10** intentos **fallidos** por ventana. Los inicios de sesión correctos no cuentan (`skipSuccessfulRequests`), así que entrar bien repetidamente no gasta cupo.
- **Registro**: **10** peticiones por ventana (cuentan todas, también las exitosas). Tiene un límite propio: registrarse no gasta el cupo de login.
- Al superarlo responde **429** con `{ "error": "Demasiados intentos. Prueba de nuevo en unos minutos." }` y cabeceras `RateLimit`.
- El contador está en memoria (el almacén por defecto de `express-rate-limit`): no se comparte entre procesos y se reinicia al reiniciar la API.
- Detrás de un proxy, configura `TRUST_PROXY` (sección 4.3) para que el límite use la IP real del cliente.

---

## 9. Comandos

### 9.1 Raíz (app)

| Comando | Qué hace |
|---|---|
| `npm install` | Instala las dependencias. |
| `npm start` | `ng serve`: app en `http://localhost:4200` (configuración `development`). |
| `npm run build` | Build de producción en `www/` (usa `environment.prod.ts`). |
| `npm run watch` | Build de desarrollo en modo watch, en `www/`. |
| `npm test` | `ng test` (modo interactivo). |
| `npx ng test --watch=false` | Ejecuta las pruebas una vez y termina. **71 pruebas** en 8 archivos `*.spec.ts`. |
| `npm run lint` | `ng lint` sobre `src/**/*.ts` y `src/**/*.html` (configuración en `eslint.config.js`). |
| `npx cap sync android` | Copia `www/` y los plugins al proyecto Android. Hay que repetirlo después de cada build. |
| `npx cap open android` | Abre el proyecto en Android Studio. |

### 9.2 `server/` (API)

| Comando | Qué hace |
|---|---|
| `npm install` | Instala las dependencias. |
| `npm start` | `node src/index.js`. |
| `npm run dev` | Igual, con recarga automática (`node --watch`). |
| `npm test` | `vitest run`. **29 pruebas** en `test/api.test.js`, con MongoDB en memoria. |

---

## 10. Limitaciones conocidas y lo no verificado

- **GPS + cámara en paralelo y cancelación nativa**: solo están probados con tests unitarios (con GPS y cámara simulados). **No se han probado en un dispositivo Android real.**
- **Detección de cancelación de la cámara**: depende de que el plugin de cámara lance un error con la palabra "cancel" en el mensaje. Si una versión del plugin usa otro texto, cancelar mostraría un mensaje de error.
- **Sin revocación de sesiones**: el JWT dura 1 hora y no se puede invalidar antes. El borrado de una cuenta sí corta el acceso de inmediato, porque el middleware consulta la BD.
- **Token sin cifrar** en `@capacitor/preferences`.
- **Fotos dentro del documento de la tarea** (data URL en MongoDB). Cada foto pesa hasta ~2 MB en base64 y un documento de MongoDB admite como máximo 16 MB. Para muchas fotos, conviene un almacenamiento de archivos.
- **Secreto JWT sin validación al arrancar**: `index.js` no comprueba `JWT_SECRET`. Si falta o es inválido, la API arranca igual; el error aparece en el primer login o registro (500) y, en rutas privadas, como 401.
- **Admin demo existente**: si cambias `ADMIN_DEMO_PASSWORD` después de crear el admin, no se actualiza (sección 4.2).
- **CORS vacío**: si `CORS_ORIGIN` no se define, la API no permite ningún origen (`cors({ origin: [] })`), y el navegador bloquea las peticiones.
- **Sin recuperación de contraseña, ni cambio de contraseña o de nombre**: no hay endpoints para eso.
- **Sin despliegue**: la API no está desplegada. `environment.prod.ts` contiene un placeholder.
- **Cifras de pruebas**: los conteos (71 y 29) se obtuvieron contando las pruebas en el código, no ejecutándolas. Confirma con `npx ng test --watch=false` y `npm test` en `server/`.
- **Versión de Node**: no está declarada en `package.json`.

---

## 11. Estructura de carpetas

```
server/
├── src/
│   ├── index.js          arranque (MongoDB, seed, Express)
│   ├── app.js            rutas, CORS, rate limit, errores
│   ├── auth.js           JWT y middleware auth / soloAdmin
│   ├── validation.js     reglas de validación
│   ├── models.js         esquemas Mongoose (users, tasks)
│   └── seed.js           admin de demostración
├── test/api.test.js
├── .env.example          plantilla de variables (no subir .env)
└── package.json
src/
├── main.ts               providers: HttpClient + authInterceptor, Ionic, router
├── environments/         environment.ts (dev), environment.prod.ts (producción)
└── app/
    ├── app.routes.ts
    ├── auth/             login, registro, auth.service, auth.interceptor, auth.guards, validadores, errores
    ├── home/             pantalla de tareas (foto y ubicación)
    ├── users/            pantalla de usuarios (admin)
    ├── services/         task.service.ts, user.service.ts, location.service.ts
    └── models/           task.ts, user.ts
android/                  proyecto Android (Capacitor)
capacitor.config.ts       appId, webDir, configuración de servidor de desarrollo
angular.json              configuraciones build/serve/test/lint
```

---

## 12. Preguntas de evaluación

- **¿Cómo se guardan las contraseñas?** Con bcrypt (12 rondas). Nunca se guardan en texto plano, y el hash no sale en las consultas (`select: false`).
- **¿Qué contiene el JWT y cuánto dura?** `sub` (id) y `rol`, firmado con HS256 usando `JWT_SECRET`. Expira en 1 hora.
- **¿Por qué el middleware consulta la BD si el token ya está firmado?** Para que un usuario borrado pierda el acceso al instante y para que el rol se tome de la BD. Así un cambio de rol surte efecto sin volver a iniciar sesión.
- **¿Puede un usuario ver o borrar las tareas de otro?** No. Las consultas filtran por el `userId` del token. Una tarea ajena responde 404.
- **¿Puede alguien registrarse como admin enviando `rol: "admin"`?** No. El registro siempre crea `user` y el campo se ignora.
- **¿Cuándo 401 y cuándo 403?** 401: no hay token válido o el usuario ya no existe. 403: el token es válido pero el rol no es admin.
- **¿Por qué 409 en un correo repetido?** Es un conflicto con un recurso existente. Si dos registros llegan a la vez, el índice único de MongoDB (error 11000) también devuelve 409.
- **¿Cómo se frena la fuerza bruta?** Con un límite de 10 intentos fallidos de login por IP cada 15 minutos. El registro tiene su propio límite.
- **¿Por qué validar en la API si la app ya valida?** Porque cualquier cliente puede saltarse la app. La API es la única barrera real.
- **¿Por qué `watchPosition` y no `getCurrentPosition`?** La primera lectura suele venir de Wi-Fi o de antenas, con cientos de metros de error. Escuchando varias lecturas se elige la más precisa, y se detiene al llegar a 20 m o a los 15 segundos.
- **¿Qué pasa si el usuario cancela la cámara?** No se muestra error, la búsqueda de ubicación se descarta y la foto anterior se conserva.
- **¿Dónde se guardan las tareas?** En la colección `tasks` de MongoDB, con un índice en `userId`.
- **¿Cómo sobrevive la sesión al cerrar la app?** El token queda en Preferences. Al abrir la app se valida con `GET /auth/me`.
- **¿Por qué `allowBackup="false"`?** Para que Android no copie los datos de la app, incluido el token, en las copias de seguridad del sistema.

---

## 13. Historial

Los cambios de cada versión están en [CHANGELOG.md](CHANGELOG.md). La versión 1 (tareas con `localStorage`, sin base de datos) quedó documentada allí.
