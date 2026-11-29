import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { HttpClient, provideHttpClient } from '@angular/common/http';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
    // El constructor intenta un login silencioso con la cuenta demo; se descarta para aislar cada caso
    httpMock.match(() => true).forEach(req => req.error(new ProgressEvent('error')));
  });

  afterEach(() => {
    httpMock.match(() => true).forEach(req => req.flush(null, { status: 0, statusText: 'cleanup' }));
  });

  it('inicia con la cuenta demo de ciudadana por defecto', () => {
    expect(service.currentUser?.email).toBe('demo@ecocommute.org');
    expect(service.isAuthenticated).toBeTrue();
    expect(service.isAdmin).toBeFalse();
  });

  it('login resuelve con la cuenta demo cuando el backend no responde', done => {
    service.login({ email: 'demo@ecocommute.org', password: 'Demo123!' }).subscribe(res => {
      expect(res.email).toBe('demo@ecocommute.org');
      expect(service.currentUser?.email).toBe('demo@ecocommute.org');
      done();
    });
    const reqs = httpMock.match(() => true);
    reqs.forEach(req => req.error(new ProgressEvent('error')));
  });

  it('login reconoce a la administradora demo y marca isAdmin', done => {
    service.login({ email: 'admin@ecocommute.org', password: 'Admin123!' }).subscribe(res => {
      expect(res.role).toBe('ROLE_ADMIN');
      expect(service.isAdmin).toBeTrue();
      done();
    });
    const reqs = httpMock.match(() => true);
    reqs.forEach(req => req.error(new ProgressEvent('error')));
  });

  it('login offline con un correo cualquiera falla y no crea sesion', done => {
    service.logout();
    service.login({ email: 'jefe.admin@empresa.pe', password: 'Clave1234' }).subscribe({
      next: () => fail('no deberia crear sesion offline'),
      error: err => {
        expect(err.status).toBe(0);
        expect(err.error.message).toBe('Servidor no disponible, intenta en unos segundos');
        expect(service.currentUser).toBeNull();
        expect(service.isAdmin).toBeFalse();
        expect(localStorage.getItem('ecocommute_user')).toBeNull();
        done();
      }
    });
    httpMock.expectOne(r => r.url.endsWith('/api/v1/auth/login')).error(new ProgressEvent('error'));
  });

  it('login propaga el 401 del backend aunque sean credenciales demo', done => {
    service.logout();
    service.login({ email: 'demo@ecocommute.org', password: 'Demo123!' }).subscribe({
      next: () => fail('no deberia iniciar sesion'),
      error: err => {
        expect(err.status).toBe(401);
        expect(service.currentUser).toBeNull();
        done();
      }
    });
    httpMock.expectOne(r => r.url.endsWith('/api/v1/auth/login')).flush({}, { status: 401, statusText: 'Unauthorized' });
  });

  it('register sin backend lanza el error y no crea un usuario local', done => {
    service.logout();
    service
      .register({ fullName: 'Ana Perez', email: 'ana@correo.pe', password: 'Clave1234', hasBicycle: true, maxWalkingMinutes: 20 })
      .subscribe({
        next: () => fail('no deberia crear usuario local'),
        error: err => {
          expect(err.status).toBe(0);
          expect(service.currentUser).toBeNull();
          done();
        }
      });
    httpMock.expectOne(r => r.url.endsWith('/api/v1/auth/register')).error(new ProgressEvent('error'));
  });

  it('descarta una sesion guardada con token resilient-jwt-', () => {
    localStorage.setItem(
      'ecocommute_user',
      JSON.stringify({ token: 'resilient-jwt-1', email: 'x.admin@correo.pe', role: 'ROLE_ADMIN', fullName: 'x' })
    );
    const fresh = new AuthService(TestBed.inject(HttpClient));
    expect(fresh.currentUser?.email).toBe('demo@ecocommute.org');
    expect(fresh.isAdmin).toBeFalse();
  });

  it('logout limpia la sesion actual', () => {
    service.logout();
    expect(service.currentUser).toBeNull();
    expect(service.isAuthenticated).toBeFalse();
  });

  it('setApiBase normaliza la URL y la persiste en localStorage', () => {
    service.setApiBase('http://localhost:8080/');
    expect(service.apiBase).toBe('http://localhost:8080');
    expect(localStorage.getItem('ecocommute_api_base')).toBe('http://localhost:8080');
  });

  it('updatePointsAndLevel sube de nivel al cruzar el umbral de puntos', () => {
    service.setPointsAbsolute(50);
    expect(service.currentUser?.currentLevel).toBe(1);
    service.updatePointsAndLevel(300);
    expect(service.currentUser?.currentLevel).toBeGreaterThan(1);
  });
});
