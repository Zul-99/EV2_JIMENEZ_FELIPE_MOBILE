<#
.SYNOPSIS
  Ejecuta la suite E2E (Appium + webdriverio + Jest) en una matriz de emuladores Android, uno a la vez.

.DESCRIPTION
  Para cada AVD: arranca el emulador, espera el arranque, instala el APK debug, arranca Appium si no corre,
  ejecuta la suite y guarda los resultados en docs/evidencia/e2e/<avd>.xml (JUnit) y <avd>.txt (consola);
  después apaga el emulador. Al final detiene Appium si lo arrancó este script.

  Requisitos: Node 22+, Appium 3/4 con el driver uiautomator2 instalado, la API en http://localhost:3000,
  `cd e2e; npm install` hecho y el APK compilado (o usar -Compilar).
  La contraseña del admin demo se lee de ADMIN_DEMO_PASSWORD (variable de entorno) o, si no existe, de server/.env.
  Nunca se imprime ni se guarda.

.PARAMETER Avds
  Lista de AVDs (por defecto API 30, 33, 35 y 37).

.PARAMETER CamaraTrasera
  Cámara trasera del emulador. 'emulated' es la estable en este equipo; 'virtualscene' deja el
  preview congelado (Camera3-Stream "timestamp is not increasing") y la foto nunca se completa.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts/e2e-matriz.ps1 -Avds Pixel_6,Medium_Phone_API_37.0
#>
[CmdletBinding()]
param(
  [string[]]$Avds = @('Pixel_4', 'Pixel_6', 'Pixel_8_Pro', 'Medium_Phone_API_37.0'),
  [string]$CamaraTrasera = 'emulated',
  [switch]$Compilar,
  [int]$PuertoAppium = 4723,
  [int]$TimeoutBootSegundos = 420
)

