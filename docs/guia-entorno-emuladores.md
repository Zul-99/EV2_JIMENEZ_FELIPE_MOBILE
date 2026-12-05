# Guía de entorno de emuladores Android (F0 - EVU3)

**Proyecto:** EV2_JIMENEZ_FELIPE_MOBILE (Ionic 9 + Angular 22 + Capacitor 8.5.3)
**Paquete Android:** `cl.felipejimenez.tareas`
**Equipo:** Windows 11 Pro
**Versiones verificadas en fuentes oficiales el 2026-12-04** (ver sección 9).

Esta guía prepara el equipo para probar la app en varios emuladores Android (API 30, 33, 35 y 37) y deja listas las herramientas de F7 (Appium, ZAP, MobSF). Los comandos son para PowerShell.

> Convenciones: cada bloque de código contiene un solo comando. Las rutas de ejemplo usan el usuario `Zulan`; si tu ruta es distinta, cámbiala. Después de cambiar variables de entorno, **cierra todas las ventanas de PowerShell y ábrelas de nuevo**, porque las ventanas abiertas conservan el entorno anterior.

---

## 0. Estado de partida (ya verificado)

| Componente | Estado |
|---|---|
| Node.js | 26.13 |
| JDK | Eclipse Temurin 21 |
| Android Studio + SDK | Instalado, SDK en `%LOCALAPPDATA%\Android\Sdk` |
| AVD existente | `Medium_Phone_API_37.0` (system image API 37) |
| `ANDROID_HOME` | No definida |
| `adb` en PATH | No |
| Appium | No instalado |
| Docker Desktop | Instalado |

Ruta del SDK que usaremos en toda la guía:

```powershell
C:\Users\Zulan\AppData\Local\Android\Sdk
```

Comprobación de partida (debe devolver la ruta de Android Studio, no vacío, si ya lo tienes instalado):

```powershell
Test-Path "C:\Users\Zulan\AppData\Local\Android\Sdk"
```

Resultado esperado: `True`.

---

## 1. Instalar imágenes del sistema y herramientas en el SDK Manager

### 1.1 Abrir el SDK Manager

1. Abre Android Studio.
2. Ve a **More Actions > SDK Manager** (en la pantalla de inicio) o **File > Settings > Languages & Frameworks > Android SDK** (si ya hay un proyecto abierto).
3. Marca **Show Package Details** (esquina inferior derecha). Así aparecen las variantes y versiones exactas.

### 1.2 Pestaña "SDK Platforms": imágenes del sistema x86_64 con Google Play

Marca, dentro de cada versión, la línea **Google Play Intel x86_64 Atom System Image** (en la vista de detalles puede aparecer como `Google Play Intel x86_64 Atom System Image`):

| Android | API | Imagen a marcar |
|---|---|---|
| Android 11 (R) | 30 | Google Play Intel x86_64 Atom System Image |
| Android 13 (Tiramisu) | 33 | Google Play Intel x86_64 Atom System Image |
| Android 15 | 35 | Google Play Intel x86_64 Atom System Image |

Pulsa **Apply**, acepta las licencias y espera a que termine la descarga.

### 1.3 Pestaña "SDK Tools": emulador y platform-tools

Marca (con **Show Package Details** activo, revisa que la versión sea la más reciente disponible):

- **Android Emulator**
- **Android SDK Platform-Tools**
- **Android SDK Command-line Tools (latest)** (recomendado; aporta `sdkmanager`)

Pulsa **Apply**.

### 1.4 Verificar

Lista las imágenes instaladas (cada versión debe mostrar la carpeta `google_apis_playstore\x86_64`):

```powershell
Get-ChildItem "C:\Users\Zulan\AppData\Local\Android\Sdk\system-images" -Recurse -Depth 2 -Directory
```

Resultado esperado: entradas `android-30`, `android-33` y `android-35`, cada una con `google_apis_playstore\x86_64`, además de `android-37.0` (la existente).

Versión instalada del emulador:

```powershell
Get-Content "C:\Users\Zulan\AppData\Local\Android\Sdk\emulator\source.properties"
```

