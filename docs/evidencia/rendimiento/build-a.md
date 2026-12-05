# Mediciones de rendimiento: build-a

- Fecha: 2026-12-05T03:16:02.480Z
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
| am start -W TotalTime (ms) | 1036 |
| am start -W WaitTime (ms) | 1038 |
| Hasta ver la lista de tareas (ms desde navegación) | 1461.8 |
| DOMContentLoaded (ms) | 473.2 |
| load (ms) | 476.1 |
| First Contentful Paint (ms) | 1464.8 |
| Largest Contentful Paint (ms) | 1629.1 |
| Respuesta de GET /tasks (ms) | 1254.1 |
| Arranque de Angular: FCP - load (ms) | 1024.7 |
| JSHeapUsedSize (MB) | 5.4 |

## 3. Memoria (PSS)

| Métrica | Valor |
|---|---|
| Proceso de la app (MB) | 111.5 |
| Otros procesos WebView (zygote/sandbox) (MB) | 4.7 |
| Total (MB) | 116.2 |

## 4. Fluidez (scroll de 20 gestos)

| Métrica | Valor |
|---|---|
| Frames | 300 |
| Janky frames | 5 (1.7%) |
| p50 / p90 / p95 / p99 (ms) | 19 / 21 / 21 / 30 |

## Muestras individuales

- Arranque (TotalTime ms): 1420, 838, 888, 1037, 1036, 1133, 842
- Hasta la lista (ms): 1882.4, 1461.8, 1445.5, 1609.4, 1413.9, 1087.1, 1514
- Memoria total (MB): 115, 117, 116.3, 116.2, 115.7, 116.2, 116.4
- Janky % por serie: 1.68, 1.67, 2.33
