import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { authInterceptor, isBackendUrl } from './auth.interceptor';
import { AuthService } from '../services/auth.service';

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let auth: AuthService;
  let constructorUrls: string[];

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()]
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    const pending = httpMock.match(() => true);
    constructorUrls = pending.map(req => req.request.url);
    pending.forEach(req => req.error(new ProgressEvent('error')));
    localStorage.setItem('ecocommute_jwt', 'token-real-123');
  });

  afterEach(() => httpMock.verify());

  it('AuthService puede pedir el JWT real al iniciar sin dependencia circular con el interceptor', () => {
    expect(constructorUrls).toContain(`${auth.apiBase}/api/v1/auth/login`);
  });

  it('agrega Authorization a las llamadas al backend', () => {
    http.get(`${auth.apiBase}/api/v1/trips`).subscribe();
    const req = httpMock.expectOne(`${auth.apiBase}/api/v1/trips`);
    expect(req.request.headers.get('Authorization')).toBe('Bearer token-real-123');
    req.flush([]);
  });

  it('no manda el token a Nominatim', () => {
    const url = 'https://nominatim.openstreetmap.org/search?q=Miraflores&format=json';
    http.get(url).subscribe();
    const req = httpMock.expectOne(url);
    expect(req.request.headers.has('Authorization')).toBeFalse();
    req.flush([]);
  });

  it('no manda el token a Photon', () => {
    const url = 'https://photon.komoot.io/api/?q=Barranco';
    http.get(url).subscribe();
    const req = httpMock.expectOne(url);
    expect(req.request.headers.has('Authorization')).toBeFalse();
    req.flush({});
  });

  it('no confunde un dominio que solo comparte el prefijo del backend', () => {
    expect(isBackendUrl('https://api.ejemplo.com.atacante.net/x', 'https://api.ejemplo.com')).toBeFalse();
    expect(isBackendUrl('https://api.ejemplo.com/api/v1/x', 'https://api.ejemplo.com/')).toBeTrue();
  });

  it('envia Accept-Language segun el idioma de la app solo al backend', () => {
    localStorage.setItem('ecocommute_locale', 'en_US');
    http.get(`${auth.apiBase}/api/v1/rewards`).subscribe();
    const req = httpMock.expectOne(`${auth.apiBase}/api/v1/rewards`);
    expect(req.request.headers.get('Accept-Language')).toBe('en-US');
    req.flush([]);

    const url = 'https://photon.komoot.io/api/?q=Lince';
    http.get(url).subscribe();
    const ext = httpMock.expectOne(url);
    expect(ext.request.headers.has('Accept-Language')).toBeFalse();
    ext.flush({});
  });
});