Resultado esperado: una línea `Pkg.Revision=...`.

Versión de platform-tools:

```powershell
Get-Content "C:\Users\Zulan\AppData\Local\Android\Sdk\platform-tools\source.properties"
```

Resultado esperado: una línea `Pkg.Revision=...`.

> Si la carpeta `google_apis_playstore` no aparece para alguna versión, la imagen no se descargó. Repite el paso 1.2 solo para esa versión.

---

## 2. Crear los 3 AVD (y conocer el 4º)

### 2.1 Abrir el Device Manager

En Android Studio: **More Actions > Virtual Device Manager** (o el icono de teléfono con Android en la barra lateral, o **Tools > Device Manager**).

### 2.2 Crear cada AVD

Repite para cada fila de la tabla:

| Nombre sugerido | Dispositivo | Imagen (API) | Cámara trasera | Cámara frontal | RAM |
|---|---|---|---|---|---|
| `Pixel_4` | Pixel 4 | Android 11 (API 30), **Google Play** x86_64 | VirtualScene | Emulated | 3072 MB (ver B3) |
| `Pixel_6` | Pixel 6 | Android 13 (API 33), **Google APIs** x86_64 (se usó esta; Google Play también sirve) | VirtualScene | Emulated | 2048 MB |
| `Pixel_8_Pro` | Pixel 8 Pro | Android 15 (API 35), **Google Play** x86_64 | VirtualScene | Emulated | 2048 MB |

> En este PC la cámara VirtualScene se congela; las pruebas E2E arrancan el emulador con `-camera-back emulated` (lo hace `scripts/e2e-matriz.ps1`).

Pasos para cada uno:

1. **Create Virtual Device**.
2. Elige el hardware (**Pixel 4**, **Pixel 6** o **Pixel 8 Pro**) y pulsa **Next**.
3. En la pestaña de sistema, selecciona la imagen de la tabla (si no aparece en *Recommended*, usa la pestaña **x86 Images** u **Other Images**). Debe ser la variante **Google Play** y arquitectura **x86_64**. Pulsa **Next**.
4. Escribe el nombre de la tabla en **AVD Name**.
5. Pulsa **Show Advanced Settings**:
   - **Camera > Back**: `VirtualScene`.
   - **Camera > Front**: `Emulated`.
   - **Memory and Storage > RAM**: 2048 MB (suficiente para la app; sube si el emulador se queda corto).
   - **Emulated Performance > Graphics**: `Automatic` (o `Hardware - GLES 2.0` si Automatic falla).
6. Pulsa **Finish**.

### 2.3 Escenario opcional: el AVD existente (API 37)

El AVD `Medium_Phone_API_37.0` ya existe. Úsalo como **4.º escenario opcional**; no es obligatorio para la EVU3.

### 2.4 Consejo de rendimiento

- **Ejecuta un solo emulador a la vez.** Cada AVD reserva su RAM; dos emuladores juntos suelen hacer lento todo el equipo.
- Cierra un emulador (ventana o *Power off* en AVD Manager) antes de abrir el siguiente.

### 2.5 Verificar

En Android Studio, el Device Manager debe listar los 3 AVD nuevos más `Medium_Phone_API_37.0`.

Después del paso 3 (cuando funcione `emulator`), verifica con:

```powershell
emulator -list-avds
```

Resultado esperado: los 4 nombres (3 nuevos y `Medium_Phone_API_37.0`).

Verificar la cámara guardada en un AVD (cambia el nombre de la carpeta por el de tu AVD):

```powershell
Select-String -Path "C:\Users\Zulan\.android\avd\Pixel_8_Pro.avd\config.ini" -Pattern "camera"
```

Resultado esperado: líneas con `hw.camera.back=virtualscene` y `hw.camera.front=emulated`.

---

## 3. Variables de entorno y PATH

Las variables se definen a nivel **usuario** (no hace falta ser administrador).

### 3.1 Comprobar el estado actual

```powershell
$env:ANDROID_HOME
```

Resultado esperado hoy: vacío.

### 3.2 Definir ANDROID_HOME