# 'Continue': adb/appium escriben avisos en stderr (p. ej. `emu kill` sin emulador) y con 'Stop' PowerShell 5.1 los trata como error fatal.
# Los fallos importantes se detectan explícitamente con throw.
$ErrorActionPreference = 'Continue'
$raiz = Split-Path -Parent $PSScriptRoot
$sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } elseif ($env:ANDROID_SDK_ROOT) { $env:ANDROID_SDK_ROOT } else { Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
$adb = Join-Path $sdk 'platform-tools\adb.exe'
$emulador = Join-Path $sdk 'emulator\emulator.exe'
$apk = Join-Path $raiz 'android\app\build\outputs\apk\debug\app-debug.apk'
$salida = Join-Path $raiz 'docs\evidencia\e2e'
$serial = 'emulator-5554'
New-Item -ItemType Directory -Force $salida | Out-Null
New-Item -ItemType Directory -Force (Join-Path $raiz 'e2e\resultados') | Out-Null

# Appium necesita saber dónde está el SDK.
$env:ANDROID_HOME = $sdk
$env:ANDROID_SDK_ROOT = $sdk

# Contraseña del admin demo: del entorno o de server/.env (sin imprimirla).
if (-not $env:ADMIN_DEMO_PASSWORD -and -not $env:E2E_ADMIN_PASSWORD) {
  $envServidor = Join-Path $raiz 'server\.env'
  if (Test-Path $envServidor) {
    $linea = Get-Content $envServidor | Where-Object { $_ -match '^\s*ADMIN_DEMO_PASSWORD\s*=' } | Select-Object -First 1
    if ($linea) { $env:ADMIN_DEMO_PASSWORD = ($linea -replace '^\s*ADMIN_DEMO_PASSWORD\s*=\s*', '').Trim().Trim('"').Trim("'") }
  }
}
if (-not $env:ADMIN_DEMO_PASSWORD -and -not $env:E2E_ADMIN_PASSWORD) { throw 'Define ADMIN_DEMO_PASSWORD (o E2E_ADMIN_PASSWORD) o ponla en server/.env.' }

function Esperar-Api {
  try { $null = Invoke-RestMethod 'http://localhost:3000/health' -TimeoutSec 5 } catch { throw 'La API no responde en http://localhost:3000 (arráncala con npm run dev en server/).' }
}

function Apagar-Emulador {
  & $adb -s $serial emu kill 2>$null | Out-Null
  $limite = (Get-Date).AddSeconds(60)
  while ((Get-Date) -lt $limite -and (Get-Process qemu-system-x86_64 -ErrorAction SilentlyContinue)) { Start-Sleep 2 }
  Get-Process qemu-system-x86_64 -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
}

function Iniciar-Emulador([string]$avd) {
  Apagar-Emulador
  Write-Host "[$avd] arrancando emulador (camara trasera: $CamaraTrasera)..."
  # Ventana normal: con la ventana minimizada la cámara virtual del emulador puede no entregar frames.
  Start-Process -FilePath $emulador -ArgumentList @('-avd', $avd, '-port', '5554', '-no-snapshot', '-no-audio', '-no-boot-anim', '-camera-back', $CamaraTrasera) -WindowStyle Normal | Out-Null
  & $adb wait-for-device
  $limite = (Get-Date).AddSeconds($TimeoutBootSegundos)
  do {
    Start-Sleep 3
    $boot = (& $adb -s $serial shell getprop sys.boot_completed 2>$null) -join ''
  } until ($boot -match '1' -or (Get-Date) -gt $limite)
  if ($boot -notmatch '1') { throw "[$avd] el emulador no terminó de arrancar en $TimeoutBootSegundos s" }
  Start-Sleep 8
  & $adb -s $serial shell input keyevent 82 | Out-Null   # desbloquear pantalla
  foreach ($ajuste in 'window_animation_scale', 'transition_animation_scale', 'animator_duration_scale') {
    & $adb -s $serial shell settings put global $ajuste 0 | Out-Null
  }
}

# --- Compilación opcional del APK ---
if ($Compilar -or -not (Test-Path $apk)) {
  Write-Host 'Compilando APK debug...'
  Push-Location $raiz
  npx ng build --configuration android
  npx cap sync android
  Set-Location (Join-Path $raiz 'android')
  .\gradlew.bat assembleDebug
  Pop-Location
}
if (-not (Test-Path $apk)) { throw "No existe el APK: $apk" }
Esperar-Api

# --- Appium ---
$appiumPropio = $null
$appiumVivo = $false
try { $null = Invoke-RestMethod "http://127.0.0.1:$PuertoAppium/status" -TimeoutSec 3; $appiumVivo = $true } catch { }
if (-not $appiumVivo) {
  Write-Host 'Arrancando Appium (con descarga automática de chromedriver)...'
  $logAppium = Join-Path $raiz 'e2e\resultados\appium.log'
  # chromedriver_autodownload: cada emulador trae un WebView distinto y Appium baja el chromedriver que corresponde.
  $appiumPropio = Start-Process -FilePath 'cmd.exe' -ArgumentList @('/c', "appium --port $PuertoAppium --allow-insecure=uiautomator2:chromedriver_autodownload --log `"$logAppium`"") -WindowStyle Hidden -PassThru
  $limite = (Get-Date).AddSeconds(60)
  do { Start-Sleep 2; try { $null = Invoke-RestMethod "http://127.0.0.1:$PuertoAppium/status" -TimeoutSec 3; $appiumVivo = $true } catch { } } until ($appiumVivo -or (Get-Date) -gt $limite)
  if (-not $appiumVivo) { throw 'Appium no arrancó' }
} else {
  Write-Host 'Appium ya estaba corriendo: se reutiliza (debe haberse iniciado con --allow-insecure=uiautomator2:chromedriver_autodownload).'
}

# --- Matriz ---
$resumen = @()
try {
  foreach ($avd in $Avds) {
    $etiqueta = $avd
    $txt = Join-Path $salida "$etiqueta.txt"
    $inicio = Get-Date
    $codigo = 99
    try {
      Iniciar-Emulador $avd
      $version = ((& $adb -s $serial shell getprop ro.build.version.release) -join '').Trim()
      $sdkInt = ((& $adb -s $serial shell getprop ro.build.version.sdk) -join '').Trim()
      Write-Host "[$avd] Android $version (API $sdkInt): instalando APK..."
      & $adb -s $serial install -r $apk | Out-Null

      $env:E2E_AVD = $avd
      $env:E2E_UDID = $serial
      $env:E2E_PLATFORM_VERSION = $version
      $env:E2E_APPIUM_PORT = "$PuertoAppium"
      $env:E2E_JUNIT_DIR = $salida
      $env:E2E_JUNIT_NAME = "$etiqueta.xml"
      $env:E2E_CAPTURAS = $salida
      "Emulador: $avd | Android $version (API $sdkInt) | camara trasera: $CamaraTrasera | $(Get-Date -Format s)" | Set-Content $txt -Encoding utf8
      Write-Host "[$avd] ejecutando suite E2E..."
      Push-Location (Join-Path $raiz 'e2e')
      # La consola de Jest escribe en stderr: se redirige dentro de cmd para no convertirla en error de PowerShell.
      cmd /c "npm run test:e2e >> `"$txt`" 2>&1"
      $codigo = $LASTEXITCODE
      Pop-Location
    } catch {
      Write-Warning "[$avd] error de la matriz: $_"
      "ERROR DE LA MATRIZ: $_" | Add-Content $txt -Encoding utf8
      if ((Get-Location).Path -like '*\e2e') { Pop-Location }
    } finally {
      Apagar-Emulador
    }
    $resumen += [pscustomobject]@{ AVD = $avd; Android = $version; Resultado = $(if ($codigo -eq 0) { 'OK' } else { "FALLOS (codigo $codigo)" }); Duracion = ('{0:mm\:ss}' -f ((Get-Date) - $inicio)) }
  }
} finally {
  Apagar-Emulador
  if ($appiumPropio) {
    Write-Host 'Deteniendo Appium...'
    & taskkill /PID $appiumPropio.Id /T /F 2>$null | Out-Null
  }
}

Write-Host ''
Write-Host 'Resumen de la matriz E2E:'
$resumen | Format-Table -AutoSize
$resumen | Format-Table -AutoSize | Out-String | Set-Content (Join-Path $salida 'resumen.txt') -Encoding utf8
