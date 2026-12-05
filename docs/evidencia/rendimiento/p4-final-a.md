# Mediciones de rendimiento: p4-final-a

- Fecha: 2026-12-05T03:36:14.312Z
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
| am start -W TotalTime (ms) | 904 |
| am start -W WaitTime (ms) | 916 |
| Hasta ver la lista de tareas (ms desde navegación) | 953.9 |
| DOMContentLoaded (ms) | 359.2 |
| load (ms) | 362.7 |
| First Contentful Paint (ms) | 700 |
| Largest Contentful Paint (ms) | 804 |
| Respuesta de GET /tasks (ms) | 646.5 |
| Arranque de Angular: FCP - load (ms) | 346.3 |
| JSHeapUsedSize (MB) | 7.2 |

## 3. Memoria (PSS)

| Métrica | Valor |
|---|---|
| Proceso de la app (MB) | 127.7 |
| Otros procesos WebView (zygote/sandbox) (MB) | 138.2 |
| Total (MB) | 266.3 |

## 4. Fluidez (scroll de 20 gestos)

| Métrica | Valor |
|---|---|
| Frames | 959 |
| Janky frames | 589 (61.5%) |
| p50 / p90 / p95 / p99 (ms) | 18 / 20 / 20 / 22 |

## Muestras individuales

- Arranque (TotalTime ms): 1120, 1228, 904, 898, 825
- Hasta la lista (ms): 1154.8, 1038.3, 953.9, 873.5, 850.3
- Memoria total (MB): 251.8, 261.3, 274, 266.3, 266.5
- Janky % por serie: 76.96, 61.48, 52.24