```powershell
[Environment]::SetEnvironmentVariable("ANDROID_HOME", "C:\Users\Zulan\AppData\Local\Android\Sdk", "User")
```

### 3.3 Definir ANDROID_SDK_ROOT

Google marca `ANDROID_SDK_ROOT` como obsoleta; `ANDROID_HOME` es la variable recomendada. Se define igual por compatibilidad, con la misma ruta (Android Studio comprueba que ambas coincidan):

```powershell
[Environment]::SetEnvironmentVariable("ANDROID_SDK_ROOT", "C:\Users\Zulan\AppData\Local\Android\Sdk", "User")
```

### 3.4 Localizar y definir JAVA_HOME (JDK 21)

Primero localiza la carpeta exacta del JDK Temurin 21:

```powershell
Get-ChildItem "C:\Program Files\Eclipse Adoptium" -Directory
```

Toma el nombre de la carpeta `jdk-21...` que aparezca (por ejemplo `jdk-21.0.x.y-hotspot`). Después define `JAVA_HOME` **con esa ruta** (sustituye el valor de ejemplo):

```powershell
[Environment]::SetEnvironmentVariable("JAVA_HOME", "C:\Program Files\Eclipse Adoptium\jdk-21.0.x.y-hotspot", "User")
```

Debe apuntar a un **JDK** (no a un JRE). Appium lo necesita.

### 3.5 Añadir platform-tools y emulator al PATH de usuario

Primero mira el PATH de usuario actual, para no perder entradas:

```powershell
[Environment]::GetEnvironmentVariable("Path", "User")
```

Ahora añade las dos carpetas. Ejecuta esto **una sola vez**; si lo repites, dejará entradas duplicadas (no dañino, pero desordenado):

```powershell
[Environment]::SetEnvironmentVariable("Path", [Environment]::GetEnvironmentVariable("Path", "User") + ";C:\Users\Zulan\AppData\Local\Android\Sdk\platform-tools;C:\Users\Zulan\AppData\Local\Android\Sdk\emulator", "User")
```

### 3.6 Reabrir la terminal

Cierra **todas** las ventanas de PowerShell (y VS Code / Android Studio si tienen terminales abiertas) y abre una nueva.

### 3.7 Verificar

Variables:

```powershell
$env:ANDROID_HOME
```

Resultado esperado: `C:\Users\Zulan\AppData\Local\Android\Sdk`.

```powershell
$env:JAVA_HOME
```

Resultado esperado: la ruta del JDK 21 que definiste.

Versión de Java (debe ser 21):

```powershell
java -version
```

Resultado esperado: una línea que contiene `openjdk version "21...`.

Herramienta adb:

```powershell
adb version
```

Resultado esperado: `Android Debug Bridge version ...` y una línea `Version ...`.

Emuladores disponibles:

```powershell
emulator -list-avds
```

Resultado esperado: los 4 AVD (ver 2.5).

Dispositivos conectados (sin emulador encendido debe quedar vacío):

```powershell
adb devices
```

Resultado esperado:

```text
List of devices attached
```

Aceleración por hardware (el hipervisor debe estar operativo):

```powershell
emulator -accel-check
```

Resultado esperado: una línea que indica `WHPX ... is installed and usable`. Si no, ve a la tabla de problemas frecuentes (sección 8).

> Nota: el comando `emulator` está documentado por Google, pero Google indica que está **deprecado** en favor del nuevo comando `android emulator`. Esta guía usa `emulator` porque es el que aparece en la documentación de línea de comandos consultada y el que usa la práctica habitual de Capacitor/Appium. Si lo cambias, ajusta los comandos de los pasos 6.5 y 6.6.

---

## 4. Appium (automatización, F7)

Appium 4 requiere Node.js `^22.22.2 || ^24.15.0 || >=26.0.0` y npm `>=10`. Node 26.13 cumple.

### 4.1 Verificar Node y npm

```powershell
node -v
```

Resultado esperado: `v26.13.x`.

```powershell
npm -v
```

Resultado esperado: versión `10` o superior.

### 4.2 Instalar el servidor Appium 4

```powershell
npm i -g appium@4
```

Verificar:

