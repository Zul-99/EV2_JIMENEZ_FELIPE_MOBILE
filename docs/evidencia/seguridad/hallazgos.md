# Hallazgos de la auditoría de seguridad (F7)

Fecha: 2026-12-04. Herramientas: OWASP ZAP 2.17.1 (`zap-api-scan.py`, escaneo activo con OpenAPI y JWT de un usuario de prueba), MobSF (análisis estático del `app-debug.apk`) y pentest manual con curl. Todo se ejecutó contra servicios propios (API en localhost, contenedores locales).

## Resumen

1. ZAP (API scan activo, 12 URLs importadas, 46 totales, 120 reglas aprobadas): 0 alertas High, 0 Medium, 1 Low (corregida y verificada con un segundo escaneo) y 3 Informational (aceptadas). Resultado final: 0 FAIL, 0 WARN.
2. MobSF: puntuación de seguridad 46/100 sobre el APK debug, con 4 hallazgos High que son consecuencia de ser un build de desarrollo (debuggable, certificado debug, tráfico en claro a 10.0.2.2/localhost) o de la compatibilidad con Android 7 (minSdk 24); ninguno es una vulnerabilidad del código propio. 0 trackers.
3. Pentest manual: inyección NoSQL, JWT (`alg:none`, alterado, otro secreto), IDOR, escalada de rol, mass assignment, cuerpo grande, CORS y rate limit se comportan como se espera; no hubo ninguna vulnerabilidad explotable.
4. Único cambio de código: las rutas inexistentes devuelven JSON 404 en vez de la página HTML por defecto de Express (con prueba Jest nueva).
5. Pendiente para producción (no aplicable hoy): firmar con certificado propio, quitar `debuggable`/cleartext/source maps con el build de release, y servir la API por HTTPS.

## Conteo de alertas

| Herramienta | High | Medium | Low | Informational |
|---|---|---|---|---|
| ZAP, primer escaneo | 0 | 0 | 1 | 3 |
| ZAP, tras la corrección | 0 | 0 | 0 | 3 |
| MobSF (appsec) | 4 | 10 (warning) | - | 1 (+2 secure, 1 hotspot) |

Reportes: `zap/zap-api-scan.html|json|md` (corresponden al segundo escaneo, ya con la corrección; el primero mostraba además la alerta Low de la fila 1 de la tabla), `mobsf/mobsf-report.json|pdf`, `pentest-manual.md`, `openapi.yaml` (entrada del escaneo ZAP).

Puntuación MobSF: 46/100 (`app-debug.apk`, cl.felipejimenez.tareas 1.0, targetSdk 36, minSdk 24, 10,98 MB). Manifiesto: 2 high, 1 warning. Código: 4 warning, 1 info. Certificado: 1 high (debug). Red: 1 high, 1 secure (base config sin texto plano). Permisos peligrosos: solo ubicación (fina y aproximada), usados por la función de GPS.

## Tabla de hallazgos

