import { setupZonelessTestEnv } from 'jest-preset-angular/setup-env/zoneless';

setupZonelessTestEnv();

// jsdom no implementa `window.matchMedia`, que consultan componentes de Ionic (ion-menu, ion-split-pane).
if (!window.matchMedia) {
  window.matchMedia = (query: string): MediaQueryList =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }) as MediaQueryList;
}

// Se limpia el almacenamiento antes de cada test. Preferences (el token de sesión) usa localStorage
// en jsdom, y un token de un test no debe aparecer en el siguiente.
beforeEach(() => {
  localStorage.clear();
});