```powershell
appium -v
```

Resultado esperado: `4.0.2` o una versión `4.x` superior. (La etiqueta `latest` de npm es `4.0.2` en el momento de esta guía.)

> En Appium 4 los drivers **no** se instalan con `npm install -g`. Se instalan con `appium driver install` (paso siguiente).

### 4.3 Instalar el driver UiAutomator2

```powershell
appium driver install uiautomator2
```

Verificar que quedó instalado:

```powershell
appium driver list --installed
```

Resultado esperado: una línea `uiautomator2` con versión `10.x` (la etiqueta `latest` del driver es `10.4.3`).

### 4.4 Diagnóstico del driver (doctor)

```powershell
appium driver doctor uiautomator2
```

Resultado esperado: al final, `0 required fixes needed` (o equivalente en tu versión del mensaje).

Qué hacer con los avisos:

- **Avisos "required" o marcados como obligatorios:** deben resolverse. Lo más común es que `JAVA_HOME` o `ANDROID_HOME` no se vean; revisa la sección 3.7 y reabre la terminal.
- **Avisos "optional" u opcionales:** se pueden ignorar siempre que el resumen final indique 0 fixes requeridos. Documentación de UiAutomator2: el doctor "treats `0 required fixes needed` as confirmation that setup is complete".

### 4.5 Arrancar el servidor

Abre una terminal dedicada (déjala abierta mientras pruebas):

```powershell
appium
```

Resultado esperado en la consola: líneas `[Appium] ...` y la carga del driver `uiautomator2`, y el servidor escuchando en `http://127.0.0.1:4723/`.

Verificar desde **otra** terminal:

```powershell
Invoke-RestMethod -Uri "http://127.0.0.1:4723/status"
```

Resultado esperado: un objeto JSON con `ready` en `True`.

Para detener el servidor, pulsa `Ctrl+C` en su terminal.

---

## 5. Docker (solo descarga; se usarán en F7)

Requisito: **Docker Desktop abierto y en estado "running"** (icono de ballena sin animación).

### 5.1 Verificar que el motor responde

```powershell
docker version
```

Resultado esperado: bloques `Client` y `Server` sin error. Si aparece `error during connect`, abre Docker Desktop, espera a que termine de iniciar y repite.

### 5.2 Descargar ZAP

```powershell
docker pull zaproxy/zap-stable
```

### 5.3 Descargar MobSF

```powershell
docker pull opensecurity/mobile-security-framework-mobsf:latest
```

### 5.4 Verificar las descargas

```powershell
docker image ls zaproxy/zap-stable
```

```powershell
docker image ls opensecurity/mobile-security-framework-mobsf
```

Resultado esperado: una fila por imagen, con tag `latest` (o `stable` en ZAP).

> No ejecutes contenedores todavía. En F7 se levantarán con `docker run` (ZAP escucha en el puerto 8080 y MobSF en el 8000, según la documentación oficial).

---

## 6. Prueba final: API, app y emuladores

### 6.1 Requisitos previos

- La API necesita MongoDB. El archivo `server\.env` ya existe y apunta a `mongodb://127.0.0.1:27017/ev2_tareas`, así que **MongoDB debe estar corriendo en local** (o cambia `MONGODB_URI` por tu cadena de Atlas). Si no lo está, el arranque falla con error de conexión.
- Las variables `JWT_SECRET` y `ADMIN_DEMO_PASSWORD` deben estar definidas en `server\.env` (ver `server\.env.example`). Si faltan, la API no arranca correctamente.

### 6.2 Levantar la API

Abre una terminal dedicada (déjala abierta):

```powershell
cd "C:\Users\Zulan\Documents\ipss\desarrollo mobile\EV2_JIMENEZ_FELIPE_MOBILE\server"
```

```powershell
npm run dev
```

(`npm run dev` ejecuta `node --watch src/index.js`. Para arranque sin recarga, usa `npm start`.)

Resultado esperado en consola: `API escuchando en http://localhost:3000`. Si aparece `Falta MONGODB_URI`, revisa `server\.env`.

Verificar desde otra terminal (sin token debe responder 401, lo que confirma que el servidor contesta):

