# Mediciones de rendimiento: p4-antes-b

- Fecha: 2026-12-05T03:41:55.761Z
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
| am start -W TotalTime (ms) | 929 |
| am start -W WaitTime (ms) | 931 |
| Hasta ver la lista de tareas (ms desde navegación) | 982 |
| DOMContentLoaded (ms) | 412.1 |
| load (ms) | 414.1 |
| First Contentful Paint (ms) | 808 |
| Largest Contentful Paint (ms) | 836 |
| Respuesta de GET /tasks (ms) | 692.6 |
| Arranque de Angular: FCP - load (ms) | 368.3 |
| JSHeapUsedSize (MB) | 7.3 |

## 3. Memoria (PSS)

| Métrica | Valor |
|---|---|
| Proceso de la app (MB) | 127.7 |
| Otros procesos WebView (zygote/sandbox) (MB) | 144.2 |
| Total (MB) | 272.4 |

## 4. Fluidez (scroll de 20 gestos)

| Métrica | Valor |
|---|---|
| Frames | 957 |
| Janky frames | 874 (91.3%) |
| p50 / p90 / p95 / p99 (ms) | 18 / 22 / 24 / 29 |

## Muestras individuales

- Arranque (TotalTime ms): 1138, 944, 921, 929, 788
- Hasta la lista (ms): 1120, 1018.2, 867.9, 982, 917.4
- Memoria total (MB): 255.3, 267.3, 272.4, 273.1, 272.5
- Janky % por serie: 85.48, 91.33, 94.77
