# Mediciones de rendimiento: p4-final-b

- Fecha: 2026-12-05T03:39:05.598Z
- Emulador: sdk_gphone_x86_64, Android 11 (API 30); WebView com.google.android.webview, 139.0.7258.158
- Repeticiones de arranque: 5 (mediana); series de scroll: 3 (mediana)

## 1. Tamaño

| Métrica | Valor |
|---|---|
| Web dentro del APK, sin comprimir (MB) | 1.51 |
| Web dentro del APK, comprimida (MB) | 0.65 |
| Archivos web | 46 |
| JS (archivos / MB) | 39 / 1.17 |
| Source maps (archivos / MB) | 0 / 0 |
| APK debug (MB) | 8.98 |
| JS: main-ES5ZD7KE.js | 929.2 KB |
| JS: chunk-KS4AUMYG.js | 92.1 KB |
| JS: chunk-DlDcl7kj.js | 42.2 KB |
| JS: chunk-7WcvkKlU.js | 37.3 KB |
| JS: chunk-CGYevOmR.js | 18.4 KB |
| JS: chunk-PARCQRHM.js | 18 KB |

## 2. Arranque en frío

| Métrica | Valor |
|---|---|
| am start -W TotalTime (ms) | 935 |
| am start -W WaitTime (ms) | 939 |
| Hasta ver la lista de tareas (ms desde navegación) | 889 |
| DOMContentLoaded (ms) | 318.2 |
| load (ms) | 319.6 |
| First Contentful Paint (ms) | 640 |
| Largest Contentful Paint (ms) | 668 |
| Respuesta de GET /tasks (ms) | 627.4 |
| Arranque de Angular: FCP - load (ms) | 320.4 |
| JSHeapUsedSize (MB) | 7.1 |

## 3. Memoria (PSS)

| Métrica | Valor |
|---|---|
| Proceso de la app (MB) | 127.2 |
| Otros procesos WebView (zygote/sandbox) (MB) | 138.5 |
| Total (MB) | 265.8 |

## 4. Fluidez (scroll de 20 gestos)

| Métrica | Valor |
|---|---|
| Frames | 957 |
| Janky frames | 505 (52.8%) |
| p50 / p90 / p95 / p99 (ms) | 17 / 20 / 22 / 28 |

## Muestras individuales

- Arranque (TotalTime ms): 1035, 1008, 854, 935, 812
- Hasta la lista (ms): 1071.1, 889, 880.1, 846, 897.9
- Memoria total (MB): 260.8, 270.9, 265.5, 265.8, 266.1
- Janky % por serie: 52.77, 82.48, 50.37