```powershell
curl.exe -s -o NUL -w "%{http_code}" http://localhost:3000/auth/me
```

Resultado esperado: `401` (sin salto de línea extra; es solo el código HTTP).

### 6.3 Compilar la app

Terminal en la raíz del proyecto:

```powershell
cd "C:\Users\Zulan\Documents\ipss\desarrollo mobile\EV2_JIMENEZ_FELIPE_MOBILE"
```

```powershell
npm run build:android
```

Este script compila con la configuración `android` (la API queda en `http://10.0.2.2:3000`) y además ejecuta `npx cap sync android`. Desde la F9 esa configuración está **optimizada** (código minificado, sin source maps, con hash en los nombres, igual que producción) porque es la que mide el rendimiento y la que se instala en el emulador. **No uses `npm run build` para el emulador**: genera la versión de producción, que apunta a una URL de ejemplo.

Si necesitas depurar el JavaScript con nombres legibles y source maps (por ejemplo en `chrome://inspect`, sección 6.8), usa la variante de depuración, que es la configuración que tenía `android` antes de la F9:

```powershell
npm run build:android:debug
```

Luego compila el APK como siempre (`cd android; .gradlew.bat assembleDebug`). Para comparar tamaños compila el APK desde cero (`.gradlew.bat clean assembleDebug`): el empaquetado incremental de Gradle deja huecos en el APK y el archivo no encoge aunque se quiten assets.

Verificar que se generó `www` (según `angular.json`, `outputPath.base = "www"`):

```powershell
Test-Path "C:\Users\Zulan\Documents\ipss\desarrollo mobile\EV2_JIMENEZ_FELIPE_MOBILE\www\index.html"
```

Resultado esperado: `True`.

### 6.4 Sincronizar con Android

```powershell
npx cap sync android
```

Resultado esperado: mensaje `Sync finished` (o similar) sin errores.

Verificar que los archivos web llegaron al proyecto nativo:

```powershell
Test-Path "C:\Users\Zulan\Documents\ipss\desarrollo mobile\EV2_JIMENEZ_FELIPE_MOBILE\android\app\src\main\assets\public\index.html"
```

Resultado esperado: `True`.

### 6.5 Ver los destinos disponibles

```powershell
npx cap run android --list
```

Anota el identificador (`id`) de cada AVD o dispositivo que aparezca. Ese valor es el que se pasa a `--target`.

### 6.6 Arrancar un emulador y comprobar que está listo

Un emulador cada vez. Abre otra terminal y ejecuta (sustituye por el nombre de tu AVD):

```powershell
emulator -avd Pixel_4
```

La ventana del emulador se abrirá y la terminal quedará ocupada; es normal. En una tercera terminal:

```powershell
adb devices
```

Resultado esperado: una línea `emulator-5554    device` (estado `device`, no `offline` ni `unauthorized`).

Esperar a que el sistema termine de arrancar:

```powershell
adb shell getprop sys.boot_completed
```

Resultado esperado: `1`. (Si devuelve vacío, espera unos segundos y repite.)

### 6.7 Ejecutar la app en el emulador

```powershell
npx cap run android --target Pixel_4
```

Usa el identificador que te devolvió `--list` si es distinto. Resultado esperado: la app se instala, se abre en el emulador y muestra la pantalla de inicio/login.

Repite 6.6 y 6.7 para cada AVD:

1. Cierra el emulador anterior (cerrar la ventana).
2. `emulator -avd Pixel_6` y después `npx cap run android --target <nombre del AVD>`.
3. `emulator -avd Pixel_8_Pro` y después `npx cap run android --target <nombre del AVD>`.
4. (Opcional) `emulator -avd Medium_Phone_API_37.0` y después `npx cap run android --target <nombre del AVD>`.

Comprobar el paquete instalado:

```powershell
adb shell pm list packages cl.felipejimenez.tareas
```

Resultado esperado: `package:cl.felipejimenez.tareas`.

### 6.8 Inspeccionar el WebView en Chrome

