<!--
BORRADOR EVU3 (no entregar tal cual: pasar a Word con la plantilla institucional).
Conteo estimado de palabras por página (texto corrido; tablas y figuras cuentan como espacio):
P1 ~190 (portada + introducción) | P2 ~190 (texto + Tabla 1) | P3 ~250 (fichas B1-B5 + Figuras 1-2) | P4 ~210 (texto + Tabla 2) | P5 ~240 (Tabla 3 + seguridad + Figura 3) | P6 ~300 (conclusiones + bibliografía)
Total estimado: ~1.380 palabras de texto más 3 tablas y 3 figuras. Límite: 6 páginas, incluidas portada y bibliografía.
Las decisiones tomadas y los pendientes están en el anexo al final del archivo.
-->

[LOGO INSTITUCIONAL: se incorpora desde la plantilla]

**Instituto Profesional San Sebastián**
Asignatura: Desarrollo de Aplicaciones Móviles
Evaluación Sumativa Unidad 3

# Pruebas y depuración en emuladores de una aplicación híbrida de tareas (Ionic + Angular + Capacitor)

**Docente:** Barbara Walker
**Estudiante:** Felipe Jimenez
**Fecha:** diciembre de 2026

## 1. Introducción

Este informe documenta la configuración de emuladores, la depuración y las pruebas automatizadas de una aplicación híbrida de gestión de tareas. La aplicación usa Ionic 9, Angular 22.2.3 y Capacitor 8.5.3, y se conecta a una API con Node.js, Express 5 y MongoDB (Mongoose). El paquete Android es `cl.felipejimenez.tareas`.

Se abordan los tres criterios de la pauta: (1) configuración de emuladores en distintas versiones de Android, (2) depuración para identificar y resolver errores, y (3) pruebas automatizadas en emuladores. Como requisitos ampliados se incluyen funcionalidades nuevas y una revisión de seguridad. El trabajo se limita a Android, porque iOS no se puede compilar desde Windows. El detalle técnico está en el repositorio entregado (ver docs/guia-entorno-emuladores.md en el código entregado).

<!-- PAGINA 2 -->
## 2. Configuración de emuladores

Se crearon cuatro Android Virtual Devices (AVD) en Android Studio, con distintas versiones de Android y tipos de imagen. Con ello no se depende de un único comportamiento del sistema (Tabla 1).

**Tabla 1.** Emuladores y dispositivos de prueba

| Dispositivo | Android (API) | Imagen | Estado |
|---|---|---|---|
| Pixel 4 | 11 (API 30) | Google Play, x86_64 | Probado; errores B1 a B3 resueltos |
| Pixel 6 | 13 (API 33) | Google APIs, x86_64 | [PENDIENTE: resultados de escenarios] |
| Pixel 8 Pro | 15 (API 35) | Google Play, x86_64 | [PENDIENTE: resultados de escenarios] |
| Medium Phone | API 37 | [PENDIENTE: imagen] | [PENDIENTE: resultados] |
| Celular real (OnePlus) | [PENDIENTE: versión] | Físico | GPS real mediante adb reverse |

La API se alcanza desde el emulador en `http://10.0.2.2:3000`, con la configuración "android" y el script `npm run build:android`. En el celular real se usó `adb reverse`.

Escenarios aplicados:

- **Ubicación:** GPS simulado desde Extended Controls o con `adb emu geo fix`. Por defecto el emulador reporta Mountain View (California), por lo que se fijaron coordenadas de Santiago.
- **Sin conexión:** modo avión, para probar el almacenamiento local y la sincronización posterior.
- **Permisos:** concesión y denegación de ubicación y cámara. Sin permiso de ubicación, la tarea se guarda sin ubicación y se avisa al usuario (F2).
- **Cámara:** cámara virtual del emulador para adjuntar fotografías.

El plan es ejecutar esta batería en cada versión de Android. Los resultados de Pixel 6, Pixel 8 Pro y Medium Phone siguen pendientes.

<!-- PAGINA 3 -->
## 3. Depuración con emuladores

