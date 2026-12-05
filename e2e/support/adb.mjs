// Comandos adb contra el emulador de las pruebas (airplane mode, permisos, GPS simulado...).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.mjs';

const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT
  || path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk');
const adbBin = process.env.ADB || path.join(sdk, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb');

export function adb(...args) {
  return execFileSync(adbBin, ['-s', config.udid, ...args], { encoding: 'utf8', timeout: 60000 }).trim();
}

export const shell = (...args) => adb('shell', ...args);

/** Ubicación GPS simulada del emulador (consola del emulador: `geo fix <lon> <lat>`). */
export function fijarGps(latitud, longitud) {
  adb('emu', 'geo', 'fix', String(longitud), String(latitud));
}

export function modoAvion(activo) {
  try {
    shell('cmd', 'connectivity', 'airplane-mode', activo ? 'enable' : 'disable');
  } catch {
    // Respaldo para versiones sin el comando: apagar Wi-Fi y datos.
    shell('svc', 'wifi', activo ? 'disable' : 'enable');
    shell('svc', 'data', activo ? 'disable' : 'enable');
  }
}

const PERMISOS_UBICACION = ['android.permission.ACCESS_FINE_LOCATION', 'android.permission.ACCESS_COARSE_LOCATION'];

export function permisosUbicacion(conceder) {
  for (const p of PERMISOS_UBICACION) {
    shell('pm', conceder ? 'grant' : 'revoke', config.appPackage, p);
  }
}

export function sdkDelDispositivo() {
  return Number(shell('getprop', 'ro.build.version.sdk'));
}

/** Captura de pantalla completa del dispositivo (con barras del sistema) con `adb exec-out screencap`. */
export function capturaPantalla(archivo) {
  const png = execFileSync(adbBin, ['-s', config.udid, 'exec-out', 'screencap', '-p'], { maxBuffer: 64 * 1024 * 1024 });
  fs.mkdirSync(path.dirname(archivo), { recursive: true });
  fs.writeFileSync(archivo, png);
}