1. Abre Google Chrome en el equipo (de escritorio, no en el emulador).
2. Escribe `chrome://inspect` en la barra de direcciones.
3. Con el emulador y la app abiertos, debe aparecer la sección **Remote Target** con el dispositivo (`emulator-5554`) y la app `cl.felipejimenez.tareas`, en estado *Open*.
4. Pulsa **inspect** para abrir DevTools sobre el WebView (consola, red y elementos). Con la configuración `android` (optimizada) el JavaScript aparece minificado y sin source maps; para verlo legible instala antes el build `npm run build:android:debug` (sección 6.3).

Si no aparece nada: asegúrate de que `adb devices` lista el emulador como `device`, de que la app está abierta en primer plano y de que `chrome://inspect` tiene activado el escaneo de dispositivos (*Discover USB devices* / *Discover network targets*, según la versión de Chrome). Este paso no está confirmado en documentación oficial consultada; compruébalo en la prueba real.

### 6.9 Advertencia: conectividad de la API desde el emulador

Desde el emulador, `localhost` apunta al propio emulador, no al PC. La API debe llamarse como `http://10.0.2.2:3000`.

Ya está resuelto: `src/environments/environment.android.ts` usa `apiUrl: 'http://10.0.2.2:3000'` y se aplica al compilar con `npm run build:android` (configuración `android` de `angular.json`). Con `npm start` en el navegador se sigue usando `localhost:3000`.

Comprobación desde el propio emulador (útil para diagnóstico): en el Chrome del emulador, `http://10.0.2.2:3000/auth/me` debe responder JSON (401), no "no se puede acceder al sitio".

### 6.10 Caso especial: pantalla en blanco en API 30

Si en el emulador **Pixel_4** la app se ve en blanco y la consola de Chrome (paso 6.8) muestra errores de WebView o de JavaScript, es un **posible bug del WebView antiguo** de esa imagen. **No lo arregles en el código**: es evidencia de depuración para el informe.

Guarda la evidencia:

1. Captura de pantalla en el emulador (icono de cámara de la barra lateral del emulador) o con `adb shell screencap -p /sdcard/api30-blanco.png` seguido de `adb pull /sdcard/api30-blanco.png "C:\Users\Zulan\Documents\ipss\desarrollo mobile\EV2_JIMENEZ_FELIPE_MOBILE\docs\evidencias\api30-blanco.png"` (crea antes la carpeta `docs\evidencias`).
2. Log de la app:

```powershell
adb logcat -d | Out-File -Encoding utf8 "C:\Users\Zulan\Documents\ipss\desarrollo mobile\EV2_JIMENEZ_FELIPE_MOBILE\docs\evidencias\api30-logcat.txt"
```

Solución sugerida (para probar después, no para el informe): actualizar **Android System WebView** en el emulador API 30 desde Google Play. Abre Play Store en el emulador, busca "Android System WebView" y pulsa **Actualizar**. Puede pedir iniciar sesión con una cuenta de Google.

Verificar la versión instalada del WebView (anota el valor antes y después de actualizar):

```powershell
adb shell dumpsys package com.google.android.webview
```

Busca la línea `versionName=` en la salida.

---

## 7. Checklist de "listo"

- [ ] Imágenes `google_apis_playstore\x86_64` para API 30, 33 y 35 presentes (paso 1.4).
- [ ] Android Emulator, Platform-Tools y Command-line Tools instalados y actualizados.
- [ ] 3 AVD creados (`Pixel_4`, `Pixel_6`, `Pixel_8_Pro`) con cámara trasera VirtualScene y frontal Emulated.
- [ ] `emulator -list-avds` muestra los 4 AVD.
- [ ] `ANDROID_HOME` y `ANDROID_SDK_ROOT` definidas; `JAVA_HOME` apunta a JDK 21.
- [ ] `platform-tools` y `emulator` están en el PATH de usuario.
- [ ] `adb version`, `emulator -list-avds` y `java -version` responden tras reabrir la terminal.
- [ ] `emulator -accel-check` indica WHPX operativo.
- [ ] `appium -v` devuelve 4.x; `appium driver list --installed` lista `uiautomator2` 10.x.
- [ ] `appium driver doctor uiautomator2` termina con 0 required fixes needed.
- [ ] `http://127.0.0.1:4723/status` responde con `ready: true` mientras corre `appium`.
- [ ] Imágenes `zaproxy/zap-stable` y `opensecurity/mobile-security-framework-mobsf` descargadas.
- [ ] API arranca (`npm run dev` en `server`) y responde 401 en `/auth/me` sin token.
- [ ] `npm run build:android` genera `www\index.html` y sincroniza Android sin errores.
- [ ] La app se ejecuta en los 3 AVD con `npx cap run android --target <nombre del AVD>`.
- [ ] `chrome://inspect` muestra el WebView de la app en al menos un emulador.
- [ ] Evidencia de API 30 registrada si aparece pantalla en blanco.