Se usaron Logcat (`adb logcat`) para errores de ejecución, `chrome://inspect` para la consola y el DOM del WebView, `adb` (screencap, shell y run-as para revisar el almacenamiento) y Extended Controls. Desde F6, `chrome://inspect` es la vía principal, porque Logcat ya no muestra la consola. El Android Studio Profiler se reserva para medir rendimiento (F9, pendiente).

**B1. Pantalla oscura en Android 11 (Pixel 4, API 30).** Logcat registró `Uncaught SyntaxError: Unexpected token '='` en `chunk-JMCUGNV3.js`, línea 703, correspondiente a `globalThis.devtoolsFormatters ??= []`. El WebView 83 (2020) no soporta el operador `??=`, disponible desde Chrome 85. El proyecto declara Chrome 107 o superior en `.browserslistrc`, por lo que, según la configuración, el compilador no transformó esa sintaxis (inferencia). **Solución:** actualizar Android System WebView a la versión 139.

**B2. Actualización del WebView bloqueada.** Play Store mostraba "Can't install Android System WebView" y se detenía en 76 %. El AVD usaba una imagen x86 de 32 bits (`abi.type=x86`), y Play ya no distribuye esas versiones para 32 bits. **Solución:** apuntar el AVD a la imagen x86_64 de API 30 y arrancar con `-wipe-data`.

**B3. Cierres inesperados del emulador (estabilidad).** El emulador se cerraba solo, y su log repetía errores de gfxstream ("glFenceSync invalid GLESv2 context version", "Failed to create EGL fence sync"). **Solución:** renderizado por software (`hw.gpu.mode=swiftshader_indirect`) y RAM de 2 a 3 GB. Desde entonces el emulador se mantuvo estable.

**B4. Clima y ubicación ausentes (código desactualizado).** El servidor llevaba horas en ejecución con código anterior (`node` sin `--watch`), y la app instalada también era previa. Se detectó revisando la hora de inicio del proceso y los documentos en MongoDB. **Solución:** `npm run dev` (node --watch) y reinstalar la app.

**B5. Token JWT visible en Logcat (seguridad).** En builds debug, Capacitor imprimía el JWT completo leído desde Preferences. **Solución en F6:** `loggingBehavior 'none'` y almacenamiento cifrado. Después del cambio, Logcat no registra el token (0 líneas). Evidencia: docs/evidencia/seguridad/antes-f5-preferences-en-claro.txt y docs/evidencia/seguridad/despues-f6-secure-storage-cifrado.txt.

![Figura 1. Pantalla oscura en Pixel 4, API 30, antes de actualizar el WebView (B1)](../evidencia/depuracion/bug1-api30-pantalla-oscura.png)

![Figura 2. Misma app tras actualizar Android System WebView a la versión 139 (B1)](../evidencia/depuracion/bug1-api30-despues-webview139.png)

**Efecto en estabilidad y rendimiento.** B1 y B3 impedían usar la aplicación, y su solución es la mejora de estabilidad de este trabajo, verificada de forma cualitativa. La mejora de rendimiento no está medida: [PENDIENTE F9: métricas previstas de arranque, memoria y CPU, antes y después].

<!-- PAGINA 4 -->
## 4. Pruebas automatizadas

Las pruebas se migraron de Vitest a Jest 30: jest-preset-angular 17 en la aplicación y Jest con soporte ESM en la API (Tabla 2).

**Tabla 2.** Pruebas automatizadas con Jest

| Componente | Suites | Pruebas |
|---|---|---|
| Aplicación (Angular + Ionic) | 10 | 133 |
| API (Node + Express 5) | 4 | 108 |

La API incluye `api.test.js`, `enriquecer.test.js`, `importar.test.js` y `seguridad.test.js`, este último con 17 casos de ataque. Por ejemplo, un login con `{"$gt": ""}` debe responder 400. El caso respondía 401, comportamiento que se corrigió.

La cámara y la ubicación se prueban con dobles: un token de inyección `GEOLOCATION` reemplaza el servicio de ubicación, un GPS falso entrega coordenadas controladas y los fake timers controlan los tiempos sin esperar en tiempo real.

