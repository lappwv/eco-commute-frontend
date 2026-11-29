import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { adminGuard, authGuard } from './auth.guard';
import { AuthService } from '../services/auth.service';

describe('authGuard & adminGuard', () => {
  let authStub: { isAuthenticated: boolean; isAdmin: boolean };
  let router: Router;

  beforeEach(() => {
    authStub = { isAuthenticated: false, isAdmin: false };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authStub },
      ],
    });
    router = TestBed.inject(Router);
  });

  it('authGuard permite el acceso cuando el usuario está autenticado', () => {
    authStub.isAuthenticated = true;
    const result = TestBed.runInInjectionContext(() => authGuard({} as any, {} as any));
    expect(result).toBeTrue();
  });

  it('authGuard redirige a /login cuando no hay sesión', () => {
    authStub.isAuthenticated = false;
    const result = TestBed.runInInjectionContext(() => authGuard({} as any, {} as any));
    expect(result instanceof UrlTree).toBeTrue();
    expect(router.serializeUrl(result as UrlTree)).toBe('/login');
  });

  it('adminGuard permite el acceso solo a usuarios autenticados con rol admin', () => {
    authStub.isAuthenticated = true;
    authStub.isAdmin = true;
    const result = TestBed.runInInjectionContext(() => adminGuard({} as any, {} as any));
    expect(result).toBeTrue();
  });

  it('adminGuard redirige a /dashboard a ciudadanos sin rol admin', () => {
    authStub.isAuthenticated = true;
    authStub.isAdmin = false;
    const result = TestBed.runInInjectionContext(() => adminGuard({} as any, {} as any));
    expect(result instanceof UrlTree).toBeTrue();
    expect(router.serializeUrl(result as UrlTree)).toBe('/dashboard');
  });
});