---

## 8. Problemas frecuentes

| Síntoma | Causa probable | Solución |
|---|---|---|
| `emulator -accel-check` no muestra WHPX, o el emulador dice que no hay hipervisor / aceleración no disponible | Windows Hypervisor Platform (WHPX) desactivada, o virtualización apagada en BIOS | Activa **Windows Hypervisor Platform** en *Turn Windows features on or off*, reinicia. Comprueba en Administrador de tareas > Rendimiento > CPU que *Virtualización* esté *Habilitada*; si no, actívala en la BIOS (Intel VT-x / AMD-V). |
| Quedan restos de HAXM | HAXM ya no se usa en emuladores recientes (desde la versión 36.2.x el emulador no lo usa) | Desinstala "Intel Hardware Accelerated Execution Manager" y desmarca "Intel x86 Emulator Accelerator (HAXM installer) - Deprecated" en SDK Tools. Usa WHPX. |
| Quieres usar AEHD (driver de Android Emulator) | Google lo retira el **31 de diciembre de 2026** | No lo instales; usa WHPX. |
| `appium` dice que el puerto 4723 está ocupado | Otro proceso (o un Appium anterior) usa el puerto | Mira qué usa el puerto: `Get-NetTCPConnection -LocalPort 4723`. Cierra ese proceso, o arranca con otro puerto: `appium --port 4724` (y usa ese puerto en tus clientes). |
| `adb devices` muestra `unauthorized` | La clave de depuración no está aceptada (poco habitual en emulador; típico en móvil físico) | En el móvil, acepta el aviso de depuración USB. En el emulador: `adb kill-server`, luego `adb start-server` y reinicia el emulador. |
| `adb devices` muestra `offline` | El adb perdió la conexión con el emulador | `adb reconnect offline`; si sigue, `adb kill-server` y cierra/abre el emulador. |
| El emulador no aparece en `adb devices` | Puerto de consola impar en el rango 5554-5584, o `adb` iniciado antes que el emulador | Cierra el emulador, ejecuta `adb kill-server`, luego `adb start-server` y vuelve a abrir el emulador. |
| `emulator`, `adb` o `appium` no se reconocen | PATH no actualizado en la sesión actual | Cierra todas las terminales y ábrelas de nuevo (sección 3.6). Verifica con `$env:Path`. |
| `appium driver doctor` pide ANDROID_HOME o JAVA_HOME | Variables no visibles en la terminal | Reabre la terminal y repite 3.7. |
| `appium driver doctor` indica JDK incorrecto | `java` del PATH no es el JDK 21 o `JAVA_HOME` apunta a un JRE | Revisa `java -version` y la ruta de `JAVA_HOME` (paso 3.4). |
| `npm i -g appium@4` falla por versión de Node | Node fuera del rango requerido | Con Node 26.13 no debería pasar; verifica `node -v`. |
| La API no arranca: "Falta MONGODB_URI" | Falta `server\.env` o la variable | Revisa `server\.env` (basado en `server\.env.example`). |
| La API no arranca: `ECONNREFUSED 127.0.0.1:27017` | MongoDB no está corriendo | Inicia MongoDB local o usa la cadena de Atlas en `MONGODB_URI`. |
| Docker: "error during connect" o "daemon is not running" | Docker Desktop no ha terminado de arrancar | Abre Docker Desktop, espera a "running" y repite. |
| La app no carga datos en el emulador | `localhost` apunta al emulador, no al PC | Compila con `npm run build:android` (no `npm run build`) y confirma que la API está arriba (ver 6.9). |
| Pantalla en blanco en API 30 | Posible bug del WebView antiguo de la imagen | No arreglar el código; guardar evidencia (6.10) y probar tras actualizar Android System WebView. |
| Emulador muy lento o se congela | Aceleración no activa, RAM insuficiente, o dos emuladores a la vez | Verifica `emulator -accel-check`; ejecuta un solo emulador; sube RAM del AVD sin pasar la RAM libre del equipo; en AVD Manager pon *Graphics* en `Hardware - GLES 2.0` o `Automatic`; cierra apps pesadas. Para arranque limpio: `emulator -avd <nombre> -no-snapshot-load`. |
| `npx cap run android --target` no encuentra el destino | Identificador incorrecto o emulador no iniciado | Ejecuta `npx cap run android --list` y usa el `id` que devuelve; confirma con `adb devices`. |