Para la capa de interfaz, Appium 4 con el driver UiAutomator2 y WebdriverIO, ejecutado desde Jest, se aplicará sobre los emuladores. Su ejecución está pendiente (F8). Casos previstos: inicio y cierre de sesión; creación de tarea con GPS simulado; captura con cámara virtual; permiso denegado; modo sin conexión seguido de sincronización; importación desde JSONPlaceholder. [PENDIENTE F8: captura del reporte de ejecución de Appium en emulador]

<!-- PAGINA 5 -->
## 5. Funcionalidades nuevas y seguridad

**Tabla 3.** Funcionalidades incorporadas por fase

| Fase | Funcionalidad | Comportamiento |
|---|---|---|
| F2 | Ubicación GPS por tarea | Se captura al crear, independiente de la foto; no cambia al editar |
| F3 | Clima y dirección | Open-Meteo y Nominatim en paralelo; timeout de 3 s; best effort |
| F4 | Sin conexión y sincronización | Caché local por usuario; cola con clientId (idempotente); sincroniza cada 30 s, al recuperar la red y al reanudar |
| F5 | Importación externa | `POST /tasks/import` desde JSONPlaceholder; máximo 20 por vez; sin duplicados |

Como ejemplo real de F3, una tarea muestra "Plaza de Armas 951, Santiago — 21,5 °C, Parcialmente nublado" (Figura 3). Atribuciones: datos de Open-Meteo (CC BY 4.0) y © OpenStreetMap contributors (ODbL).

![Figura 3. Tarea con dirección y clima obtenidos desde la API (F3), emulador API 30](../evidencia/emuladores/f3-api30-clima-direccion-santiago.png)

**Autenticación.** Se optó por autenticación propia en lugar de Firebase o Auth0, porque ya estaba implementada y probada, y cumple los mismos requisitos: contraseñas con bcrypt (costo 12), JWT HS256 de 1 hora, rol leído de la base de datos en cada petición, límites de intentos en login, registro e importación, mensajes genéricos y política de contraseña.

**Cifrado en el dispositivo.** Token y caché se guardan con `@aparajita/capacitor-secure-storage` 8.0.1 (Android Keystore), con migración automática desde Preferences. Preferences quedó vacío y los valores del almacén seguro están cifrados (docs/evidencia/seguridad/despues-f6-sesion-migrada.png).

**Red y API.** No hay tráfico HTTP global: `network_security_config.xml` permite HTTP solo hacia 10.0.2.2 y localhost. La API usa helmet (CSP) y Mongoose con `sanitizeFilter` y `strictQuery`.

**Dependencias.** `npm audit` bajó la aplicación de 33 a 24 vulnerabilidades, sin críticas. Quedan 2 de severidad alta, solo en herramientas de desarrollo. La API no tiene vulnerabilidades altas ni críticas.

**Auditoría y pentest.** [PENDIENTE F7: resultados de OWASP ZAP, MobSF y pentest manual, en docs/evidencia/seguridad/hallazgos.md]. Existen archivos de un escaneo ZAP en docs/evidencia/seguridad/zap/, aún no analizados en este informe.

<!-- PAGINA 6 -->
## 6. Conclusiones

El trabajo aborda los tres criterios de la pauta. Los emuladores se configuraron en varias versiones de Android y permitieron reproducir errores dependientes del WebView y de la configuración del AVD, antes de probar en un celular real. La depuración con Logcat, `chrome://inspect` y adb resolvió cinco incidentes, entre ellos un token expuesto en registros (B5). Hay 241 pruebas automatizadas (133 en la aplicación y 108 en la API) que cubren lógica, dobles de cámara y ubicación, y casos de seguridad. Quedan pendientes la matriz completa de emuladores, la capa de interfaz con Appium, la auditoría de seguridad y las mediciones de rendimiento.

**Limitaciones.** Sin conexión no se puede iniciar sesión por primera vez. Cerrar sesión con cambios pendientes los descarta. Una foto de tarea creada sin conexión se pierde si la app se cierra antes de subirla. El JWT no se puede revocar antes de su vencimiento (1 hora). En la web no hay cifrado real, y HTTP se usa solo en desarrollo.

**Bibliografía**

Android Developers. (s. f.-a). *Android Emulator*. https://developer.android.com/studio/run/emulator

