# Mediciones de rendimiento: antes-a

- Fecha: 2026-12-05T03:13:04.011Z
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
| am start -W TotalTime (ms) | 1017 |
| am start -W WaitTime (ms) | 1019 |
| Hasta ver la lista de tareas (ms desde navegación) | 1630.8 |
| DOMContentLoaded (ms) | 512.6 |
| load (ms) | 517.6 |
| First Contentful Paint (ms) | 1557.5 |
| Largest Contentful Paint (ms) | 1748.8 |
| Respuesta de GET /tasks (ms) | 1378.1 |
| Arranque de Angular: FCP - load (ms) | 1074.4 |
| JSHeapUsedSize (MB) | 6.9 |

## 3. Memoria (PSS)

| Métrica | Valor |
|---|---|
| Proceso de la app (MB) | 114.7 |
| Otros procesos WebView (zygote/sandbox) (MB) | 4.4 |
| Total (MB) | 119.2 |

## 4. Fluidez (scroll de 20 gestos)

| Métrica | Valor |
|---|---|
| Frames | 307 |
| Janky frames | 4 (1.3%) |
| p50 / p90 / p95 / p99 (ms) | 20 / 21 / 21 / 32 |

## Muestras individuales

- Arranque (TotalTime ms): 1594, 890, 1017, 847, 1216, 1113, 961
- Hasta la lista (ms): 1986.5, 1630.8, 1766.8, 1573.3, 1610.9, 1381.8, 1675.4
- Memoria total (MB): 117, 120, 118.5, 119.2, 115.9, 119.6, 120.1
- Janky % por serie: 1.3, 2.34, 1.3
