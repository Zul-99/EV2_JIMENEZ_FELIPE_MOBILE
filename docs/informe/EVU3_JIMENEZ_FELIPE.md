[LOGO INSTITUCIONAL: se incorpora desde la plantilla]

**Instituto Profesional San Sebastián**
Asignatura: Desarrollo de Aplicaciones Móviles
Evaluación Sumativa Unidad 3

# Pruebas y depuración en emuladores de una aplicación híbrida de tareas (Ionic + Angular + Capacitor)

**Docente:** Barbara Walker
**Estudiante:** Felipe Jimenez
**Fecha:** diciembre de 2026
**Código:** https://github.com/Zul-99/EV2_JIMENEZ_FELIPE_MOBILE (rama por defecto). Instrucciones en `README.md` y `docs/guia-entorno-emuladores.md`.

## 1. Introducción

Este informe documenta la configuración de emuladores Android, la depuración y las pruebas automatizadas de una aplicación híbrida de tareas. La aplicación usa Ionic 9, Angular 22.2.3 y Capacitor 8.5.3, y se conecta a una API con Node.js, Express 5 y MongoDB (Mongoose). El paquete Android es `cl.felipejimenez.tareas`.

Se abordan los tres criterios de la pauta: (1) configuración de emuladores en distintas versiones de Android, (2) depuración que mejora la estabilidad y el rendimiento, y (3) pruebas automatizadas en emuladores. Como requisitos ampliados se incluyen funciones nuevas (modo sin conexión, clima y dirección, importación) y una revisión de seguridad. El trabajo se limita a Android, porque iOS no se puede compilar desde Windows.

## 2. Configuración de emuladores

Se crearon cuatro Android Virtual Devices (AVD) con versiones de Android distintas, con imágenes Google Play y Google APIs, todas de arquitectura x86_64. Además se usó un celular físico (Tabla 1). Los cuatro AVD ejecutan la misma suite E2E, así que el resultado no depende de una sola versión del sistema.

**Tabla 1.** Emuladores y dispositivos de prueba

| Dispositivo | Android (API) | Imagen | Suite E2E (6 casos) | Observación |
|---|---|---|---|---|
| Pixel 4 | 11 (API 30) | Google Play, x86_64 | 6/6 | Errores B1 a B3 resueltos |
| Pixel 6 | 13 (API 33) | Google APIs, x86_64 | 6/6 | Build de rendimiento (sección 3) |
| Pixel 8 Pro | 15 (API 35) | Google Play, x86_64 | 6/6 | |
| Medium Phone | 17 (API 37) | Google Play, x86_64 | 6/6 | Error B6 (barra de estado) |
| OnePlus CPH2611 | Android 16 | Físico | Pruebas manuales con GPS real (adb reverse) | Sin suite automatizada |

La API se alcanza desde el emulador en `http://10.0.2.2:3000` con `npm run build:android`. En el celular se usa `adb reverse tcp:3000 tcp:3000`. Escenarios aplicados: ubicación simulada (el emulador reporta Mountain View por defecto, así que se fijaron coordenadas de Santiago), modo avión para probar la sincronización, permiso de ubicación denegado y foto con la cámara del emulador. Para la cámara se usa el modo `emulated`, porque con `virtualscene` la foto nunca se completaba en este equipo.

## 3. Depuración con emuladores

Se usaron Logcat (`adb logcat`), `chrome://inspect` para la consola y el DOM del WebView, adb (screencap, shell y run-as) y Extended Controls. Para medir rendimiento se usó el protocolo de depuración del WebView (equivalente a `chrome://inspect`), junto con `am start -W`, `dumpsys meminfo` y `dumpsys gfxinfo`.

**B1. Pantalla oscura en Android 11 (Pixel 4, API 30).** Logcat registró `Uncaught SyntaxError: Unexpected token '='`, en el operador `??=` de `globalThis.devtoolsFormatters ??= []`. El WebView 83 (2020) no lo soporta. La configuración de compilación no transformó esa sintaxis (inferencia a partir de `.browserslistrc`, sin verificar en el código generado). **Solución:** actualizar Android System WebView a la versión 139 (Figura 1).

