# Mediciones de rendimiento: build-b

- Fecha: 2026-12-05T03:24:40.978Z
- Emulador: Pixel_6, Android 13 (API 33); WebView com.google.android.webview, 109.0.5414.123
- Repeticiones de arranque: 7 (mediana); series de scroll: 3 (mediana)

## 1. Tamaño

| Métrica | Valor |
|---|---|
| Web dentro del APK, sin comprimir (MB) | 1.51 |
| Web dentro del APK, comprimida (MB) | 0.65 |
| Archivos web | 46 |
| JS (archivos / MB) | 39 / 1.17 |
| Source maps (archivos / MB) | 0 / 0 |
| APK debug (MB) | 8.98 |
| JS: main-KC4IOK3K.js | 929.2 KB |
| JS: chunk-KS4AUMYG.js | 92.1 KB |
| JS: chunk-BUequKNI.js | 42.1 KB |
| JS: chunk-7WcvkKlU.js | 37.3 KB |
| JS: chunk-DuQHGVks.js | 18.4 KB |
| JS: chunk-PARCQRHM.js | 18 KB |

## 2. Arranque en frío

| Métrica | Valor |
|---|---|
| am start -W TotalTime (ms) | 1032 |
| am start -W WaitTime (ms) | 1036 |
| Hasta ver la lista de tareas (ms desde navegación) | 1526.9 |
| DOMContentLoaded (ms) | 409.2 |
| load (ms) | 411.5 |
| First Contentful Paint (ms) | 1480.7 |
| Largest Contentful Paint (ms) | 1598.7 |
| Respuesta de GET /tasks (ms) | 1270.6 |
| Arranque de Angular: FCP - load (ms) | 1060.2 |
| JSHeapUsedSize (MB) | 5.5 |

## 3. Memoria (PSS)

| Métrica | Valor |
|---|---|
| Proceso de la app (MB) | 113.1 |
| Otros procesos WebView (zygote/sandbox) (MB) | 4.5 |
| Total (MB) | 117.8 |

## 4. Fluidez (scroll de 20 gestos)

| Métrica | Valor |
|---|---|
| Frames | 302 |
| Janky frames | 5 (1.7%) |
| p50 / p90 / p95 / p99 (ms) | 20 / 23 / 24 / 32 |

## Muestras individuales

- Arranque (TotalTime ms): 1385, 908, 920, 1032, 1050, 1429, 873
- Hasta la lista (ms): 1833.5, 1525.3, 1444.4, 1608.9, 1177.9, 1570.9, 1526.9
- Memoria total (MB): 116.1, 117.9, 117.7, 118.2, 117.8, 115.1, 117.9
- Janky % por serie: 1.67, 0.99, 2.98
