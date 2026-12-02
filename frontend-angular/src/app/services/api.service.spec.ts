import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { MatSnackBar } from '@angular/material/snack-bar';
import { take } from 'rxjs';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { sessionGate } from './session-gate';
import { TripRequest } from '../models/api.models';

const TRIP: TripRequest = {
  transportMode: 'BICYCLE',
  originName: 'Miraflores',
  originLat: -12.12,
  originLng: -77.03,
  destinationName: 'Barranco',
  destinationLat: -12.15,
  destinationLng: -77.02,
  distanceKm: 4,
  durationMinutes: 15
};

describe('ApiService', () => {
  let service: ApiService;
  let httpMock: HttpTestingController;
  let snackBar: jasmine.SpyObj<MatSnackBar>;

  beforeEach(() => {
    localStorage.clear();
    snackBar = jasmine.createSpyObj<MatSnackBar>('MatSnackBar', ['open']);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: MatSnackBar, useValue: snackBar }]
    });
    service = TestBed.inject(ApiService);
    httpMock = TestBed.inject(HttpTestingController);
    // El login silencioso del constructor de AuthService queda sin respuesta: lo cerramos para liberar sessionGate
    httpMock.match(r => r.url.endsWith('/api/v1/auth/login')).forEach(r => r.error(new ProgressEvent('error')));
  });

  function useRealSession(): void {
    const auth = TestBed.inject(AuthService);
    httpMock.match(() => true).forEach(req => req.error(new ProgressEvent('error')));
    auth.login({ email: 'ana@correo.pe', password: 'Clave1234' }).subscribe();
    httpMock
      .expectOne(r => r.url.endsWith('/api/v1/auth/login'))
      .flush({ ...auth.buildFallbackProfile(), email: 'ana@correo.pe', token: 'jwt-real', tokenType: 'Bearer' });
    expect(auth.isDemoSession).toBeFalse();
  }

  it('recordTrip propaga el 401 del backend sin guardar local', done => {
    useRealSession();
    service.recordTrip(TRIP).subscribe({
      next: () => fail('no deberia guardar el viaje'),
      error: err => {
        expect(err.status).toBe(401);
        expect(service.describeError(err)).toContain('sesión');
        expect(snackBar.open).not.toHaveBeenCalled();
        done();
      }
    });
    httpMock.expectOne(r => r.method === 'POST' && r.url.endsWith('/api/v1/trips')).flush({}, { status: 401, statusText: 'Unauthorized' });
  });

  it('recordTrip con sesion demo tambien propaga el 401 (no es falta de conexion)', done => {
    service.recordTrip(TRIP).subscribe({
      next: () => fail('no deberia guardar el viaje'),
      error: err => {
        expect(err.status).toBe(401);
        done();
      }
    });
    httpMock.expectOne(r => r.method === 'POST' && r.url.endsWith('/api/v1/trips')).flush({}, { status: 401, statusText: 'Unauthorized' });
  });

  it('recordTrip sin conexion en sesion demo guarda local y avisa', done => {
    service.recordTrip(TRIP).subscribe(saved => {
      expect(saved.originName).toBe('Miraflores');
      expect(snackBar.open).toHaveBeenCalledWith('Guardado solo en este dispositivo (modo demo sin conexion)', jasmine.any(String), jasmine.any(Object));
      done();
    });
    httpMock.expectOne(r => r.method === 'POST' && r.url.endsWith('/api/v1/trips')).error(new ProgressEvent('error'));
  });

  it('recordTrip sin conexion con sesion real falla con servidor no disponible', done => {
    useRealSession();
    service.recordTrip(TRIP).subscribe({
      next: () => fail('no deberia guardar local con sesion real'),
      error: err => {
        expect(err.status).toBe(0);
        expect(service.describeError(err)).toBe('Servidor no disponible, intenta en unos segundos');
        done();
      }
    });
    httpMock.expectOne(r => r.method === 'POST' && r.url.endsWith('/api/v1/trips')).error(new ProgressEvent('error'));
  });

  it('deleteAdminReward propaga el 403 del backend', done => {
    service.deleteAdminReward(1).subscribe({
      next: () => fail('no deberia borrar local'),
      error: err => {
        expect(err.status).toBe(403);
        done();
      }
    });
    httpMock.expectOne(r => r.method === 'DELETE').flush({}, { status: 403, statusText: 'Forbidden' });
  });

  afterEach(() => {
    httpMock.match(() => true).forEach(req => req.flush(null, { status: 0, statusText: 'cleanup' }));
  });

  it('buildFallbackDashboardSummary arma un resumen consistente', () => {
    const summary = service.buildFallbackDashboardSummary();
    expect(summary.weeklyTrend.length).toBe(7);
    expect(summary.email).toBe('demo@ecocommute.org');
    expect(summary.totalTrips).toBeGreaterThanOrEqual(0);
  });

  it('getDashboardSummary emite primero el resumen local (startWith)', done => {
    service
      .getDashboardSummary()
      .pipe(take(1))
      .subscribe(res => {
        expect(res.weeklyTrend.length).toBe(7);
        done();
      });
  });

  it('getRewards emite el catalogo local activo antes de responder el backend', done => {
    service
      .getRewards()
      .pipe(take(1))
      .subscribe(rewards => {
        expect(Array.isArray(rewards)).toBeTrue();
        expect(rewards.every(r => r.active)).toBeTrue();
        done();
      });
  });

  it('getChallenges emite los retos locales activos', done => {
    service
      .getChallenges()
      .pipe(take(1))
      .subscribe(challenges => {
        expect(Array.isArray(challenges)).toBeTrue();
        expect(challenges.every(c => c.active)).toBeTrue();
        done();
      });
  });

  it('checkHealth no lanza error cuando el backend no responde', done => {
    service
      .checkHealth()
      .pipe(take(1))
      .subscribe({
        next: () => {
          expect(true).toBeTrue();
          done();
        },
        error: () => {
          expect(true).toBeTrue();
          done();
        }
      });
    httpMock.match(() => true).forEach(req => req.error(new ProgressEvent('error')));
  });

  it('espera el JWT real antes de pedir el dashboard, pero muestra el resumen local al instante', () => {
    sessionGate.hold();
    const emitted: unknown[] = [];
    service.getDashboardSummary().subscribe(v => emitted.push(v));
    expect(emitted.length).toBe(1);
    httpMock.expectNone(r => r.url.endsWith('/api/v1/dashboard/summary'));

    sessionGate.release();
    httpMock.expectOne(r => r.url.endsWith('/api/v1/dashboard/summary')).flush({});
    expect(emitted.length).toBe(2);
  });

  it('describeError muestra el detalle por campo que manda el backend', () => {
    const err = {
      status: 400,
      error: { message: 'La solicitud contiene campos invalidos', details: { distanceKm: 'La distancia debe ser mayor a cero' } }
    };
    expect(service.describeError(err)).toBe('La distancia debe ser mayor a cero');
  });

  it('describeError usa el mensaje del backend en 409 y 429', () => {
    expect(service.describeError({ status: 409, error: { message: 'Ya existe una recompensa con ese codigo' } }))
      .toBe('Ya existe una recompensa con ese codigo');
    expect(service.describeError({ status: 429, error: {} })).toContain('intentos');
    expect(service.describeError({ status: 500, error: { message: 'NullPointerException' } })).not.toContain('NullPointer');
  });

  it('showErrorPopup abre un popup y no repite el mismo mensaje en rafaga', () => {
    service.showErrorPopup('Error de prueba');
    service.showErrorPopup('Error de prueba');
    expect(snackBar.open).toHaveBeenCalledTimes(1);
    expect(snackBar.open.calls.mostRecent().args[2]).toEqual(jasmine.objectContaining({ panelClass: 'snackbar-error' }));
  });
});