---

## 9. Fuentes consultadas

Fuentes oficiales (verificadas el 2026-12-04):

- Android Developers, variables de entorno (ANDROID_HOME recomendado; ANDROID_SDK_ROOT obsoleta): https://developer.android.com/tools/variables
- Android Developers, línea de comandos del emulador (`emulator -list-avds`, `-accel-check`, `-camera-back`, `-gpu`, `-no-snapshot-load`; nota de deprecación del comando `emulator`): https://developer.android.com/studio/run/emulator-commandline
- Android Developers, aceleración por hardware (WHPX recomendado en Windows, HAXM retirado desde emulador 36.2.x, AEHD sunset 31-dic-2026): https://developer.android.com/studio/run/emulator-acceleration
- Android Developers, Platform-Tools: https://developer.android.com/tools/releases/platform-tools
- Capacitor, requisitos de entorno (v8 y v9): https://capacitorjs.com/docs/v8/getting-started/environment-setup y https://capacitorjs.com/docs/getting-started/environment-setup
- Capacitor, comando `cap run` (`--list`, `--target`, sincronización automática): https://capacitorjs.com/docs/v8/cli/commands/run
- Appium, instalación del servidor (puerto 4723, `npm install -g appium`): https://appium.io/docs/en/latest/quickstart/install/
- Appium, requisitos del servidor (Node `^22.22.2 || ^24.15.0 || >=26.0.0`, npm `>=10`): https://appium.io/docs/en/latest/quickstart/requirements/
- Appium UiAutomator2, guía de inicio (comandos de instalación, doctor, JAVA_HOME/ANDROID_HOME, compatibilidad con Appium 4 desde driver 9.x): https://appium.github.io/appium-uiautomator2-driver/latest/getting-started/
- Registro npm de `appium` (dist-tag `latest` = 4.0.2; engines de Node/npm): https://registry.npmjs.org/appium/4.0.2
- Registro npm de `appium-uiautomator2-driver` (dist-tag `latest` = 10.4.3): https://registry.npmjs.org/appium-uiautomator2-driver
- ZAP, imágenes Docker (`zaproxy/zap-stable`, puerto 8080): https://www.zaproxy.org/docs/docker/about/
- MobSF, imagen Docker (`opensecurity/mobile-security-framework-mobsf:latest`, puerto 8000 en el ejemplo oficial): https://hub.docker.com/r/opensecurity/mobile-security-framework-mobsf

Nota de verificación: la documentación de Capacitor v8 indica Android Studio mínimo 2025.2.1, Node 22 o superior y API 24 o superior. No se verificó en fuente oficial el valor de `chrome://inspect` ni el comportamiento por defecto de `webContentsDebuggingEnabled`; los pasos 6.8 y 6.10 se basan en el comportamiento habitual del WebView de Android en builds depurables y deben confirmarse en la prueba real. Los nombres exactos de los perfiles de hardware (Pixel 4, Pixel 6, Pixel 8 Pro) se toman del Device Manager habitual de Android Studio y no se verificaron contra una fuente oficial.
