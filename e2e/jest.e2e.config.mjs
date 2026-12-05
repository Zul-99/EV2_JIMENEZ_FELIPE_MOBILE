// Config de Jest SOLO para las pruebas E2E (Appium). El `npx jest` de la raíz no las ejecuta
// (su testMatch es src/**/*.spec.ts y además ignora /e2e/).
// Se ejecuta con ESM nativo (--experimental-vm-modules, ver el script test:e2e) porque webdriverio 10 es ESM puro.
const avd = process.env.E2E_AVD || 'emulador';

export default {
  rootDir: '.',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/specs/**/*.e2e.mjs'],
  transform: {},
  // Cada caso puede esperar GPS, red, cámara y sincronización: los tiempos son largos a propósito.
  testTimeout: 180000,
  reporters: [
    'default',
    ['jest-junit', {
      outputDirectory: process.env.E2E_JUNIT_DIR || '<rootDir>/resultados',
      outputName: process.env.E2E_JUNIT_NAME || `${avd}.xml`,
      suiteName: `e2e ${avd}`,
      classNameTemplate: `${avd}`,
      titleTemplate: '{title}',
    }],
  ],
};
