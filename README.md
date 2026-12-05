# App de Tareas (EV2 / EVU3): Ionic + Angular + Capacitor + API Express + MongoDB

Versión actual: **v3** (emuladores, modo sin conexión, seguridad y pruebas automatizadas). Historial en [CHANGELOG.md](CHANGELOG.md).

## Qué es

App de tareas para Android con cuentas de usuario. Cada persona se registra, inicia sesión y ve solo sus tareas. Una tarea puede llevar foto, ubicación GPS, dirección y clima. Funciona sin conexión: las tareas se guardan en el dispositivo y se sincronizan al volver la red. También puede importar tareas de ejemplo desde JSONPlaceholder. El rol `admin` puede ver y eliminar usuarios.

Solo se trabaja en Android (iOS no se puede compilar desde Windows).

## Arquitectura

```
App Ionic/Angular + Capacitor (raíz)  ──HTTP/JSON + Bearer JWT──▶  API Express 5 (server/)  ──Mongoose──▶  MongoDB
caché local cifrada y cola de cambios                              JWT, bcrypt, rate limit,              (local o Atlas)
                                                                   Open-Meteo y Nominatim (clima, dirección)
```

- **App**: Angular 22, Ionic 9, Capacitor 8. Paquete Android `cl.felipejimenez.tareas`.
- **API**: `server/`, Express 5, Mongoose 9, JWT HS256 de 1 hora, bcrypt de 12 rondas.

## Requisitos

- Node.js LTS (en el equipo de pruebas: 26.13) y npm.
- MongoDB local (`mongodb://127.0.0.1:27017/ev2_tareas`) o un clúster de MongoDB Atlas.
- Android Studio con SDK, JDK 21 y AVD con imagen Google Play x86_64 (ver la guía de emuladores).
- Para E2E: Appium 4 con el driver `uiautomator2` (guía, sección 4).

## 1. Instalar

```bash
npm install                 # raíz (app)
cd server && npm install    # API
```

## 2. Configurar la API

```bash
cd server
copy .env.example .env      # en Linux/macOS: cp .env.example .env
```

Define en `server/.env` (nunca lo subas al repositorio):

- `MONGODB_URI`: la cadena de MongoDB.
- `JWT_SECRET`: al menos 16 caracteres. No puede ser `CAMBIAR_ESTO`.
- `ADMIN_DEMO_PASSWORD`: contraseña del admin demo `admin@demo.cl`. Para el botón "cuenta demo" de la app en desarrollo, usa `Admin123!`.

| Variable | Obligatoria | Descripción |
|---|---|---|
| `MONGODB_URI` | Sí | Cadena de conexión. Si falta, la API no arranca. |
| `JWT_SECRET` | Sí | Mínimo 16 caracteres; `CAMBIAR_ESTO` se rechaza. |
| `ADMIN_DEMO_PASSWORD` | Sí, salvo con `NODE_ENV=production` o si el admin ya existe | Cumple la política: 8 a 72 caracteres, una mayúscula y un número. |
| `CORS_ORIGIN` | Recomendable | Orígenes separados por comas (la plantilla trae `http://localhost:4200,http://localhost,https://localhost,capacitor://localhost`). |
| `TRUST_PROXY` | No (`false`) | Número de saltos de proxy o `true`. Solo detrás de un proxy inverso. |
| `ENRIQUECER` | No (`true`) | `false` desactiva el clima (Open-Meteo) y la dirección (Nominatim). Útil sin internet. |
| `PORT` | No (`3000`) | Puerto de la API. |

## 3. Ejecutar

### API

```bash
cd server
npm run dev                 # node --watch src/index.js (npm start no recarga)
```

Comprobación: `GET http://localhost:3000/health` responde `{"ok":true}`.

### App en el navegador

```bash
npm start                   # ng serve, http://localhost:4200
```

### App en el emulador Android

El emulador ve el PC como `http://10.0.2.2:3000`. El script `build:android` usa `src/environments/environment.android.ts`, que ya apunta ahí.

```bash
npm run build:android                          # compila (configuración android) y sincroniza con Capacitor
npx cap run android --list                     # identificadores de los AVD
npx cap run android --target Pixel_6           # o el nombre de tu AVD
```

`npm run android` hace lo mismo en un paso. Para depurar con código legible y source maps usa `npm run build:android:debug`. **No uses `npm run build` para el emulador**: genera la versión de producción, con una URL de ejemplo.

### App en un celular real

`environment.android.ts` apunta a `10.0.2.2`, que solo existe dentro del emulador. Para un celular se usa el build de desarrollo, que apunta a `localhost`, y `adb reverse` lleva ese puerto del celular al PC:

1. Conecta el celular (USB o depuración inalámbrica) y ejecuta `adb reverse tcp:3000 tcp:3000`.
2. Ejecuta `npx ng build --configuration development` y luego `npx cap sync android`.
3. Ejecuta `npx cap run android --target <id del dispositivo>` (el id sale de `adb devices`).

## 4. Pruebas

| Qué | Comando | Cantidad |
|---|---|---|
| Pruebas de la app (Jest + jest-preset-angular) | `npm test` (raíz) | 134 pruebas, 10 suites |
| Pruebas de la API (Jest + Supertest + MongoDB en memoria) | `npm test` (en `server/`) | 109 pruebas, 4 suites |
| E2E en emuladores (Appium + UiAutomator2 + WebdriverIO, Jest) | `npm run test:e2e` (un emulador ya encendido y la API arriba) | 6 casos por AVD |
| Matriz E2E en 4 AVD (API 30, 33, 35 y 37) | `npm run e2e:matriz` (PowerShell, un emulador a la vez) | 6/6 en cada AVD |
| Lint de la app | `npm run lint` | |

- La primera vez que corren las pruebas de la API, `mongodb-memory-server` descarga `mongod`.
- `npm run e2e:matriz` arranca cada AVD, instala el APK debug, ejecuta la suite y guarda los resultados en `docs/evidencia/e2e/`. Requiere Appium arriba o lo arranca solo, y la API en `http://localhost:3000`. La contraseña del admin se lee de `ADMIN_DEMO_PASSWORD` y no se imprime.
- La cámara del emulador se usa en modo `emulated`, no `virtualscene`, porque con `virtualscene` la foto no se completaba en este equipo.

## 5. Seguridad (resumen)

- Contraseñas con bcrypt (12 rondas). JWT HS256 de 1 hora; el middleware consulta la BD en cada petición (usuario borrado, rol al día).
- Token y caché en Android Keystore (`@aparajita/capacitor-secure-storage`), con migración desde Preferences.
- Límites de intentos en login, registro e importación. Helmet con CSP, `sanitizeFilter` y `strictQuery` en Mongoose.
- Tráfico HTTP en claro solo hacia `10.0.2.2` y `localhost` (`network_security_config.xml`). Producción: HTTPS.
- Auditoría: OWASP ZAP, MobSF y pentest manual. Detalle en `docs/evidencia/seguridad/`.

## 6. Mapa de la evidencia

| Carpeta o archivo | Contenido |
|---|---|
| [docs/guia-entorno-emuladores.md](docs/guia-entorno-emuladores.md) | Preparación de emuladores, Appium, Docker y problemas frecuentes. |
| `docs/evidencia/emuladores/` | Capturas por API (33, 35, 37) y clima y dirección (F3). |
| `docs/evidencia/depuracion/` | Bugs B1 a B3 y B6 (WebView, imagen x86, gfxstream, barra de estado API 37). |
| `docs/evidencia/e2e/` | Resultados por AVD (`.txt` consola, `.xml` JUnit), `resumen.txt` y capturas de cada caso. |
| `docs/evidencia/rendimiento/` | Mediciones antes y después (Pixel 6 y Pixel 4): `b7-r1.md`, `rendimiento.md`, `rendimiento-pixel4.md`. |
| `docs/evidencia/seguridad/` | `hallazgos.md`, `pentest-manual.md`, `zap/`, `mobsf/`, `openapi.yaml`. |
| `docs/evidencia/accesibilidad/` | `contraste.md` (WCAG 2.x) y capturas antes y después de la paleta. |
| [docs/informe/EVU3_JIMENEZ_FELIPE.md](docs/informe/EVU3_JIMENEZ_FELIPE.md) | Informe de la EVU3 (versión para convertir a Word). |

## 7. Limitaciones conocidas

- Sin conexión no se puede iniciar sesión la primera vez.
- Al cerrar sesión se pierden los cambios pendientes de sincronizar.
- Una foto de tarea creada sin conexión se pierde si se cierra la app antes de subirla.
- El JWT no se puede revocar antes de 1 hora (el borrado de la cuenta sí corta el acceso de inmediato).
- En la versión web no hay cifrado real del almacenamiento local.
- No hay despliegue de la API: `environment.prod.ts` tiene un placeholder.
- Las mediciones de rendimiento son de emuladores, no de un dispositivo físico de forma sistemática.

## 8. Estructura

```
server/          API (src/, test/, .env.example)
src/             app Angular (app/, environments/)
e2e/             pruebas E2E con Appium (specs/, support/)
scripts/         e2e-matriz.ps1 (matriz de emuladores) y medición de rendimiento
android/         proyecto Android (Capacitor)
docs/            guía, evidencia e informe
```
