# Mediciones de rendimiento: final-a

- Fecha: 2026-12-05T03:18:56.923Z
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
| am start -W TotalTime (ms) | 960 |
| am start -W WaitTime (ms) | 967 |
| Hasta ver la lista de tareas (ms desde navegación) | 1035 |
| DOMContentLoaded (ms) | 426 |
| load (ms) | 429.4 |
| First Contentful Paint (ms) | 683.1 |
| Largest Contentful Paint (ms) | 1067.7 |
| Respuesta de GET /tasks (ms) | 782.5 |
| Arranque de Angular: FCP - load (ms) | 263.8 |
| JSHeapUsedSize (MB) | 5.3 |

## 3. Memoria (PSS)

| Métrica | Valor |
|---|---|
| Proceso de la app (MB) | 112.8 |
| Otros procesos WebView (zygote/sandbox) (MB) | 4.6 |
| Total (MB) | 117.7 |

## 4. Fluidez (scroll de 20 gestos)

| Métrica | Valor |
|---|---|
| Frames | 299 |
| Janky frames | 5 (1.7%) |
| p50 / p90 / p95 / p99 (ms) | 17 / 20 / 20 / 22 |

## Muestras individuales

- Arranque (TotalTime ms): 1450, 937, 957, 1198, 960, 1337, 838
- Hasta la lista (ms): 1341.2, 959.8, 957.7, 1166.1, 1035, 1165.2, 978.7
- Memoria total (MB): 115.7, 118.1, 117.7, 118, 116.7, 115, 117.7
- Janky % por serie: 1.65, 1.68, 1.67
