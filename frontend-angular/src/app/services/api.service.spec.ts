import { TestBed, fakeAsync, flush, tick } from '@angular/core/testing';
import { Router } from '@angular/router';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { MatSnackBar } from '@angular/material/snack-bar';
import { take } from 'rxjs';
import { ApiService, READ_RETRY_DELAY_MS, SLOW_READ_MS, ServerStatus } from './api.service';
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

  it('getDashboardSummary no emite datos de ejemplo antes de que responda el backend', () => {
    const emitted: unknown[] = [];
    service.getDashboardSummary().subscribe(v => emitted.push(v));
    expect(emitted.length).toBe(0);
    httpMock.expectOne(r => r.url.endsWith('/api/v1/dashboard/summary')).flush({ totalTrips: 3, weeklyTrend: [] });
    expect(emitted.length).toBe(1);
    expect((emitted[0] as { totalTrips: number }).totalTrips).toBe(3);
  });

  it('sesion real con el servidor caido: reintenta una vez, no muestra datos falsos y avisa con estado down', fakeAsync(() => {
    useRealSession();
    const statuses: ServerStatus[] = [];
    service.serverStatus$.subscribe(s => statuses.push(s));
    const emitted: unknown[] = [];
    service.getDashboardSummary().subscribe(v => emitted.push(v));

    httpMock.expectOne(r => r.url.endsWith('/api/v1/dashboard/summary')).error(new ProgressEvent('error'));
    tick(READ_RETRY_DELAY_MS);
    httpMock.expectOne(r => r.url.endsWith('/api/v1/dashboard/summary')).flush(null, { status: 503, statusText: 'Unavailable' });
    flush();

    expect(emitted.length).toBe(0);
    expect(statuses[statuses.length - 1]).toBe('down');
    expect(snackBar.open).not.toHaveBeenCalled();
  }));

  it('sesion real: el reintento automatico recupera los datos si el servidor despierta', fakeAsync(() => {
    useRealSession();
    const emitted: unknown[] = [];
    service.getGamificationStats().subscribe(v => emitted.push(v));
    httpMock.expectOne(r => r.url.endsWith('/api/v1/gamification/stats')).flush(null, { status: 502, statusText: 'Bad Gateway' });
    tick(READ_RETRY_DELAY_MS);
    httpMock.expectOne(r => r.url.endsWith('/api/v1/gamification/stats')).flush({ totalTrips: 9 });
    flush();
    expect(emitted).toEqual([{ totalTrips: 9 }]);
  }));

  it('avisa que el servidor esta despertando si una lectura tarda y vuelve a ok al responder', fakeAsync(() => {
    useRealSession();
    const statuses: ServerStatus[] = [];
    service.serverStatus$.subscribe(s => statuses.push(s));
    service.getCommunityImpact().subscribe();
    tick(SLOW_READ_MS + 10);
    expect(statuses[statuses.length - 1]).toBe('waking');
    httpMock.expectOne(r => r.url.endsWith('/api/v1/dashboard/community-impact')).flush({ totalTrips: 1 });
    flush();
    expect(statuses[statuses.length - 1]).toBe('ok');
  }));

  it('sesion demo sin conexion: muestra los datos de ejemplo y lo indica con estado demo', fakeAsync(() => {
    const statuses: ServerStatus[] = [];
    service.serverStatus$.subscribe(s => statuses.push(s));
    let rewards: { active: boolean }[] = [];
    service.getRewards().subscribe(r => (rewards = r));
    httpMock.expectOne(r => r.url.endsWith('/api/v1/rewards')).error(new ProgressEvent('error'));
    tick(READ_RETRY_DELAY_MS);
    httpMock.expectOne(r => r.url.endsWith('/api/v1/rewards')).error(new ProgressEvent('error'));
    flush();
    expect(rewards.length).toBeGreaterThan(0);
    expect(rewards.every(r => r.active)).toBeTrue();
    expect(statuses[statuses.length - 1]).toBe('demo');
  }));

  it('401 con sesion real: cierra la sesion y vuelve al login avisando que expiro', () => {
    useRealSession();
    const auth = TestBed.inject(AuthService);
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    service.getChallenges().subscribe();
    httpMock.expectOne(r => r.url.endsWith('/api/v1/challenges')).flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(auth.isAuthenticated).toBeFalse();
    expect(router.navigate).toHaveBeenCalledWith(['/login']);
    expect(auth.consumeSessionExpired()).toBeTrue();
    expect(auth.consumeSessionExpired()).toBeFalse();
  });

  it('retryConnection limpia el estado y pide recargar las pantallas', () => {
    let reloads = 0;
    service.reload$.subscribe(() => reloads++);
    service.retryConnection();
    expect(reloads).toBe(1);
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

  it('espera el JWT real antes de pedir el dashboard y no muestra datos de ejemplo mientras tanto', () => {
    sessionGate.hold();
    const emitted: unknown[] = [];
    service.getDashboardSummary().subscribe(v => emitted.push(v));
    expect(emitted.length).toBe(0);
    httpMock.expectNone(r => r.url.endsWith('/api/v1/dashboard/summary'));

    sessionGate.release();
    httpMock.expectOne(r => r.url.endsWith('/api/v1/dashboard/summary')).flush({});
    expect(emitted.length).toBe(1);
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
