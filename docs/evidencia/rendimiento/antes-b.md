# Mediciones de rendimiento: antes-b

- Fecha: 2026-12-05T03:27:38.186Z
- Emulador: Pixel_6, Android 13 (API 33); WebView com.google.android.webview, 109.0.5414.123
- Repeticiones de arranque: 7 (mediana); series de scroll: 3 (mediana)

## 1. Tamaño

| Métrica | Valor |
|---|---|
| Web dentro del APK, sin comprimir (MB) | 8.96 |
| Web dentro del APK, comprimida (MB) | 2.64 |
| Archivos web | 110 |
| JS (archivos / MB) | 51 / 2.82 |
| Source maps (archivos / MB) | 53 / 5.83 |
| APK debug (MB) | 10.98 |
| JS: chunk-PAVPBMUD.js | 2309.3 KB |
| JS: core-js-BFU4KQSO.js | 138.7 KB |
| JS: home.page-VOTJ4CT5.js | 99.5 KB |
| JS: chunk-ETZFPO3Y.js | 56.4 KB |
| JS: chunk-XTW5DMTN.js | 32.3 KB |
| JS: pwa-camera.entry-T5DIUHOK.js | 25.7 KB |

## 2. Arranque en frío

| Métrica | Valor |
|---|---|
| am start -W TotalTime (ms) | 1060 |
| am start -W WaitTime (ms) | 1062 |
| Hasta ver la lista de tareas (ms desde navegación) | 1304.7 |
| DOMContentLoaded (ms) | 519.5 |
| load (ms) | 522 |
| First Contentful Paint (ms) | 1231.1 |
| Largest Contentful Paint (ms) | 1398.1 |
| Respuesta de GET /tasks (ms) | 1035.8 |
| Arranque de Angular: FCP - load (ms) | 729.2 |
| JSHeapUsedSize (MB) | 6.7 |

## 3. Memoria (PSS)

| Métrica | Valor |
|---|---|
| Proceso de la app (MB) | 112.5 |
| Otros procesos WebView (zygote/sandbox) (MB) | 4.7 |
| Total (MB) | 117.5 |

## 4. Fluidez (scroll de 20 gestos)

| Métrica | Valor |
|---|---|
| Frames | 300 |
| Janky frames | 6 (2%) |
| p50 / p90 / p95 / p99 (ms) | 19 / 20 / 21 / 29 |

## Muestras individuales

- Arranque (TotalTime ms): 1323, 873, 911, 1060, 1154, 1277, 868
- Hasta la lista (ms): 1870.5, 1156.6, 1297.3, 1668.5, 1718.1, 1161, 1304.7
- Memoria total (MB): 116.4, 118.8, 118.1, 117, 116.3, 117.7, 117.5
- Janky % por serie: 2, 1.32, 2.01
