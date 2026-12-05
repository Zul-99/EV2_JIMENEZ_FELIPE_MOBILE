# Bug 6 - Barra de estado ilegible en Android 16 (API 37)

## Síntoma

En el AVD `Medium_Phone_API_37.0` la hora y los iconos de la barra de estado de Android casi no se veían sobre la
barra superior de la app ("Mis tareas"). En API 33 y 35 se veía bien.

Evidencia: `bug6-api37-antes.png` (la del usuario) y `bug6-api37-antes-reproducido.png` (captura a resolución completa,
`adb exec-out screencap -p`).

## Herramienta

- `android/variables.gradle`: `targetSdkVersion = 36`. Desde Android 15 (targetSdk 35+) el modo edge-to-edge es el
  predeterminado y en Android 16 (API 36+) ya no se puede desactivar: la app siempre se dibuja bajo las barras del sistema.
- `chrome://inspect` equivalente: se reenvió el puerto de DevTools del WebView
  (`adb forward tcp:9222 localabstract:webview_devtools_remote_<pid>`) y se evaluó JavaScript en la página con el
  protocolo CDP (Node, `Runtime.evaluate`). Resultado antes y después del arreglo:

  | Medición | Valor |
  |---|---|
  | `<meta viewport>` | `viewport-fit=cover, ...` (ya estaba en `src/index.html`) |
  | `env(safe-area-inset-top)` | `24px` (llega con valor) |
  | `--ion-safe-area-top` | `24px` |
  | Top de `ion-toolbar` | dentro de la zona segura (título dibujado bajo la barra de estado) |
  | WebView | Chrome 145 (>= 140: respeta `viewport-fit=cover`) |

- La captura reproducida muestra que **el layout era correcto**: el `ion-header` ya tenía su relleno superior de 24 dp
  (zona segura) y no quedaba tapado por la barra de estado.

## Causa

No era un solapamiento: era un problema de **contraste**. La app usa siempre el tema oscuro (`dark.always.css`), pero el
estilo de iconos de las barras del sistema estaba en `DEFAULT` (plugin `SystemBars` de Capacitor 8), que sigue el
tema del *sistema* (claro en el AVD). Resultado: hora, señal y batería en color oscuro sobre el fondo azul oscuro de la
app. En API 33/35 el WebView (< 140 en API 33) recibe las barras como relleno nativo sobre el fondo blanco de la
ventana, por eso allí la hora oscura sí se leía.

El error de Logcat `Error injecting safe area CSS: TypeError: Cannot read property 'style' of null` viene del
`insetsHandling: 'css'` (valor por defecto): el plugin inyecta JavaScript que usa `document.documentElement` antes
de que el documento exista. Es inofensivo, pero se evita.

## Corrección

`capacitor.config.ts`:

```ts
plugins: {
  SystemBars: {
    style: 'DARK',                    // iconos/hora claros sobre fondo oscuro
    insetsHandling: 'native',         // recomendado por Capacitor 8: sin inyección JS (adiós al error 'style' of null)
    initialViewportFitValueHint: 'cover', // coincide con index.html; evita el salto de layout inicial
  },
},
```

`android/app/src/main/res/values/styles.xml` (+ `windowBackgroundDark` en `ic_launcher_background.xml`):
`android:windowBackground` oscuro (`#06112B`) en `AppTheme.NoActionBar`. Con WebView < 140 (API 33: WebView 109) las
barras del sistema se rellenan con el color de fondo de la ventana; sin esto, `style: 'DARK'` dejaba la hora blanca sobre
fondo blanco (regresión detectada y corregida al verificar en API 33).

## Verificación

- `bug6-api37-despues.png`: API 37, hora, señal, wifi y batería en blanco legible; el header sigue bajo la zona segura.
- `bug6-api33-despues.png`: API 33 (WebView 109), barra de estado oscura con iconos claros, sin regresión.
- Las capturas de la matriz E2E (`docs/evidencia/e2e/*-01-login-ok-lista.png`) muestran lo mismo en API 30/35.