**B2. Actualización del WebView bloqueada.** Play Store se detenía en 76 % con el mensaje de instalación fallida. El AVD usaba una imagen x86 de 32 bits (`abi.type=x86`), que Play ya no distribuye para esa versión. **Solución:** usar la imagen x86_64 de API 30.

**B3. Cierres inesperados del emulador.** El log repetía errores del renderizado gfxstream: 1139 líneas de `glFenceSync` y `glDeleteSync` ("invalid GLESv2 context version") y 567 de "Failed to create EGL fence sync". **Solución:** `hw.gpu.mode=swiftshader_indirect` y RAM de 2048 a 3072 MB. Con esa configuración, las cuatro ejecuciones de la matriz terminaron sin cierres del emulador.

**B4. Clima y ubicación ausentes.** El servidor llevaba horas en marcha con código anterior (`node` sin recarga), y la app instalada también era previa. Se detectó al revisar la hora de inicio del proceso y los documentos guardados en MongoDB. **Solución:** `npm run dev` (`node --watch`) y reinstalar la app.

**B5. Token JWT visible en Logcat (seguridad).** En builds de depuración, Capacitor imprimía el JWT leído desde Preferences. **Solución:** `loggingBehavior: 'none'` y almacenamiento cifrado. Después del cambio, Logcat no muestra el token (0 líneas). Evidencia: `docs/evidencia/seguridad/antes-f5-preferences-en-claro.txt` y `despues-f6-secure-storage-cifrado.txt`.

**B6. Barra de estado ilegible en API 37 (Medium Phone).** La hora y los iconos se veían casi sin contraste sobre la barra superior de la app. Desde Android 15 (`targetSdkVersion` 35 o superior) la app se dibuja bajo las barras del sistema, y la barra seguía el tema claro del sistema mientras la app usa siempre tema oscuro. Con el protocolo de depuración del WebView se comprobó que el layout era correcto, así que el problema era de contraste. **Solución:** estilo `DARK` de SystemBars, `insetsHandling: 'native'` y fondo oscuro de la ventana, que evita la regresión en API 33 (WebView 109) (Figura 2).

**Efecto en estabilidad y rendimiento.** B1 y B3 impedían usar la app en el emulador, y su solución es la mejora de estabilidad del trabajo. La medición de rendimiento se hizo antes y después de la fase F9, con dos rondas por configuración, emulador recién arrancado y orden invertido entre rondas (Tabla 2).

**Tabla 2.** Rendimiento antes y después (promedio de las medianas de dos rondas)

| Métrica | Antes | Después | Cambio |
|---|---|---|---|
| Web dentro del APK, sin comprimir (Pixel 6) | 8,96 MiB | 1,51 MiB | -83 % |
| APK debug, compilación limpia (Pixel 6) | 10,98 MiB | 8,98 MiB | -18 % |
| First Contentful Paint (Pixel 6) | 1394 ms | 685 ms | -51 % |
| Hasta ver la lista de tareas (Pixel 6) | 1468 ms | 1031 ms | -30 % |
| Tiempo de frame p99 al hacer scroll (Pixel 6) | 30,5 ms | 22 ms | -28 % |
| Memoria total PSS (Pixel 6) | 118,4 MiB | 117,9 MiB | -0,4 % |
| First Contentful Paint (Pixel 4) | 808 ms | 670 ms | -17 % |
| Frames lentos al hacer scroll (Pixel 4) | 91 % | 57 % | -37 % |

**Lectura de los resultados.** La optimización del build, por sí sola, no acortó el arranque (FCP +6 % en la prueba aislada, dentro del ruido). Su aporte real es el tamaño y quitar los mapas. La mejora de arranque viene de no bloquear la primera pantalla esperando la respuesta de `GET /auth/me`. La memoria no cambió de forma relevante (-0,4 % en Pixel 6 y -2,4 % en Pixel 4). Son mediciones de emuladores con dos rondas, así que indican orden de magnitud. Fuentes: `docs/evidencia/rendimiento/b7-r1.md`, `rendimiento.md` y `rendimiento-pixel4.md`.

