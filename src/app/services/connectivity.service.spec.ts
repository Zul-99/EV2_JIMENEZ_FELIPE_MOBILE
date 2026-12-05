import { TestBed } from '@angular/core/testing';
import { APP_LIFECYCLE, ConnectivityService, NETWORK } from './connectivity.service';

describe('ConnectivityService', () => {
  const montar = (red: object, ciclo: object) => {
    TestBed.configureTestingModule({
      providers: [{ provide: NETWORK, useValue: red }, { provide: APP_LIFECYCLE, useValue: ciclo }],
    });
    return TestBed.inject(ConnectivityService);
  };
  const cicloVacio = { onResume: async () => undefined, onPause: async () => undefined };

  it('reads the initial network status and follows its changes', async () => {
    let avisar!: (e: { connected: boolean }) => void;
    const servicio = montar({
      getStatus: async () => ({ connected: false }),
      onChange: async (cb: typeof avisar) => { avisar = cb; },
    }, cicloVacio);
    expect(servicio.enLinea()).toBe(true); // por defecto, hasta saber
    await Promise.resolve();
    await Promise.resolve();
    expect(servicio.enLinea()).toBe(false);
    avisar({ connected: true });
    expect(servicio.enLinea()).toBe(true);
  });

  it('follows pause and resume of the app', () => {
    let reanudar!: () => void;
    let pausar!: () => void;
    const servicio = montar({ getStatus: async () => ({ connected: true }), onChange: async () => undefined }, {
      onResume: async (cb: () => void) => { reanudar = cb; },
      onPause: async (cb: () => void) => { pausar = cb; },
    });
    pausar();
    expect(servicio.enPrimerPlano()).toBe(false);
    reanudar();
    expect(servicio.enPrimerPlano()).toBe(true);
  });

  it('survives plugins that fail', () => {
    const servicio = montar({
      getStatus: () => Promise.reject(new Error('sin plugin')),
      onChange: () => { throw new Error('sin plugin'); },
    }, { onResume: () => Promise.reject(new Error('x')), onPause: () => { throw new Error('x'); } });
    expect(servicio.enLinea()).toBe(true);
    expect(servicio.enPrimerPlano()).toBe(true);
  });
});
