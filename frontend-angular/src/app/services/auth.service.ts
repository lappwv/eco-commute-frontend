import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, catchError, finalize, of, switchMap, tap, timeout } from 'rxjs';
import { AuthResponse, LoginRequest, RegisterRequest, UserProfile } from '../models/api.models';
import { sessionGate } from './session-gate';

export const DEFAULT_RENDER_API = 'https://ecocommute-backend-a14m.onrender.com';
export const LOCAL_BACKEND_API = 'http://localhost:8080';
export const DEMO_TOKEN_PREFIX = 'demo-jwt-token-';
export const SERVER_UNAVAILABLE_MESSAGE = 'Servidor no disponible, intenta en unos segundos';
const AUTH_TIMEOUT_MS = 15000;
const SESSION_EXPIRED_KEY = 'ecocommute_session_expired';

/** True cuando no hubo respuesta HTTP: sin conexion (status 0) o timeout de rxjs. */
export function isOfflineError(err: unknown): boolean {
  const e = err as { status?: number; name?: string } | null;
  return !!e && (e.status === 0 || e.name === 'TimeoutError');
}

const DEMO_USER_AUTH: AuthResponse = {
  token: 'demo-jwt-token-elena-rios',
  tokenType: 'Bearer',
  id: 'user-elena-rios',
  email: 'demo@ecocommute.org',
  fullName: 'Elena Rios',
  avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=elena',
  role: 'ROLE_USER',
  currentPoints: 100,
  currentLevel: 2,
  streakDays: 1
};

const DEMO_ADMIN_AUTH: AuthResponse = {
  token: 'demo-jwt-token-admin-ecocommute',
  tokenType: 'Bearer',
  id: 'user-admin-ecocommute',
  email: 'admin@ecocommute.org',
  fullName: 'Administrador EcoCommute',
  avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=admin',
  role: 'ROLE_ADMIN',
  currentPoints: 100,
  currentLevel: 2,
  streakDays: 1
};

@Injectable({ providedIn: 'root' })
export class AuthService {
  private currentUserSubject = new BehaviorSubject<AuthResponse | null>(DEMO_USER_AUTH);
  currentUser$ = this.currentUserSubject.asObservable();

  private apiBaseSubject = new BehaviorSubject<string>(DEFAULT_RENDER_API);
  apiBase$ = this.apiBaseSubject.asObservable();

  constructor(private http: HttpClient) {
    if (typeof window !== 'undefined') {
      const savedBase = localStorage.getItem('ecocommute_api_base');
      if (savedBase) {
        this.apiBaseSubject.next(savedBase);
      }
      const savedUser = localStorage.getItem('ecocommute_user');
      if (savedUser) {
        try {
          const parsed = JSON.parse(savedUser) as AuthResponse;
          // Las sesiones "resilient-jwt-" se creaban sin backend para cualquier correo; ya no son validas
          this.setSession(parsed?.token?.startsWith('resilient-jwt-') ? DEMO_USER_AUTH : parsed);
        } catch {
          this.setSession(DEMO_USER_AUTH);
        }
      } else {
        this.setSession(DEMO_USER_AUTH);
      }
      this.trySilentBackendTokenUpgrade();
    }
  }

  get apiBase(): string {
    return this.apiBaseSubject.value;
  }

  setApiBase(url: string): void {
    const clean = url.replace(/\/+$/, '');
    this.apiBaseSubject.next(clean);
    if (typeof window !== 'undefined') {
      localStorage.setItem('ecocommute_api_base', clean);
    }
    this.trySilentBackendTokenUpgrade();
  }

  get currentUser(): AuthResponse | null {
    return this.currentUserSubject.value;
  }

  get isAuthenticated(): boolean {
    return !!this.currentUserSubject.value;
  }

  get isAdmin(): boolean {
    return this.currentUserSubject.value?.role === 'ROLE_ADMIN';
  }

  private trySilentBackendTokenUpgrade(): void {
    const u = this.currentUserSubject.value;
    if (!u || !u.token) return;
    if (!u.token.startsWith(DEMO_TOKEN_PREFIX)) return;

    let creds: LoginRequest | null = null;
    if (u.email.toLowerCase() === 'demo@ecocommute.org') {
      creds = { email: 'demo@ecocommute.org', password: 'Demo123!' };
    } else if (u.email.toLowerCase() === 'admin@ecocommute.org') {
      creds = { email: 'admin@ecocommute.org', password: 'Admin123!' };
    }
    if (!creds) return;

    // Las demas llamadas al backend esperan este login para no salir con el token demo
    sessionGate.hold();
    this.http
      .post<AuthResponse>(`${this.apiBase}/api/v1/auth/login`, creds)
      .pipe(
        timeout(8000),
        catchError(() => of(null)),
        finalize(() => sessionGate.release())
      )
      .subscribe(realAuth => {
        if (realAuth?.token && this.currentUserSubject.value?.email.toLowerCase() === realAuth.email.toLowerCase()) {
          this.setSession(realAuth);
        }
      });
  }

