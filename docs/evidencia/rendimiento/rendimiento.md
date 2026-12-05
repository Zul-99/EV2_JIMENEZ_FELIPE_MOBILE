# F9 - Rendimiento: antes y después (Pixel_6, Android 13 (API 33))

Cada configuración se midió en 2 rondas, cada una con el emulador recién arrancado y con el orden de las configuraciones invertido entre rondas (para que la deriva del emulador no favorezca a ninguna). En cada ronda: mediana de 7 arranques en frío (la memoria se mide tras cada arranque) y de 3 series de scroll de 20 gestos sobre una lista de 43 tareas (22 con foto). La tabla muestra el promedio de las medianas de las rondas y, entre paréntesis, el cambio frente a la primera columna (negativo = mejora: menos tiempo, peso o frames lentos). El tamaño del APK es de una compilación desde cero.

| Métrica | Antes (android sin optimizar) | 1. Build optimizado | 2. + perfil en 2.º plano, lista ligera |
|---|---|---|---|
| Web (www/) sin comprimir (MiB) | 8.96 | 1.51 (-83.1 %) | 1.51 (-83.1 %) |
| Web (www/) comprimida en el APK (MiB) | 2.64 | 0.65 (-75.4 %) | 0.65 (-75.4 %) |
| APK debug (MiB) | 10.98 | 8.98 (-18.2 %) | 8.98 (-18.2 %) |
| JS total (MiB) | 2.82 | 1.17 (-58.5 %) | 1.17 (-58.5 %) |
| Archivos JS | 51 | 39 (-23.5 %) | 39 (-23.5 %) |
| Source maps (MiB) | 5.83 | 0 (-100 %) | 0 (-100 %) |
| Arranque: TotalTime (ms) | 1038.5 | 1034 (-0.4 %) | 946.5 (-8.9 %) |
| Arranque: WaitTime (ms) | 1040.5 | 1037 (-0.3 %) | 950.5 (-8.6 %) |
| Hasta ver la lista de tareas (ms) | 1467.75 | 1494.35 (+1.8 %) | 1031.05 (-29.8 %) |
| First Contentful Paint (ms) | 1394.3 | 1472.75 (+5.6 %) | 685.45 (-50.8 %) |
| Arranque de Angular: FCP - load (ms) | 901.8 | 1042.45 (+15.6 %) | 268.75 (-70.2 %) |
| DOMContentLoaded (ms) | 516.05 | 441.2 (-14.5 %) | 404.25 (-21.7 %) |
| load (ms) | 519.8 | 443.8 (-14.6 %) | 407.1 (-21.7 %) |
| JSHeapUsedSize (MiB) | 6.8 | 5.45 (-19.9 %) | 5.3 (-22.1 %) |
| Memoria app (PSS MiB) | 113.6 | 112.3 (-1.1 %) | 113.1 (-0.4 %) |
| Memoria total (PSS MiB) | 118.35 | 117 (-1.1 %) | 117.9 (-0.4 %) |
| Janky frames al hacer scroll (%) | 1.65 | 1.7 (+3 %) | 1.7 (+3 %) |
| Frame p50 (ms) | 19.5 | 19.5 (0 %) | 17 (-12.8 %) |
| Frame p90 (ms) | 20.5 | 22 (+7.3 %) | 19.5 (-4.9 %) |
| Frame p95 (ms) | 21 | 22.5 (+7.1 %) | 20 (-4.8 %) |
| Frame p99 (ms) | 30.5 | 31 (+1.6 %) | 22 (-27.9 %) |

Rondas: Antes (android sin optimizar) = antes-a,antes-b; 1. Build optimizado = build-a,build-b; 2. + perfil en 2.º plano, lista ligera = final-a,final-b. Detalle por ronda en esos .md/.json; salidas crudas en `crudo/`.
