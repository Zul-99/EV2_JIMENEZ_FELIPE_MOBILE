import type { Config } from 'jest';
import presets from 'jest-preset-angular/presets/index.js';

const preset = presets.createCjsPreset({ tsconfig: '<rootDir>/tsconfig.spec.json' });

const config: Config = {
  ...preset,
  setupFilesAfterEnv: ['<rootDir>/setup-jest.ts'],
  // ionicons solo declara la condición "import" en sus exports; Jest (CJS) no la resuelve.
  moduleNameMapper: {
    '^ionicons/components/ion-icon\\.js$': '<rootDir>/node_modules/ionicons/components/ion-icon.js',
  },
  testMatch: ['<rootDir>/src/**/*.spec.ts'],
  // Las pruebas E2E (Appium) viven en e2e/ con su propio Jest y package.json: no se ejecutan aquí.
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/e2e/'],
  transformIgnorePatterns: [
    'node_modules/(?!.*\\.mjs$|@ionic|@stencil|ionicons|@capacitor|@aparajita|@angular|rxjs|tslib)',
  ],
};

export default config;