| Hallazgo | Herramienta | Severidad | Estado | Acción / justificación |
|---|---|---|---|---|
| Unexpected Content-Type was returned (16 instancias: 404 con HTML de Express en rutas inexistentes) | ZAP | Low | Corregido | Se añadió un manejador 404 JSON en `server/src/app.js` (`{"error":"Ruta no encontrada"}`) y la prueba `rutas inexistentes responden JSON 404` en `server/test/seguridad.test.js`. Verificado con un segundo escaneo (0 WARN) y con `curl` (7d/7e del pentest). |
| A Client Error response code was returned (38) | ZAP | Informational | Justificado | Son los 400/401/404/409/429 que el escaneo provoca a propósito con entradas inválidas; es el comportamiento correcto de la API. |
| Authentication Request Identified | ZAP | Informational | Justificado | Informativa: ZAP reconoce `/auth/login`. |
| Non-Storable Content (5) | ZAP | Informational | Justificado | Las respuestas no son cacheables (JSON de usuario/tareas): es lo deseable para datos privados. |
| Application signed with debug certificate | MobSF | High | Justificado | Build de desarrollo. Un release se firma con keystore propio (fuera del alcance de la EVU3). |
| Debug Enabled For App `android:debuggable=true` | MobSF | High | Justificado | Es el valor por defecto de `assembleDebug`; el build release lo pone en false. |
| Domain config permite tráfico en claro a 10.0.2.2 y localhost | MobSF | High | Justificado | Build de desarrollo: el emulador llega a la API local por `http://10.0.2.2:3000`. `network_security_config.xml` limita el texto plano a esos dos hosts; el resto de dominios queda bloqueado (MobSF lo marca como "secure" en la base config). Producción: API con HTTPS y quitar el bloque. |
| App instalable en Android 7.0 (minSdk=24) | MobSF | High | Justificado (riesgo aceptado) | 24 es el minSdk de la plantilla de Capacitor 8 (`android/variables.gradle`); subirlo excluiría dispositivos sin beneficio para el alcance del curso. Se registra como riesgo aceptado. |
| ProfileInstallReceiver exportado, protegido con `android.permission.DUMP` | MobSF | Warning | Justificado | Componente de `androidx.profileinstaller` (librería, no código propio); solo el sistema/adb con permiso DUMP puede invocarlo. |
| Archivos temporales, lectura/escritura en almacenamiento externo, logs, strings "hardcoded" en `com/capacitorjs/plugins/camera`, `com/getcapacitor/*` | MobSF | Warning/Info | Justificado (falso positivo) | Código de plugins de Capacitor (cámara, archivos), no del proyecto. Los logs del puente están apagados (`loggingBehavior: 'none'`, F6). Las "strings hardcoded" son nombres de claves/constantes de las librerías. |
| Insecure Random Number Generator | MobSF | Warning | Justificado (falso positivo) | Aparece solo en `org/junit/.../Ordering.java`, librería de pruebas del build debug; el código propio solo usa `Math.random` como respaldo del `clientId` (identificador de sincronización, no un secreto) cuando no existe `crypto.randomUUID`. |
| Posibles secretos hardcodeados (161 cadenas) | MobSF | Warning | Justificado (falso positivo) | Todas son hashes hexadecimales de 40 caracteres (SHA-1) de librerías y del bundle; ninguna es credencial. El APK no contiene JWT_SECRET ni contraseñas (la API no se empaqueta). |
| Cordova config.xml `<access origin="*"/>` | MobSF | Warning | Justificado | Valor por defecto de Capacitor para el WebView; la red real la restringen CORS del servidor (`CORS_ORIGIN`) y `network_security_config`. |
| Source maps (.map) empaquetados en assets | MobSF | Warning | Justificado | La configuración `android` de Angular usa `sourceMap: true` y `optimization: false` a propósito para depurar (build de desarrollo). El build de producción (`--configuration production`) no genera source maps. |
| Sinks `innerHTML`/`document.write` en JS | MobSF | Warning | Justificado (falso positivo) | Aparecen en chunks de Angular/Ionic/Stencil (framework). `grep` en `src/` no encuentra `innerHTML`, `bypassSecurity*` ni `document.write` propios. |
| URL HTTP en claro dentro del JS | MobSF | Warning | Justificado | `environment.android.ts` apunta a `http://10.0.2.2:3000` (desarrollo) y los demás son URLs de comentarios/documentación de librerías (`chunk-PAVPBMUD.js`, `core-js`). |
| The App logs information | MobSF | Info | Justificado | Logging de librerías de Capacitor; sin información sensible (ver `loggingBehavior`). |
| Permisos de ubicación (hotspot) | MobSF | Hotspot | Justificado | Necesarios para la función F2 (GPS de la tarea); se piden en tiempo de ejecución. |
| Rate limit por IP bloquea también un login correcto con el cupo agotado | Pentest manual | Bajo | Justificado (riesgo aceptado) | Compromiso conocido de limitar por IP (posible bloqueo de una IP compartida durante 15 min); protege contra fuerza bruta. Detrás de un proxy se configura `TRUST_PROXY` para que cuente la IP real del cliente. |
| Sin Content-Security-Policy en `src/index.html` de la app | Observación propia | Info | Pendiente (mejora opcional) | MobSF/ZAP no lo marcan; añadir una CSP al WebView sería una mejora futura (no se cambió para no arriesgar la app sin pruebas en dispositivo). |

## Qué no se probó / límites

- El escaneo ZAP usó una instancia de la misma API en el puerto 3100 con clima/dirección y JSONPlaceholder simulados, para no enviar tráfico a terceros. `/tasks/import` se escaneó contra esa simulación.
- No se hizo análisis dinámico de la app (MobSF dinámico) ni pruebas con intercepción de tráfico en el emulador.
- El token de ZAP dura 1 h (suficiente: el escaneo tardó menos de 2 minutos).