![Figura 1. Pixel 4, API 30: pantalla oscura antes de actualizar el WebView (izquierda) y después, con Android System WebView 139 (derecha). Corresponde al error B1.](../evidencia/depuracion/bug1-api30-pantalla-oscura.png) ![Figura 1 (derecha). Misma app después de actualizar el WebView a 139.](../evidencia/depuracion/bug1-api30-despues-webview139.png)

![Figura 2. Medium Phone, API 37: barra de estado antes (izquierda) y después de la corrección B6 (derecha).](../evidencia/depuracion/bug6-api37-antes.png) ![Figura 2 (derecha). Misma pantalla después de la corrección.](../evidencia/depuracion/bug6-api37-despues.png)

## 4. Pruebas automatizadas

Las pruebas se migraron de Vitest a Jest 30: jest-preset-angular 17 en la aplicación y Jest con soporte ESM en la API. Hoy hay **134 pruebas en la aplicación** (10 suites) y **109 en la API** (4 suites). Entre estas últimas hay 18 casos de seguridad, por ejemplo un login con `{"$gt": ""}`, que debe responder 400. Antes respondía 401 y se corrigió. La cámara y la ubicación se prueban con dobles: un GPS falso entrega coordenadas controladas y los fake timers controlan los tiempos sin esperar en tiempo real.

Para la capa de interfaz se usó Appium 4 con el driver UiAutomator2 y WebdriverIO, ejecutado desde Jest. Maneja la WebView de la app y los diálogos nativos (permisos y cámara). Cada emulador ejecuta los seis casos de `e2e/specs/tareas.e2e.mjs`:

1. Login y logout con la cuenta demo, con verificación del saludo en la lista.
2. Crear tarea con GPS simulado y comprobar que muestra la ubicación (y la dirección, si el servidor la resuelve).
3. Captura con la cámara del emulador y aparición de la miniatura en la tarea.
4. Permiso de ubicación denegado: la tarea se guarda sin ubicación y aparece el aviso.
5. Sin conexión (modo avión): la tarea queda pendiente y se sincroniza al volver la red.
6. Importar 5 tareas desde JSONPlaceholder.

Resultado: **6/6 en Pixel 4 (API 30), Pixel 6 (API 33), Pixel 8 Pro (API 35) y Medium Phone (API 37)**, es decir, 24 casos en total. La matriz (`npm run e2e:matriz`) guarda por AVD un reporte JUnit (`.xml`) y la consola (`.txt`), además de capturas de cada caso y `resumen.txt` en `docs/evidencia/e2e/`. Si un caso falla, se guarda una captura del fallo.

## 5. Funciones nuevas, seguridad y accesibilidad

Las funciones nuevas incluyen la ubicación GPS por tarea y el clima y la dirección de cada tarea, obtenidos desde Open-Meteo y Nominatim en paralelo, con timeout de 3 s y sin bloquear el guardado (captura en `docs/evidencia/emuladores/f3-api30-clima-direccion-santiago.png`). Atribuciones: datos de Open-Meteo bajo CC BY 4.0 y © OpenStreetMap contributors (ODbL). También hay modo sin conexión: caché local por usuario y cola de cambios con un `clientId` por alta, para que reintentar no duplique nada. La app sincroniza cada 30 segundos, al reanudar y al volver la red. Por último, la importación desde JSONPlaceholder trae hasta 20 tareas por vez y evita duplicados.

**Seguridad.** El token y la caché se guardan en el Android Keystore, y Preferences quedó vacío tras la migración. La API usa helmet con CSP, `sanitizeFilter` y `strictQuery` en Mongoose, y límites de intentos en login, registro e importación. Se hicieron tres revisiones (`docs/evidencia/seguridad/`):

