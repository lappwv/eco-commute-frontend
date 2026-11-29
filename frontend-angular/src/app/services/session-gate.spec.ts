import { sessionGate } from './session-gate';

describe('sessionGate', () => {
  afterEach(() => {
    sessionGate.release();
  });

  it('emite de inmediato cuando la compuerta está abierta', () => {
    sessionGate.release();
    expect(sessionGate.isReady).toBeTrue();

    let emitted = false;
    sessionGate.whenReady().subscribe(() => {
      emitted = true;
    });
    expect(emitted).toBeTrue();
  });

  it('retiene las suscripciones en hold() y las libera al llamar release()', () => {
    sessionGate.hold();
    expect(sessionGate.isReady).toBeFalse();

    let emitted = false;
    sessionGate.whenReady().subscribe(() => {
      emitted = true;
    });
    expect(emitted).toBeFalse();

    sessionGate.release();
    expect(sessionGate.isReady).toBeTrue();
    expect(emitted).toBeTrue();
  });
});
