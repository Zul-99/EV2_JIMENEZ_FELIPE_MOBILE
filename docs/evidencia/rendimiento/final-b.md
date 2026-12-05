# Mediciones de rendimiento: final-b

- Fecha: 2026-12-05T03:21:51.041Z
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
| JS: main-FYWI2K3Y.js | 929.2 KB |
| JS: chunk-KS4AUMYG.js | 92.1 KB |
| JS: chunk-VpgL1PWP.js | 42.1 KB |
| JS: chunk-7WcvkKlU.js | 37.3 KB |
| JS: chunk-CDESWY2t.js | 18.4 KB |
| JS: chunk-PARCQRHM.js | 18 KB |

## 2. Arranque en frío

| Métrica | Valor |
|---|---|
| am start -W TotalTime (ms) | 933 |
| am start -W WaitTime (ms) | 934 |
| Hasta ver la lista de tareas (ms desde navegación) | 1027.1 |
| DOMContentLoaded (ms) | 382.5 |
| load (ms) | 384.8 |
| First Contentful Paint (ms) | 687.8 |
| Largest Contentful Paint (ms) | 1095.4 |
| Respuesta de GET /tasks (ms) | 765.4 |
| Arranque de Angular: FCP - load (ms) | 273.7 |
| JSHeapUsedSize (MB) | 5.3 |

## 3. Memoria (PSS)

| Métrica | Valor |
|---|---|
| Proceso de la app (MB) | 113.4 |
| Otros procesos WebView (zygote/sandbox) (MB) | 4.5 |
| Total (MB) | 118.1 |

## 4. Fluidez (scroll de 20 gestos)

| Métrica | Valor |
|---|---|
| Frames | 300 |
| Janky frames | 5 (1.7%) |
| p50 / p90 / p95 / p99 (ms) | 17 / 19 / 20 / 22 |

## Muestras individuales

- Arranque (TotalTime ms): 1375, 914, 933, 1166, 931, 1176, 829
- Hasta la lista (ms): 1272.4, 997.4, 1013, 1196.5, 937.6, 1238, 1027.1
- Memoria total (MB): 117.1, 119.2, 119.1, 118.3, 117.6, 118, 118.1
- Janky % por serie: 1.88, 1.67, 1.68