- **OWASP ZAP** (escaneo activo con OpenAPI y un JWT de prueba): en el primer escaneo, 1 alerta baja (respuestas HTML en rutas inexistentes), corregida con una respuesta JSON 404 y verificada con un segundo escaneo sin alertas altas, medias ni bajas.
- **MobSF** (análisis estático del APK debug): puntuación de 46/100. Los cuatro hallazgos altos son consecuencia de ser un build de desarrollo (depurable, firmado con certificado de depuración, HTTP en claro hacia 10.0.2.2) o del minSdk 24. No son fallas del código propio, y se registran como riesgo aceptado. Para producción: firmar con certificado propio, quitar la depuración y servir la API por HTTPS.
- **Pentest manual** con curl (inyección NoSQL, JWT alterado o con `alg:none`, IDOR, escalada de rol, mass assignment, cuerpo grande, CORS y rate limit): no se encontró ninguna vulnerabilidad explotable.
- **Dependencias:** `npm audit` sin vulnerabilidades críticas; quedan 2 altas, solo en herramientas de desarrollo.

**Accesibilidad.** La paleta se revisó con los criterios de contraste de WCAG 2.2 (4,5:1 para texto y 3:1 para componentes de interfaz). Un ejemplo: el rojo original de "Prioridad Alta" (#E5484D) daba 4,27:1 sobre la tarjeta y no cumplía, así que se cambió a #FF7A80 (6,65:1). Todas las mediciones están en `docs/evidencia/accesibilidad/contraste.md`.

## 6. Conclusiones

El trabajo aborda los tres criterios de la pauta. Los emuladores en cuatro versiones de Android (API 30, 33, 35 y 37) permitieron reproducir errores que dependían del WebView (B1), de la imagen del AVD (B2), de la GPU (B3) y de la barra de estado (B6), antes de probar en un celular real. La depuración con Logcat, `chrome://inspect` y adb resolvió seis incidentes (B1 a B6) y redujo el tamaño de la app en un 83 % en su parte web, junto con una mejora de arranque. Hay 243 pruebas automatizadas (134 en la aplicación y 109 en la API) y 24 casos E2E sobre cuatro emuladores, con resultado 6/6 en cada uno.

**Limitaciones.** Sin conexión no se puede iniciar sesión por primera vez. Al cerrar sesión se pierden los cambios pendientes de sincronizar. Una foto de tarea creada sin conexión se pierde si la app se cierra antes de subirla. El JWT no se puede revocar antes de su vencimiento (1 hora). En la versión web no hay cifrado real del almacenamiento local. HTTP en claro se usa solo en desarrollo. Las pruebas E2E y las mediciones son de emuladores; el celular real no tiene suite automatizada.

**Bibliografía**

Android Developers. (s. f.-a). *Android Emulator*. https://developer.android.com/studio/run/emulator

Android Developers. (s. f.-b). *Android Keystore system*. https://developer.android.com/privacy-and-security/keystore

Android Developers. (s. f.-c). *Logcat command-line tool*. https://developer.android.com/tools/logcat

Appium. (s. f.). *Appium documentation*. https://appium.io/docs/en/latest/

Chrome for Developers. (s. f.). *Debug WebViews in your native Android apps using Chrome Developer Tools*. https://developer.chrome.com/docs/devtools/remote-debugging/webviews

Ionic. (s. f.). *Capacitor documentation*. https://capacitorjs.com/docs

Jest. (s. f.). *Getting started*. https://jestjs.io/docs/getting-started

Open-Meteo. (s. f.). *Terms & Privacy*. https://open-meteo.com/en/terms

OpenStreetMap Foundation. (s. f.). *Nominatim usage policy*. https://operations.osmfoundation.org/policies/nominatim/

World Wide Web Consortium. (2024). *Web Content Accessibility Guidelines (WCAG) 2.2*. https://www.w3.org/TR/WCAG22/
