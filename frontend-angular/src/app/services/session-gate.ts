import { BehaviorSubject, Observable, filter, map, race, take, timer } from 'rxjs';

/**
 * Coordina el cambio del token demo por un JWT real al iniciar la app.
 * Mientras AuthService pide el JWT real, las llamadas al backend esperan (como maximo MAX_WAIT_MS)
 * para no salir con el token demo y recibir 401. Es estado de modulo, sin inyeccion de dependencias,
 * porque el interceptor no puede inyectar AuthService (dependencia circular).
 */
// Un poco mas que el timeout del login silencioso (8000 ms) en AuthService
const MAX_WAIT_MS = 9000;
const ready = new BehaviorSubject<boolean>(true);

export const sessionGate = {
  hold(): void {
    ready.next(false);
  },
  release(): void {
    ready.next(true);
  },
  get isReady(): boolean {
    return ready.value;
  },
  whenReady(): Observable<void> {
    return race(ready.pipe(filter(Boolean), take(1)), timer(MAX_WAIT_MS)).pipe(
      take(1),
      map(() => undefined)
    );
  }
};