  login(payload: LoginRequest): Observable<AuthResponse> {
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((payload.email || '').trim());
    const passOk = (payload.password || '').length >= 6;
    return this.http.post<AuthResponse>(`${this.apiBase}/api/v1/auth/login`, payload).pipe(
      timeout(AUTH_TIMEOUT_MS),
      tap(res => this.setSession(res)),
      catchError(err => {
        if (!emailOk || !passOk) {
          throw err?.status ? err : { status: 401, error: { message: 'Invalid credentials' } };
        }
        if (!isOfflineError(err)) {
          throw err;
        }
        // Sin respuesta del backend (Render despertando): solo las cuentas demo entran offline
        const demoAuth = this.matchDemoAccount(payload);
        if (demoAuth) {
          this.setSession(demoAuth);
          setTimeout(() => this.trySilentBackendTokenUpgrade(), 8000);
          return of(demoAuth);
        }
        throw { status: 0, error: { message: SERVER_UNAVAILABLE_MESSAGE } };
      })
    );
  }

  private matchDemoAccount(payload: LoginRequest): AuthResponse | null {
    const email = (payload.email || '').trim().toLowerCase();
    if (email === 'admin@ecocommute.org' && payload.password === 'Admin123!') return DEMO_ADMIN_AUTH;
    if (email === 'demo@ecocommute.org' && payload.password === 'Demo123!') return DEMO_USER_AUTH;
    return null;
  }

  register(payload: RegisterRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.apiBase}/api/v1/auth/register`, payload).pipe(
      timeout(AUTH_TIMEOUT_MS),
      tap(res => this.setSession(res)),
      catchError(err => {
        if (isOfflineError(err)) {
          throw { status: 0, error: { message: SERVER_UNAVAILABLE_MESSAGE } };
        }
        throw err;
      })
    );
  }

  get isDemoSession(): boolean {
    return !!this.currentUser?.token?.startsWith(DEMO_TOKEN_PREFIX);
  }

  buildFallbackProfile(): UserProfile {
    const u = this.currentUser || DEMO_USER_AUTH;
    return {
      id: u.id,
      email: u.email,
      fullName: u.fullName,
      avatarUrl: u.avatarUrl,
      role: u.role,
      currentPoints: u.currentPoints,
      currentLevel: u.currentLevel,
      streakDays: u.streakDays,
      hasBicycle: true,
      maxWalkingMinutes: 30,
      totalCo2SavedKg: Math.round(18.5 * 0.17 * 100) / 100,
      totalDistanceKm: 18.5,
      totalTrips: 4,
      totalCaloriesBurned: 580,
      treesEquivalent: Math.round(((18.5 * 0.17) / 21.77) * 100) / 100,
      badges: [
        {
          id: 1,
          code: 'FIRST_STEP',
          title: 'Primer Paso Verde',
          description: 'Completaste tu primer viaje sostenible en EcoCommute',
          iconEmoji: 'leaf',
          awardedAt: new Date().toISOString()
        }
      ]
    };
  }

  getMyProfile(): Observable<UserProfile> {
    const fallback = this.buildFallbackProfile();
    // Solo la sesion demo sin conexion ve el perfil de ejemplo; una sesion real recibe el error
    return sessionGate.whenReady().pipe(
      switchMap(() => this.http.get<UserProfile>(`${this.apiBase}/api/v1/users/me`).pipe(timeout(25000))),
      catchError(err => {
        if (this.isDemoSession) return of(fallback);
        throw err;
      })
    );
  }

  updatePointsAndLevel(pointsDelta: number): void {
    const u = this.currentUser;
    if (!u) return;
    const nextPoints = Math.max(0, u.currentPoints + pointsDelta);
    const nextLevel =
      nextPoints < 100 ? 1 : nextPoints < 300 ? 2 : nextPoints < 700 ? 3 : nextPoints < 1500 ? 4 : nextPoints < 3000 ? 5 : 6;
    const updated: AuthResponse = { ...u, currentPoints: nextPoints, currentLevel: nextLevel };
    this.setSession(updated);
  }

  setPointsAbsolute(points: number): void {
    const u = this.currentUser;
    if (!u) return;
    const nextPoints = Math.max(0, points);
    const nextLevel =
      nextPoints < 100 ? 1 : nextPoints < 300 ? 2 : nextPoints < 700 ? 3 : nextPoints < 1500 ? 4 : nextPoints < 3000 ? 5 : 6;
    this.setSession({ ...u, currentPoints: nextPoints, currentLevel: nextLevel });
  }

  /** Deja una marca para que el login avise "Tu sesion expiro" (se lee una sola vez). */
  markSessionExpired(): void {
    if (typeof window !== 'undefined') sessionStorage.setItem(SESSION_EXPIRED_KEY, '1');
  }

  consumeSessionExpired(): boolean {
    if (typeof window === 'undefined') return false;
    const expired = sessionStorage.getItem(SESSION_EXPIRED_KEY) === '1';
    sessionStorage.removeItem(SESSION_EXPIRED_KEY);
    return expired;
  }

  logout(): void {
    this.currentUserSubject.next(null);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('ecocommute_jwt');
      localStorage.removeItem('ecocommute_user');
    }
  }

  private setSession(auth: AuthResponse): void {
    this.currentUserSubject.next(auth);
    if (typeof window !== 'undefined') {
      localStorage.setItem('ecocommute_jwt', auth.token);
      localStorage.setItem('ecocommute_user', JSON.stringify(auth));
    }
  }
}
