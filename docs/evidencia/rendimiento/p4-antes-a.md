# Mediciones de rendimiento: p4-antes-a

- Fecha: 2026-12-05T03:33:22.601Z
- Emulador: sdk_gphone_x86_64, Android 11 (API 30); WebView com.google.android.webview, 139.0.7258.158
- Repeticiones de arranque: 5 (mediana); series de scroll: 3 (mediana)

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
| am start -W TotalTime (ms) | 900 |
| am start -W WaitTime (ms) | 901 |
| Hasta ver la lista de tareas (ms desde navegación) | 979.6 |
| DOMContentLoaded (ms) | 404.6 |
| load (ms) | 412.4 |
| First Contentful Paint (ms) | 808 |
| Largest Contentful Paint (ms) | 836 |
| Respuesta de GET /tasks (ms) | 744.7 |
| Arranque de Angular: FCP - load (ms) | 400.2 |
| JSHeapUsedSize (MB) | 7.3 |

## 3. Memoria (PSS)

| Métrica | Valor |
|---|---|
| Proceso de la app (MB) | 128.3 |
| Otros procesos WebView (zygote/sandbox) (MB) | 144.2 |
| Total (MB) | 273 |

## 4. Fluidez (scroll de 20 gestos)

| Métrica | Valor |
|---|---|
| Frames | 961 |
| Janky frames | 876 (91.2%) |
| p50 / p90 / p95 / p99 (ms) | 18 / 21 / 22 / 26 |

## Muestras individuales

- Arranque (TotalTime ms): 954, 1036, 821, 900, 878
- Hasta la lista (ms): 1269.1, 970.4, 980.7, 954.8, 979.6
- Memoria total (MB): 258.3, 269.9, 273.1, 273.1, 273
- Janky % por serie: 91.88, 91.16, 91.02