Android Developers. (s. f.-b). *Logcat command-line tool*. https://developer.android.com/tools/logcat

Android Developers. (s. f.-c). *Android Keystore system*. https://developer.android.com/privacy-and-security/keystore

Appium. (s. f.). *Appium documentation*. https://appium.io/docs/en/latest/

Chrome for Developers. (s. f.). *Remote debugging WebViews*. https://developer.chrome.com/docs/devtools/remote-debugging/webviews

Ionic. (s. f.). *Capacitor documentation*. https://capacitorjs.com/docs

Jest. (s. f.). *Getting started*. https://jestjs.io/docs/getting-started

OWASP Foundation. (s. f.). *Mobile Application Security Testing Guide (MASTG)*. https://mas.owasp.org/MASTG/

---

## Anexo de control del borrador (no forma parte del informe; retirar antes de convertir a Word)

**Decisiones tomadas**

1. Título propuesto: "Pruebas y depuración en emuladores de una aplicación híbrida de tareas (Ionic + Angular + Capacitor)".
2. Estructura: seis secciones, una por página, según la sugerencia. Las tablas 1 a 3 y las figuras 1 a 3 ocupan el espacio de las páginas 2, 3 y 5.
3. Solo Android. iOS se menciona como limitación de plataforma, sin afirmar pruebas.
4. Resultados de Pixel 6, Pixel 8 Pro, Medium Phone y celular OnePlus marcados como pendientes. No se inventaron cifras de escenarios.
5. Depuración: B1 a B5 en formato de ficha. B3 y B4 no tienen captura en el repositorio, por lo que se dejaron como pendientes en vez de figura. B1 incluye una inferencia sobre `.browserslistrc`, marcada como tal.
6. Rendimiento: no se afirma mejora cuantificada. Se marca pendiente F9.
7. Seguridad: la revisión de F6 se presenta con los datos verificados. F7 queda pendiente. El escaneo ZAP existente en el repositorio se menciona sin atribuirle hallazgos.
8. Appium: el texto usa "Appium 4" tal como figura en los hechos del proyecto. Conviene confirmar la versión exacta antes de entregar.
9. Pruebas: 133 + 108 = 241 (suma calculada a partir de las cifras entregadas).
10. Rutas de figuras: relativas al archivo (`../evidencia/...`), porque el informe está en `docs/informe/`. Las rutas en el texto corrido son relativas a la raíz del repositorio.
11. Atribuciones de Open-Meteo y OpenStreetMap incluidas en la sección 5, por exigencia de licencia.
12. Límites del proyecto incluidos en la conclusión, para no omitir los puntos débiles.
13. Bibliografía: ocho fuentes oficiales en APA 7 (con "s. f." por no tener fecha). Las URLs y títulos se escribieron a partir de conocimiento general y no se verificaron en línea en esta sesión. Antes de entregar, revisar que cada enlace responda y ajustar títulos si cambiaron.
14. Conteo de palabras por página: estimado, no medido. Debe verificarse en Word tras aplicar la plantilla de Arial 12, interlineado 1,15 y márgenes institucionales. El riesgo principal de exceder las 6 páginas está en la página 3 (fichas con dos figuras) y en la página 5 (tabla con figura y texto de seguridad).
15. No se modificó código, `docs/evidencia/seguridad/` ni `docs/guia-entorno-emuladores.md`.

**Pendientes para cerrar el informe**

- [PENDIENTE: resultados de escenarios en Pixel 6 (API 33) y Pixel 8 Pro (API 35)], Tabla 1.
- [PENDIENTE: imagen y resultados de Medium Phone (API 37)], Tabla 1.
- [PENDIENTE: modelo y versión de Android del OnePlus], Tabla 1.
- [PENDIENTE: log de gfxstream para B3], sección 3.
- [PENDIENTE: captura de B4], sección 3.
- [PENDIENTE F9: métricas de rendimiento con Android Studio Profiler], sección 3.
- [PENDIENTE F8: casos y captura de Appium], sección 4.
- [PENDIENTE F7: resultados de ZAP, MobSF y pentest manual, en docs/evidencia/seguridad/hallazgos.md], sección 5.
- Verificar las URLs y la versión de Appium indicadas en la bibliografía.
