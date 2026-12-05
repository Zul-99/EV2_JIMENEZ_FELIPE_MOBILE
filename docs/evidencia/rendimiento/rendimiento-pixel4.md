# F9 - Rendimiento en Pixel_4 (API 30) (sdk_gphone_x86_64, Android 11 (API 30))

Cada configuración se midió en 2 rondas, cada una con el emulador recién arrancado y con el orden de las configuraciones invertido entre rondas (para que la deriva del emulador no favorezca a ninguna). En cada ronda: mediana de 5 arranques en frío (la memoria se mide tras cada arranque) y de 3 series de scroll de 20 gestos sobre una lista de 43 tareas (22 con foto). La tabla muestra el promedio de las medianas de las rondas y, entre paréntesis, el cambio frente a la primera columna (negativo = mejora: menos tiempo, peso o frames lentos). El tamaño del APK es de una compilación desde cero.

| Métrica | Antes (android sin optimizar) | Después (build optimizado + 2.º plano + lista ligera) |
|---|---|---|
| Web (www/) sin comprimir (MiB) | 8.96 | 1.51 (-83.1 %) |
| Web (www/) comprimida en el APK (MiB) | 2.64 | 0.65 (-75.4 %) |
| APK debug (MiB) | 10.98 | 8.98 (-18.2 %) |
| JS total (MiB) | 2.82 | 1.17 (-58.5 %) |
| Archivos JS | 51 | 39 (-23.5 %) |
| Source maps (MiB) | 5.83 | 0 (-100 %) |
| Arranque: TotalTime (ms) | 914.5 | 919.5 (+0.5 %) |
| Arranque: WaitTime (ms) | 916 | 927.5 (+1.3 %) |
| Hasta ver la lista de tareas (ms) | 980.8 | 921.45 (-6.1 %) |
| First Contentful Paint (ms) | 808 | 670 (-17.1 %) |
| Arranque de Angular: FCP - load (ms) | 384.25 | 333.35 (-13.2 %) |
| DOMContentLoaded (ms) | 408.35 | 338.7 (-17.1 %) |
| load (ms) | 413.25 | 341.15 (-17.4 %) |
| JSHeapUsedSize (MiB) | 7.3 | 7.15 (-2.1 %) |
| Memoria app (PSS MiB) | 128 | 127.45 (-0.4 %) |
| Memoria total (PSS MiB) | 272.7 | 266.05 (-2.4 %) |
| Janky frames al hacer scroll (%) | 91.25 | 57.15 (-37.4 %) |
| Frame p50 (ms) | 18 | 17.5 (-2.8 %) |
| Frame p90 (ms) | 21.5 | 20 (-7 %) |
| Frame p95 (ms) | 23 | 21 (-8.7 %) |
| Frame p99 (ms) | 27.5 | 25 (-9.1 %) |

Rondas: Antes (android sin optimizar) = p4-antes-a,p4-antes-b; Después (build optimizado + 2.º plano + lista ligera) = p4-final-a,p4-final-b. Detalle por ronda en esos .md/.json; salidas crudas en `crudo/`.
