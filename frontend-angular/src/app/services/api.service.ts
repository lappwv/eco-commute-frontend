import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { HttpClient, HttpParams } from '@angular/common/http';
import { MatSnackBar } from '@angular/material/snack-bar';
import { BehaviorSubject, EMPTY, Observable, Subject, catchError, finalize, from, map, of, retry, switchMap, tap, throwError, timeout, timer } from 'rxjs';
import {
  AiRecommendation,
  BadgeCatalogItem,
  ChallengeItem,
  ChallengeRequest,
  CommunityImpact,
  DashboardBadge,
  DashboardSummary,
  DistrictsSummary,
  GamificationMilestones,
  GamificationStats,
  LeaderboardEntry,
  PageResponse,
  RedeemResponse,
  RedemptionItem,
  RewardItem,
  RewardRequest,
  RoutePlanRequest,
  RoutePlanResponse,
  TransportMode,
  TripRequest,
  TripResponse
} from '../models/api.models';
import { AuthService, isOfflineError } from './auth.service';
import { I18nService } from './i18n.service';
import { sessionGate } from './session-gate';

interface StreetRoute {
  distanceKm: number;
  durationMinutes: number;
  path: number[][];
}

const MODE_CO2_G_PER_KM: Record<TransportMode, number> = {
  BICYCLE: 0,
  WALKING: 0,
  ELECTRIC_SCOOTER: 15,
  PUBLIC_TRANSIT: 45,
  CARPOOL: 85,
  CAR_SOLO: 170
};

const MODE_DISPLAY: Record<TransportMode, string> = {
  BICYCLE: 'Bicicleta Mecánica',
  WALKING: 'Caminata Peatonal',
  ELECTRIC_SCOOTER: 'Scooter / Bicicleta Eléctrica',
  PUBLIC_TRANSIT: 'Transporte Público (Metropolitano / Metro)',
  CARPOOL: 'Auto Compartido (Carpool)',
  CAR_SOLO: 'Automóvil Particular'
};

const MODE_KCAL_PER_KM: Record<TransportMode, number> = {
  BICYCLE: 35,
  WALKING: 40,
  ELECTRIC_SCOOTER: 8,
  PUBLIC_TRANSIT: 10,
  CARPOOL: 3,
  CAR_SOLO: 0
};

/**
 * Estado de la conexion con el backend que ve el usuario:
 * ok = datos reales; waking = una lectura tarda (Render despertando);
 * down = el servidor no respondio, no hay datos que mostrar; demo = sesion demo sin conexion, datos de ejemplo.
 */
export type ServerStatus = 'ok' | 'waking' | 'down' | 'demo';

/** Tiempo maximo por intento de lectura: Render gratis puede tardar ~50 s en despertar. */
export const READ_TIMEOUT_MS = 25000;
/** Pausa antes del reintento automatico de una lectura fallida. */
export const READ_RETRY_DELAY_MS = 2000;
/** Si una lectura tarda mas que esto se avisa que el servidor esta despertando. */
export const SLOW_READ_MS = 4000;

/** Sin respuesta, timeout o error 5xx: vale la pena reintentar. */
export function isRetryableError(err: unknown): boolean {
  const status = (err as { status?: number } | null)?.status ?? 0;
  return isOfflineError(err) || status >= 500;
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private backendOnlineSubject = new BehaviorSubject<boolean>(false);
  backendOnline$ = this.backendOnlineSubject.asObservable();
  private serverStatusSubject = new BehaviorSubject<ServerStatus>('ok');
  /** Estado que muestra el aviso global (componente server-status-banner). */
  serverStatus$ = this.serverStatusSubject.asObservable();
  private reloadSubject = new Subject<void>();
  /** Emite cuando el usuario pulsa Reintentar: cada pantalla vuelve a pedir sus datos. */
  reload$ = this.reloadSubject.asObservable();
  private pendingReads = 0;
  private slowTimer: ReturnType<typeof setTimeout> | null = null;
  private cachedLiveLeaderboard: LeaderboardEntry[] | null = null;

  // Resilient local state mirrors DataInitializer.java exact values
  private localTrips: TripResponse[] = [
    {
      id: 'trip-seed-1',
      transportMode: 'BICYCLE',
      modeDisplayName: 'Bicicleta Mecánica',
      originName: 'Casa (San Isidro)',
      originLat: -12.0897,
      originLng: -77.0543,
      destinationName: 'Centro Financiero San Isidro',
      destinationLat: -12.0965,
      destinationLng: -77.0285,
      distanceKm: 8.5,
      durationMinutes: 32,
      baselineCo2Grams: 1445,
      co2EmittedGrams: 0,
      co2SavedGrams: 1445,
      caloriesBurned: 298,
      pointsEarned: 46,
      suspicious: false,
      suspiciousReason: null,
      completedAt: '2026-11-28T08:15:00'
    },
    {
      id: 'trip-seed-2',
      transportMode: 'BICYCLE',
      modeDisplayName: 'Bicicleta Mecánica',
      originName: 'Av. Salaverry (Jesús María)',
      originLat: -12.085,
      originLng: -77.045,
      destinationName: 'Malecón de la Reserva (Miraflores)',
      destinationLat: -12.131,
      destinationLng: -77.029,
      distanceKm: 6.8,
      durationMinutes: 20,
      baselineCo2Grams: 1156,
      co2EmittedGrams: 0,
      co2SavedGrams: 1156,
      caloriesBurned: 238,
      pointsEarned: 36,
      suspicious: false,
      suspiciousReason: null,
      completedAt: '2026-11-27T18:10:00'
    },
    {
      id: 'trip-seed-3',
      transportMode: 'WALKING',
      modeDisplayName: 'Caminata Peatonal',
      originName: 'Parque Kennedy',
      originLat: -12.1215,
      originLng: -77.0298,
      destinationName: 'Café Verde Miraflores',
      destinationLat: -12.128,
      destinationLng: -77.031,
      distanceKm: 1.6,
      durationMinutes: 18,
      baselineCo2Grams: 272,
      co2EmittedGrams: 0,
      co2SavedGrams: 272,
      caloriesBurned: 64,
      pointsEarned: 9,
      suspicious: false,
      suspiciousReason: null,
      completedAt: '2026-11-26T13:20:00'
    },
    {
      id: 'trip-seed-4',
      transportMode: 'BICYCLE',
      modeDisplayName: 'Bicicleta Mecánica',
      originName: 'Óvalo Miraflores',
      originLat: -12.1198,
      originLng: -77.0295,
      destinationName: 'Puente Villena',
      destinationLat: -12.126,
      destinationLng: -77.034,
      distanceKm: 1.6,
      durationMinutes: 6,
      baselineCo2Grams: 272,
      co2EmittedGrams: 0,
      co2SavedGrams: 272,
      caloriesBurned: 56,
      pointsEarned: 9,
      suspicious: false,
      suspiciousReason: null,
      completedAt: '2026-11-25T09:00:00'
    }
  ];

  private localRewards: RewardItem[] = [
    {
      id: 1,
      code: 'COFFEE_50',
      title: 'Café de cortesía',
      description: 'Un café orgánico gratis en cafetería aliada de Miraflores o San Isidro',
      pointsCost: 50,
      iconEmoji: 'coffee',
      active: true
    },
    {
      id: 2,
      code: 'BIKE_HOUR',
      title: 'Alquiler de bicicleta',
      description: 'Una hora de bicicleta compartida sin costo en CityBike Lima',
      pointsCost: 120,
      iconEmoji: 'bike',
      active: true
    },
    {
      id: 3,
      code: 'PARK_PASS',
      title: 'Entrada al Parque de la Reserva',
      description: 'Pase libre para el Circuito Mágico del Agua en Lima',
      pointsCost: 200,
      iconEmoji: 'ticket',
      active: true
    },
    {
      id: 4,
      code: 'TREE_300',
      title: 'Planta un árbol en Lima',
      description: 'Dona tus puntos para plantar un árbol nativo en parques metropolitanos',
      pointsCost: 300,
      iconEmoji: 'tree',
      active: true
    }
  ];

  private localRedemptions: RedemptionItem[] = [
    {
      id: 101,
      rewardCode: 'COFFEE_50',
      rewardTitle: 'Café de cortesía',
      rewardIconEmoji: 'coffee',
      pointsUsed: 50,
      status: 'COMPLETED',
      createdAt: '2026-11-01T16:40:00'
    }
  ];

  private localChallenges: ChallengeItem[] = [
    {
      id: 1,
      title: 'Noviembre sin auto',
      description: 'Completa todos tus traslados hacia el campus o trabajo sin usar auto particular',
      goalValue: 50,
      goalUnit: 'kg_co2',
      periodStart: '2026-11-01',
      periodEnd: '2026-11-30',
      active: true
    },
    {
      id: 2,
      title: 'Reto bicicleta semanal',
      description: 'Acumula 40 kilómetros pedaleando por las ciclovías de Lima durante la semana',
      goalValue: 40,
      goalUnit: 'km',
      periodStart: '2026-11-01',
      periodEnd: '2026-11-30',
      active: true
    },
    {
      id: 3,
      title: '10 viajes sostenibles',
      description: 'Registra diez viajes verificados a pie, en bicicleta o transporte eléctrico',
      goalValue: 10,
      goalUnit: 'trips',
      periodStart: '2026-11-01',
      periodEnd: '2026-11-30',
      active: true
    }
  ];

  private localBadges: BadgeCatalogItem[] = [
    {
      id: 1,
      code: 'FIRST_STEP',
      title: 'Primer Paso Verde',
      description: 'Completaste tu primer viaje sostenible en EcoCommute',
      iconEmoji: 'leaf',
      requiredPoints: 10,
      requiredCo2SavedKg: 0,
      requiredStreakDays: 0,
      requiredTrips: 1
    },
    {
      id: 2,
      code: 'BIKE_CHAMP',
      title: 'Ciclista Urbano',
      description: 'Ahorraste tus primeros 5 kg de CO₂ pedaleando',
      iconEmoji: 'bike',
      requiredPoints: 50,
      requiredCo2SavedKg: 5,
      requiredStreakDays: 0,
      requiredTrips: 3
    },
    {
      id: 3,
      code: 'TRANSIT_PRO',
      title: 'Guardián del Aire',
      description: 'Completaste 10 viajes sostenibles en bicicleta o caminata',
      iconEmoji: 'leaf',
      requiredPoints: 150,
      requiredCo2SavedKg: 15,
      requiredStreakDays: 0,
      requiredTrips: 10
    },
    {
      id: 4,
      code: 'STREAK_7',
      title: 'Semana Imparable',
      description: 'Mantuviste una racha de 7 días consecutivos de transporte limpio',
      iconEmoji: 'flame',
      requiredPoints: 300,
      requiredCo2SavedKg: 20,
      requiredStreakDays: 7,
      requiredTrips: 7
    },
    {
      id: 5,
      code: 'FOREST_HERO',
      title: 'Salvador del Bosque',
      description: 'Evitaste más de 50 kg de CO₂ (equivalente a más de 2 árboles maduros)',
      iconEmoji: 'tree',
      requiredPoints: 600,
      requiredCo2SavedKg: 50,
      requiredStreakDays: 0,
      requiredTrips: 20
    },
    {
      id: 6,
      code: 'ZERO_EMISSION',
      title: 'Maestro Cero Emisiones',
      description: 'Acumulaste 100 km recorridos a pie o en bicicleta mecánica',
      iconEmoji: 'bolt',
      requiredPoints: 1000,
      requiredCo2SavedKg: 100,
      requiredStreakDays: 14,
      requiredTrips: 30
    }
  ];

  private lastPopup = { message: '', at: 0 };

  constructor(
    private http: HttpClient,
    private auth: AuthService,
    private i18n: I18nService,
    private snackBar: MatSnackBar,
    private router: Router
  ) {
    this.checkHealth().subscribe();
  }

  /**
   * Al iniciar, AuthService cambia el token demo por un JWT real. Las llamadas esperan a que termine
   * (sessionGate) para no salir con el token demo y recibir 401; el timeout de cada llamada corre despues.
   */
  private afterSession<T>(request: () => Observable<T>): Observable<T> {
    return sessionGate.whenReady().pipe(switchMap(request));
  }

  private get base(): string {
    return this.auth.apiBase;
  }

  /**
   * Manejo de error para escrituras: el guardado local solo aplica sin conexion (status 0 o timeout)
   * y con sesion demo. Cualquier respuesta HTTP del backend (401, 403, 404, 500...) se propaga.
   */
  private writeFallback<T>(saveLocally: () => T): (err: unknown) => Observable<T> {
    return err => {
      if (isOfflineError(err) && this.auth.isDemoSession) {
        const value = saveLocally();
        this.snackBar.open(this.i18n.t('api.demoLocalSaved'), this.i18n.t('api.close'), { duration: 5000 });
        return of(value);
      }
      if (isOfflineError(err)) {
        return throwError(() => ({ status: 0, error: { message: this.i18n.t('api.serverUnavailable') } }));
      }
      if (this.isRealSession401(err)) {
        this.expireSession();
      }
      return throwError(() => err);
    };
  }

  /** Texto para mostrar en un MatSnackBar a partir de un error propagado por este servicio. */
  describeError(err: unknown): string {
    const e = err as { status?: number; error?: { message?: unknown; details?: unknown } } | null;
    const backendMsg = typeof e?.error?.message === 'string' ? e.error.message : '';
    const details = e?.error?.details && typeof e.error.details === 'object'
      ? Object.values(e.error.details as Record<string, unknown>).filter((d): d is string => typeof d === 'string' && !!d)
      : [];
    const status = e?.status ?? 0;
    if (status === 0) return backendMsg || this.i18n.t('api.serverUnavailable');
    if (status >= 500) return this.i18n.t('api.serverError');
    if (status === 401) return this.i18n.t('api.unauthorized');
    if (details.length) return details.join('. ');
    if (backendMsg) return backendMsg;
    if (status === 403) return this.i18n.t('api.forbidden');
    if (status === 404) return this.i18n.t('api.notFound');
    if (status === 409) return this.i18n.t('api.conflict');
    if (status === 429) return this.i18n.t('api.tooManyRequests');
    return this.i18n.tn('api.requestFailed', { status });
  }

  /** Muestra un popup de error (evita repetir el mismo mensaje en ráfaga). */
  showErrorPopup(message: string): void {
    const now = Date.now();
    if (message === this.lastPopup.message && now - this.lastPopup.at < 8000) return;
    this.lastPopup = { message, at: now };
    this.snackBar.open(message, this.i18n.t('api.close'), { duration: 6000, panelClass: 'snackbar-error' });
  }

  /** El usuario pulsa Reintentar en el aviso: se limpia el estado y cada pantalla vuelve a pedir sus datos. */
  retryConnection(): void {
    this.serverStatusSubject.next('ok');
    this.reloadSubject.next();
  }

  private setStatus(status: ServerStatus): void {
    if (this.serverStatusSubject.value !== status) this.serverStatusSubject.next(status);
  }

  private markOnline(): void {
    this.backendOnlineSubject.next(true);
    if (!this.auth.isDemoSession) this.setStatus('ok');
  }

  /** Cuenta lecturas en curso; si alguna tarda mas de SLOW_READ_MS se avisa que el servidor esta despertando. */
  private trackRead(delta: 1 | -1): void {
    this.pendingReads = Math.max(0, this.pendingReads + delta);
    if (this.pendingReads > 0 && !this.slowTimer) {
      this.slowTimer = setTimeout(() => {
        this.slowTimer = null;
        if (this.pendingReads > 0 && this.serverStatusSubject.value === 'ok') this.setStatus('waking');
      }, SLOW_READ_MS);
    }
    if (this.pendingReads === 0) {
      if (this.slowTimer) clearTimeout(this.slowTimer);
      this.slowTimer = null;
      if (this.serverStatusSubject.value === 'waking') this.setStatus('ok');
    }
  }

  /** 401 con una sesion real: el token vencio. Se cierra la sesion y se vuelve al login con aviso. */
  private expireSession(): void {
    this.auth.markSessionExpired();
    this.auth.logout();
    this.router.navigate(['/login']);
  }

  private isRealSession401(err: unknown): boolean {
    const status = (err as { status?: number } | null)?.status ?? 0;
    return status === 401 && this.auth.isAuthenticated && !this.auth.isDemoSession;
  }

  /**
   * Lectura del backend con espera para el arranque en frio de Render: timeout amplio por intento
   * y un reintento automatico si no hubo respuesta o fue 5xx. Nunca muestra datos de ejemplo
   * a una sesion real: si falla, el aviso global ofrece Reintentar. Solo la sesion demo sin
   * conexion recibe los datos locales, y el aviso dice que son de ejemplo.
   */
  private readFrom<T>(request: () => Observable<T>, demoData: () => T, opts: { timeoutMs?: number; trackSlow?: boolean } = {}): Observable<T> {
    const trackSlow = opts.trackSlow ?? true;
    return this.afterSession(() => {
      if (trackSlow) this.trackRead(1);
      return request().pipe(
        timeout(opts.timeoutMs ?? READ_TIMEOUT_MS),
        retry({ count: 1, delay: err => (isRetryableError(err) ? timer(READ_RETRY_DELAY_MS) : throwError(() => err)) }),
        tap(() => this.markOnline()),
        catchError(err => this.handleReadError(err, demoData)),
        finalize(() => {
          if (trackSlow) this.trackRead(-1);
        })
      );
    });
  }

  private handleReadError<T>(err: unknown, demoData: () => T): Observable<T> {
    if (this.auth.isDemoSession) {
      this.setStatus('demo');
      return of(demoData());
    }
    if (this.isRealSession401(err)) {
      this.expireSession();
      return EMPTY;
    }
    if (isRetryableError(err)) {
      this.backendOnlineSubject.next(false);
      this.setStatus('down');
      return EMPTY;
    }
    this.showErrorPopup(this.describeError(err));
    return EMPTY;
  }

  /** Plan de rutas: si el backend falla se usan rutas reales de OSRM con metricas estimadas (se avisa). */
  private fallbackOn<T>(err: unknown, fallback: T, offlineKey: string): Observable<T> {
    if (this.isRealSession401(err)) {
      this.expireSession();
      return EMPTY;
    }
    if (isRetryableError(err) || this.auth.isDemoSession) {
      this.showErrorPopup(this.i18n.t(offlineKey));
    } else {
      this.showErrorPopup(this.describeError(err));
    }
    return of(fallback);
  }

  private stripEmoji(text: string): string {
    if (!text) return '';
    return text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').trim();
  }

  checkHealth(): Observable<{ status: string }> {
    return this.http.get<{ status: string }>(`${this.base}/health`).pipe(
      tap(res => this.backendOnlineSubject.next(res?.status === 'UP')),
      catchError(() => {
        this.backendOnlineSubject.next(false);
        return of({ status: 'RESILIENT_FALLBACK' });
      })
    );
  }

  // HU03, HU09 - Planificador OSRM + IA Gemini
  // Servidores OSRM publicos por medio (los mismos que usa el backend). Se
  // llaman con fetch para no enviar el token de la sesion a un tercero.
  private static readonly OSRM_URLS: Record<'BICYCLE' | 'WALKING' | 'CAR_SOLO', string> = {
    BICYCLE: 'https://routing.openstreetmap.de/routed-bike',
    WALKING: 'https://routing.openstreetmap.de/routed-foot',
    CAR_SOLO: 'https://routing.openstreetmap.de/routed-car'
  };

  private async fetchStreetRoutes(mode: 'BICYCLE' | 'WALKING' | 'CAR_SOLO', req: RoutePlanRequest): Promise<StreetRoute[]> {
    const o = req.origin;
    const d = req.destination;
    const url =
      `${ApiService.OSRM_URLS[mode]}/route/v1/driving/${o.longitude},${o.latitude};${d.longitude},${d.latitude}` +
      '?overview=full&geometries=geojson&alternatives=true';
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 10000);
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) return [];
      const body = await res.json();
      if (body?.code !== 'Ok' || !Array.isArray(body.routes)) return [];
      return body.routes
        .filter((r: { geometry?: { coordinates?: number[][] } }) => (r.geometry?.coordinates?.length ?? 0) >= 2)
        .map((r: { distance: number; duration: number; geometry: { coordinates: number[][] } }) => ({
          distanceKm: Math.round((r.distance / 1000) * 100) / 100,
          durationMinutes: Math.max(1, Math.ceil(r.duration / 60)),
          path: r.geometry.coordinates.map(([lng, lat]) => [lat, lng])
        }));
    } catch {
      return [];
    }
  }

  private profileMode(req: RoutePlanRequest): TransportMode {
    return req.selectedProfile === 'WALKING' ? 'WALKING' : req.selectedProfile === 'CAR' ? 'CAR_SOLO' : 'BICYCLE';
  }

  /** Pide rutas reales por calles al OSRM publico desde el navegador. */
  private async fetchStreetPlan(req: RoutePlanRequest): Promise<{ car: StreetRoute[]; active: StreetRoute[] }> {
    const mode = this.profileMode(req);
    const carPromise = this.fetchStreetRoutes('CAR_SOLO', req);
    const activePromise = mode === 'CAR_SOLO' ? carPromise : this.fetchStreetRoutes(mode as 'BICYCLE' | 'WALKING', req);
    const [car, active] = await Promise.all([carPromise, activePromise]);
    return { car, active };
  }

  private haversineKm(req: RoutePlanRequest): number {
    const oLat = req.origin.latitude;
    const oLng = req.origin.longitude;
    const dLat = req.destination.latitude;
    const dLng = req.destination.longitude;
    const dLatRad = ((dLat - oLat) * Math.PI) / 180;
    const dLngRad = ((dLng - oLng) * Math.PI) / 180;
    const a =
      Math.sin(dLatRad / 2) ** 2 +
      Math.cos((oLat * Math.PI) / 180) * Math.cos((dLat * Math.PI) / 180) * Math.sin(dLngRad / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  /**
   * Plan local cuando el backend no responde. Usa la geometria real de OSRM;
   * si tampoco hay OSRM, las rutas quedan sin trazado (nunca lineas rectas).
   */
  private buildFallbackRoutePlan(req: RoutePlanRequest, street: { car: StreetRoute[]; active: StreetRoute[] }): RoutePlanResponse {
    const mode = this.profileMode(req);
    const estimatedKm = Math.max(0.8, Math.round(this.haversineKm(req) * 1.32 * 100) / 100);
    const carRoute = street.car[0];
    const activeRoute = street.active[0] ?? (mode === 'CAR_SOLO' ? carRoute : undefined);
    const greenRoute = street.active[1] ?? street.car[1] ?? activeRoute;

    const carKm = carRoute?.distanceKm ?? estimatedKm;
    const activeKm = activeRoute?.distanceKm ?? estimatedKm;
    const greenKm = greenRoute?.distanceKm ?? estimatedKm;
    const speed = mode === 'WALKING' ? 4.8 : mode === 'BICYCLE' ? 16 : 24;
    const durationFor = (km: number, route?: StreetRoute) =>
      mode === 'CAR_SOLO' && route ? route.durationMinutes : Math.max(3, Math.round((km / speed) * 60));

    const baselineCo2 = Math.round(carKm * 170);
    const activeCo2 = Math.round(activeKm * MODE_CO2_G_PER_KM[mode]);
    const greenCo2 = Math.round(greenKm * MODE_CO2_G_PER_KM[mode]);
    const activeSaved = Math.max(0, baselineCo2 - activeCo2);
    const greenSaved = Math.max(0, baselineCo2 - greenCo2);
    const pointsFor = (saved: number) => (mode === 'CAR_SOLO' ? 0 : Math.max(10, Math.round(saved / 10)));
    const greenKcal = Math.round(greenKm * MODE_KCAL_PER_KM[mode]);

    return {
      recommendedRouteId: 'route-ai-green-corridor',
      baselineCarRoute: {
        id: 'route-baseline-car',
        title: 'Auto Particular (Referencia)',
        mode: 'CAR_SOLO' as TransportMode,
        modeDisplayName: 'Automóvil Particular',
        distanceKm: carKm,
        durationMinutes: carRoute?.durationMinutes ?? Math.max(8, Math.round((carKm / 24) * 60)),
        co2EmittedGrams: baselineCo2,
        co2SavedGrams: 0,
        potentialPoints: 0,
        caloriesBurned: Math.round(carKm * 2),
        isAiRecommended: false,
        aiInsight: null,
        pathCoordinates: carRoute?.path ?? [],
        summary: 'Ruta vehicular estándar por avenidas principales con tráfico habitual.'
      },
      standardProfileRoute: {
        id: 'route-standard-direct',
        title: mode === 'WALKING' ? 'Caminata Directa' : mode === 'CAR_SOLO' ? 'Vehículo Eficiente' : 'Bicicleta Directa',
        mode,
        modeDisplayName: MODE_DISPLAY[mode],
        distanceKm: activeKm,
        durationMinutes: durationFor(activeKm, activeRoute),
        co2EmittedGrams: activeCo2,
        co2SavedGrams: activeSaved,
        potentialPoints: pointsFor(activeSaved),
        caloriesBurned: Math.round(activeKm * MODE_KCAL_PER_KM[mode]),
        isAiRecommended: false,
        aiInsight: null,
        pathCoordinates: activeRoute?.path ?? [],
        summary: 'Trazado más corto sobre la red vial de Lima Metropolitana.'
      },
      aiGreenCorridorRoute: {
        id: 'route-ai-green-corridor',
        title: req.enableAiOptimization ? 'Corredor Verde Recomendado' : 'Corredor Verde',
        mode,
        modeDisplayName: MODE_DISPLAY[mode],
        distanceKm: greenKm,
        durationMinutes: durationFor(greenKm, greenRoute),
        co2EmittedGrams: greenCo2,
        co2SavedGrams: greenSaved,
        potentialPoints: pointsFor(greenSaved) + (mode === 'CAR_SOLO' ? 0 : 10),
        caloriesBurned: greenKcal,
        isAiRecommended: req.enableAiOptimization,
        aiInsight: req.enableAiOptimization
          ? {
              greenScore: 95,
              safetyRating: 92,
              shadeTreeCoveragePercent: 68,
              cyclingInfrastructureQuality: mode === 'BICYCLE' ? 'Ciclovía segregada continua' : 'Senda peatonal arbolada',
              healthBenefitSummary: `${greenKcal} kcal activas`,
              treesEquivalentFraction: greenSaved / 1000 / 21.77,
              ecoReasoning: `Recorrido de ${greenKm} km priorizando ciclovías segregadas, calles arboladas y cruces seguros. Evitas ${greenSaved} g de CO₂ frente al auto particular y ganas +10 puntos adicionales por elegir el corredor limpio.`
            }
          : null,
        pathCoordinates: greenRoute?.path ?? [],
        summary: 'Corredor con menor exposición vehicular, mayor cobertura arbórea y vía segregada.'
      }
    };
  }

  private hasStreetPath(path: number[][] | null | undefined): boolean {
    return (path?.length ?? 0) >= 2;
  }

  private allStreetPaths(res: RoutePlanResponse): boolean {
    return (
      this.hasStreetPath(res.baselineCarRoute?.pathCoordinates) &&
      this.hasStreetPath(res.standardProfileRoute?.pathCoordinates) &&
      this.hasStreetPath(res.aiGreenCorridorRoute?.pathCoordinates)
    );
  }

  /**
   * Si el backend devolvio alguna ruta sin trazado real (su OSRM fallo),
   * se completa con OSRM desde el navegador; si no hay, queda vacia.
   */
  private completeStreetPaths(res: RoutePlanResponse, req: RoutePlanRequest): Observable<RoutePlanResponse> {
    if (this.allStreetPaths(res)) return of(res);
    return from(this.fetchStreetPlan(req)).pipe(
      map(street => {
        const local = this.buildFallbackRoutePlan(req, street);
        const pick = (remote: number[][], fallback: number[][]) => (this.hasStreetPath(remote) ? remote : fallback);
        const out: RoutePlanResponse = {
          ...res,
          baselineCarRoute: { ...res.baselineCarRoute, pathCoordinates: pick(res.baselineCarRoute.pathCoordinates, local.baselineCarRoute.pathCoordinates) },
          standardProfileRoute: { ...res.standardProfileRoute, pathCoordinates: pick(res.standardProfileRoute.pathCoordinates, local.standardProfileRoute.pathCoordinates) },
          aiGreenCorridorRoute: { ...res.aiGreenCorridorRoute, pathCoordinates: pick(res.aiGreenCorridorRoute.pathCoordinates, local.aiGreenCorridorRoute.pathCoordinates) }
        };
        if (!this.allStreetPaths(out)) this.showErrorPopup(this.i18n.t('api.routeUnavailable'));
        return out;
      })
    );
  }

  /**
   * Trazado inmediato por calles (OSRM directo desde el navegador) para pintar
   * el mapa mientras el backend calcula metricas e IA. null si no hay ruta real.
   */
  async previewStreetPlan(req: RoutePlanRequest): Promise<RoutePlanResponse | null> {
    const plan = this.buildFallbackRoutePlan(req, await this.fetchStreetPlan(req));
    return this.allStreetPaths(plan) ? plan : null;
  }

  planRoutes(req: RoutePlanRequest): Observable<RoutePlanResponse> {
    return this.afterSession(() => this.http.post<RoutePlanResponse>(`${this.base}/api/v1/routes/plan`, req).pipe(
      // Render puede tardar en despertar después de estar inactivo; esperar
      // permite recibir la recomendación real del backend/Gemini en vez de
      // caer prematuramente al plan local.
      timeout(15000),
      tap(() => this.backendOnlineSubject.next(true)),
      map(res => ({
        ...res,
        baselineCarRoute: {
          ...res.baselineCarRoute,
          title: this.stripEmoji(res.baselineCarRoute.title)
        },
        standardProfileRoute: {
          ...res.standardProfileRoute,
          title: this.stripEmoji(res.standardProfileRoute.title)
        },
        aiGreenCorridorRoute: {
          ...res.aiGreenCorridorRoute,
          title: this.stripEmoji(res.aiGreenCorridorRoute.title)
        }
      })),
      switchMap(res => this.completeStreetPaths(res, req)),
      catchError(err =>
        from(this.fetchStreetPlan(req)).pipe(
          switchMap(street => {
            const plan = this.buildFallbackRoutePlan(req, street);
            if (!this.allStreetPaths(plan)) {
              this.showErrorPopup(this.i18n.t('api.routeUnavailable'));
              return of(plan);
            }
            return this.fallbackOn(err, plan, 'api.routeEstimated');
          })
        )
      )
    ));
  }

  // HU04, HU05 - CRUD de Viajes
  private buildFallbackTripsPage(page = 0, size = 10): PageResponse<TripResponse> {
    const start = page * size;
    const slice = this.localTrips.slice(start, start + size);
    return {
      content: slice,
      totalElements: this.localTrips.length,
      totalPages: Math.max(1, Math.ceil(this.localTrips.length / size)),
      number: page,
      size
    };
  }

  getTripsHistory(page = 0, size = 10): Observable<PageResponse<TripResponse>> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.readFrom(
      () => this.http.get<PageResponse<TripResponse>>(`${this.base}/api/v1/trips/history`, { params }).pipe(
        tap(res => {
          this.backendOnlineSubject.next(true);
          if (res?.content?.length) {
            this.localTrips = res.content;
          }
        })
      ),
      () => this.buildFallbackTripsPage(page, size)
    );
  }

  private normalizeBackendMode(mode: TransportMode): TransportMode {
    if (mode === 'WALKING' || mode === 'CAR_SOLO' || mode === 'BICYCLE') {
      return mode;
    }
    if (mode === 'PUBLIC_TRANSIT') return 'WALKING';
    if (mode === 'CARPOOL') return 'CAR_SOLO';
    return 'BICYCLE';
  }

  recordTrip(req: TripRequest): Observable<TripResponse> {
    const backendPayload: TripRequest = { ...req, transportMode: this.normalizeBackendMode(req.transportMode) };
    return this.afterSession(() => this.http.post<TripResponse>(`${this.base}/api/v1/trips`, backendPayload).pipe(
      timeout(4000),
      map(saved => ({ ...saved, transportMode: req.transportMode })),
      tap(saved => {
        this.backendOnlineSubject.next(true);
        this.localTrips = [saved, ...this.localTrips];
        this.auth.updatePointsAndLevel(saved.pointsEarned);
      }),
      catchError(
        this.writeFallback(() => {
          const created = this.buildLocalTrip('trip-' + Date.now(), req);
          this.localTrips = [created, ...this.localTrips];
          this.auth.updatePointsAndLevel(created.pointsEarned);
          return created;
        })
      )
    ));
  }

  updateTrip(tripId: string, req: TripRequest): Observable<TripResponse> {
    const backendPayload: TripRequest = { ...req, transportMode: this.normalizeBackendMode(req.transportMode) };
    return this.afterSession(() => this.http.put<TripResponse>(`${this.base}/api/v1/trips/${tripId}`, backendPayload).pipe(
      timeout(4000),
      map(updated => ({ ...updated, transportMode: req.transportMode })),
      tap(updated => {
        this.backendOnlineSubject.next(true);
        this.localTrips = this.localTrips.map(t => (t.id === tripId ? updated : t));
        this.recalculateLocalPoints();
      }),
      catchError(
        this.writeFallback(() => {
          const updated = this.buildLocalTrip(tripId, req);
          this.localTrips = this.localTrips.map(t => (t.id === tripId ? updated : t));
          this.recalculateLocalPoints();
          return updated;
        })
      )
    ));
  }

  deleteTrip(tripId: string): Observable<void> {
    return this.afterSession(() => this.http.delete<void>(`${this.base}/api/v1/trips/${tripId}`).pipe(
      timeout(4000),
      tap(() => {
        this.backendOnlineSubject.next(true);
        this.localTrips = this.localTrips.filter(t => t.id !== tripId);
        this.recalculateLocalPoints();
      }),
      catchError(
        this.writeFallback(() => {
          this.localTrips = this.localTrips.filter(t => t.id !== tripId);
          this.recalculateLocalPoints();
          return void 0;
        })
      )
    ));
  }

  private buildLocalTrip(id: string, req: TripRequest): TripResponse {
    const baseline = Math.round(req.distanceKm * 170);
    const emitted = Math.round(req.distanceKm * MODE_CO2_G_PER_KM[req.transportMode]);
    const saved = Math.max(0, baseline - emitted);
    const kcal = Math.round(req.distanceKm * MODE_KCAL_PER_KM[req.transportMode]);
    const streakDays = this.auth.currentUser?.streakDays ?? 1;
    const streakMult = 1.0 + Math.min(0.5, streakDays * 0.05);
    const pts = req.transportMode === 'CAR_SOLO' || saved <= 0 ? 0 : Math.max(1, Math.round((saved / 1000) * 10 * 3.0 * streakMult));
    const speedKmh = req.distanceKm / (Math.max(1, req.durationMinutes) / 60);
    const suspicious =
      (req.transportMode === 'WALKING' && speedKmh > 12) || (req.transportMode === 'BICYCLE' && speedKmh > 50);

    return {
      id,
      transportMode: req.transportMode,
      modeDisplayName: MODE_DISPLAY[req.transportMode],
      originName: req.originName,
      originLat: req.originLat,
      originLng: req.originLng,
      destinationName: req.destinationName,
      destinationLat: req.destinationLat,
      destinationLng: req.destinationLng,
      distanceKm: req.distanceKm,
      durationMinutes: req.durationMinutes,
      baselineCo2Grams: baseline,
      co2EmittedGrams: emitted,
      co2SavedGrams: saved,
      caloriesBurned: kcal,
      pointsEarned: pts,
      suspicious,
      suspiciousReason: suspicious ? `Velocidad alta detectada (${speedKmh.toFixed(1)} km/h)` : null,
      completedAt: new Date().toISOString()
    };
  }

  private recalculateLocalPoints(): void {
    const sum = this.localTrips.reduce((acc, t) => acc + t.pointsEarned, 0);
    this.auth.setPointsAbsolute(sum);
  }

  // HU07, HU09 - Dashboard y Reportes (Con emisión instantánea 0ms + timeout ante cold-start de Render)
  buildFallbackDashboardSummary(): DashboardSummary {
    const u = this.auth.currentUser;
    const totalCo2SavedKg =
      Math.round((this.localTrips.reduce((acc, t) => acc + t.co2SavedGrams, 0) / 1000) * 100) / 100;
    const totalDistanceKm =
      Math.round(this.localTrips.reduce((acc, t) => acc + t.distanceKm, 0) * 100) / 100;
    const totalCaloriesBurned = this.localTrips.reduce((acc, t) => acc + t.caloriesBurned, 0);
    const currentPoints = this.localTrips.reduce((acc, t) => acc + t.pointsEarned, 0);
    const tripsByMode: Record<string, number> = {};
    for (const t of this.localTrips) {
      tripsByMode[t.transportMode] = (tripsByMode[t.transportMode] || 0) + 1;
    }
    return {
      userId: u?.id || 'user-elena-rios',
      fullName: u?.fullName || 'Elena Rios',
      email: u?.email || 'demo@ecocommute.org',
      avatarUrl: u?.avatarUrl || 'https://api.dicebear.com/7.x/bottts/svg?seed=elena',
      totalCo2SavedKg,
      totalDistanceKm,
      totalTrips: this.localTrips.length,
      currentPoints,
      currentLevel: u?.currentLevel || 3,
      totalCaloriesBurned,
      treesEquivalent: Math.round((totalCo2SavedKg / 21.77) * 100) / 100,
      weeklyTrend: [
        { dayOfWeek: 'Lun', co2SavedGrams: 680 },
        { dayOfWeek: 'Mar', co2SavedGrams: 1156 },
        { dayOfWeek: 'Mié', co2SavedGrams: 540 },
        { dayOfWeek: 'Jue', co2SavedGrams: 1445 },
        { dayOfWeek: 'Vie', co2SavedGrams: 890 },
        { dayOfWeek: 'Sáb', co2SavedGrams: 420 },
        { dayOfWeek: 'Dom', co2SavedGrams: 310 }
      ],
      tripsByMode,
      recentBadges: this.computeLocalDashboardBadges(currentPoints, totalCo2SavedKg, this.localTrips.length)
    };
  }

  buildFallbackCommunityImpact(): CommunityImpact {
    return {
      totalCo2SavedTons: 0.42,
      totalCleanKm: 214.5,
      totalTrips: 23 + this.localTrips.length,
      totalActiveUsers: 7,
      totalTreesEquivalent: 19.3
    };
  }

  buildFallbackRecommendation(): AiRecommendation {
    return {
      title: 'Corredor ciclista Arequipa – Salaverry',
      recommendation:
        'Si sales entre las 7:00 y 9:00 a.m., toma la ciclovía segregada de Av. Salaverry o Av. Arequipa: evitarás hasta 1,445 g de CO₂ por trayecto, ahorrarás 12 minutos frente al tráfico vehicular y sumarás puntos extra para tu racha semanal.',
      advisor: 'Asesor de Movilidad EcoCommute'
    };
  }

  getDashboardSummary(): Observable<DashboardSummary> {
    // Sin semana registrada se muestra la semana vacia real, nunca la de ejemplo
    return this.readFrom(
      () => this.http.get<DashboardSummary>(`${this.base}/api/v1/dashboard/summary`).pipe(
        map(res => ({ ...res, weeklyTrend: res?.weeklyTrend ?? [] }))
      ),
      () => this.buildFallbackDashboardSummary()
    );
  }

  getCommunityImpact(): Observable<CommunityImpact> {
    return this.readFrom(() => this.http.get<CommunityImpact>(`${this.base}/api/v1/dashboard/community-impact`), () =>
      this.buildFallbackCommunityImpact()
    );
  }

  getRecommendations(): Observable<AiRecommendation> {
    // Gemini puede tardar varios segundos: no cuenta como servidor despertando
    return this.readFrom(
      () => this.http.get<AiRecommendation>(`${this.base}/api/v1/dashboard/recommendations`),
      () => this.buildFallbackRecommendation(),
      { trackSlow: false }
    );
  }

  // HU06, HU10, HU11 - Gamificación
  private buildFallbackGamificationStats(): GamificationStats {
    const totalCo2SavedKg =
      Math.round((this.localTrips.reduce((acc, t) => acc + t.co2SavedGrams, 0) / 1000) * 100) / 100;
    const totalDistanceKm =
      Math.round(this.localTrips.reduce((acc, t) => acc + t.distanceKm, 0) * 100) / 100;
    const currentPoints = this.localTrips.reduce((acc, t) => acc + t.pointsEarned, 0);
    return {
      currentPoints,
      totalCo2SavedKg,
      totalDistanceKm,
      streakDays: this.auth.currentUser?.streakDays || 5,
      totalTrips: this.localTrips.length
    };
  }

  getGamificationStats(): Observable<GamificationStats> {
    return this.readFrom(() => this.http.get<GamificationStats>(`${this.base}/api/v1/gamification/stats`), () => this.buildFallbackGamificationStats());
  }

  private buildFallbackMilestones(): GamificationMilestones {
    const points = this.localTrips.reduce((acc, t) => acc + t.pointsEarned, 0);
    const nextMilestone =
      points < 100 ? 100 : points < 300 ? 300 : points < 700 ? 700 : points < 1500 ? 1500 : 3000;
    return {
      currentLevel: this.auth.currentUser?.currentLevel || 3,
      currentPoints: points,
      nextMilestonePoints: nextMilestone,
      progressPercentage: Math.min(100, Math.round((points / nextMilestone) * 100))
    };
  }

  getGamificationMilestones(): Observable<GamificationMilestones> {
    return this.readFrom(() => this.http.get<GamificationMilestones>(`${this.base}/api/v1/gamification/milestones`), () => this.buildFallbackMilestones());
  }

  getUserBadges(): Observable<DashboardBadge[]> {
    const pts = this.localTrips.reduce((acc, t) => acc + t.pointsEarned, 0);
    const co2Kg = this.localTrips.reduce((acc, t) => acc + t.co2SavedGrams, 0) / 1000;
    const fallback = this.computeLocalDashboardBadges(pts, co2Kg, this.localTrips.length);
    return this.readFrom(() => this.http.get<DashboardBadge[]>(`${this.base}/api/v1/gamification/badges`), () => fallback);
  }

  getBadgeCatalog(): Observable<BadgeCatalogItem[]> {
    return this.readFrom(() => this.http.get<BadgeCatalogItem[]>(`${this.base}/api/v1/gamification/badges/catalog`), () => this.localBadges);
  }

  private computeLocalDashboardBadges(points: number, co2Kg: number, tripsCount: number): DashboardBadge[] {
    const streakDays = this.auth.currentUser?.streakDays ?? 1;
    return this.localBadges.map(b => {
      const pRatio = b.requiredPoints > 0 ? Math.min(1, points / b.requiredPoints) : 1;
      const cRatio = b.requiredCo2SavedKg > 0 ? Math.min(1, co2Kg / b.requiredCo2SavedKg) : 1;
      const tRatio = b.requiredTrips > 0 ? Math.min(1, tripsCount / b.requiredTrips) : 1;
      const sRatio = b.requiredStreakDays > 0 ? Math.min(1, streakDays / b.requiredStreakDays) : 1;
      const ratio = Math.min(pRatio, cRatio, tRatio, sRatio);
      return {
        id: b.id,
        code: b.code,
        title: b.title,
        description: b.description,
        iconEmoji: b.iconEmoji,
        unlocked: ratio >= 1,
        progressPercent: Math.round(ratio * 100)
      };
    });
  }

  // HU08 - Leaderboard Distrital
  private buildFallbackLeaderboard(district?: string, sortBy: 'co2' | 'points' = 'co2'): LeaderboardEntry[] {
    const source: LeaderboardEntry[] = this.cachedLiveLeaderboard || [
      {
        userId: 'u-sofia',
        fullName: 'Sofia Morales',
        avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=sofia',
        district: 'Surco',
        totalCo2SavedKg: 12.33,
        currentPoints: 390,
        tripsCount: 5,
        streakDays: 1,
        rank: 1
      },
      {
        userId: 'u-mateo',
        fullName: 'Mateo Silva',
        avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=mateo',
        district: 'Lince',
        totalCo2SavedKg: 12.24,
        currentPoints: 384,
        tripsCount: 6,
        streakDays: 1,
        rank: 2
      },
      {
        userId: 'u-elena',
        fullName: 'Elena Rios',
        avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=elena',
        district: 'San Isidro',
        totalCo2SavedKg: 3.15,
        currentPoints: this.auth.currentUser?.fullName === 'Elena Rios' ? (this.auth.currentUser.currentPoints || 100) : 100,
        tripsCount: 4,
        streakDays: 1,
        rank: 3
      },
      {
        userId: 'u-diego',
        fullName: 'Diego Torres',
        avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=diego',
        district: 'Breña',
        totalCo2SavedKg: 2.55,
        currentPoints: 80,
        tripsCount: 1,
        streakDays: 1,
        rank: 4
      },
      {
        userId: 'u-carlos',
        fullName: 'Carlos Mendoza',
        avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=carlos',
        district: 'Surquillo',
        totalCo2SavedKg: 2.21,
        currentPoints: 70,
        tripsCount: 2,
        streakDays: 1,
        rank: 5
      },
      {
        userId: 'u-lucia',
        fullName: 'Lucía Vega',
        avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=lucia',
        district: 'Barranco',
        totalCo2SavedKg: 1.36,
        currentPoints: 43,
        tripsCount: 1,
        streakDays: 1,
        rank: 6
      }
    ];
    const filtered = district && district !== 'ALL' ? source.filter(s => s.district === district) : source;
    const sorted = [...filtered].sort((a, b) =>
      sortBy === 'points' ? b.currentPoints - a.currentPoints : b.totalCo2SavedKg - a.totalCo2SavedKg
    );
    return sorted.map((item, idx) => ({ ...item, rank: idx + 1 }));
  }

  getLeaderboard(district?: string, sortBy: 'co2' | 'points' = 'co2'): Observable<LeaderboardEntry[]> {
    const fallback = this.buildFallbackLeaderboard(district, sortBy);
    let params = new HttpParams().set('sortBy', sortBy);
    if (district && district !== 'ALL') {
      params = params.set('district', district);
    }
    return this.readFrom(
      () => this.http.get<LeaderboardEntry[]>(`${this.base}/api/v1/leaderboard`, { params }).pipe(
        map(list => {
          const cleaned = (list || [])
            .filter(item => !item.fullName?.toLowerCase().includes('administrador'))
            .map((item, idx) => ({ ...item, rank: idx + 1 }));
          if (!district || district === 'ALL') {
            this.cachedLiveLeaderboard = cleaned;
          }
          return cleaned;
        })
      ),
      () => fallback
    );
  }

  getDistrictsSummary(): Observable<DistrictsSummary> {
    const fallback: DistrictsSummary = {
      activeDistrictsCount: 6,
      activeDistricts: ['San Isidro', 'Lince', 'Surco', 'Surquillo', 'Barranco', 'Breña'],
      totalRankedUsers: 6
    };
    return this.readFrom(() => this.http.get<DistrictsSummary>(`${this.base}/api/v1/leaderboard/districts/summary`), () => fallback);
  }

  // HU12, HU13, HU14 - Recompensas, Canjes y Retos
  getRewards(): Observable<RewardItem[]> {
    return this.readFrom(
      () => this.http.get<RewardItem[]>(`${this.base}/api/v1/rewards`).pipe(
        tap(list => {
          this.backendOnlineSubject.next(true);
          if (list?.length) this.localRewards = list;
        })
      ),
      () => this.localRewards.filter(r => r.active)
    );
  }

  redeemReward(rewardId: number): Observable<RedeemResponse> {
    return this.afterSession(() => this.http.post<RedeemResponse>(`${this.base}/api/v1/rewards/${rewardId}/redeem`, {}).pipe(
      timeout(4000),
      tap(res => {
        this.backendOnlineSubject.next(true);
        if (res?.redemption) {
          this.localRedemptions = [res.redemption, ...this.localRedemptions];
          this.auth.updatePointsAndLevel(-res.redemption.pointsUsed);
        }
      }),
      catchError(
        this.writeFallback(() => {
          const reward = this.localRewards.find(r => r.id === rewardId);
          if (!reward) throw new Error('Beneficio no encontrado');
          const currentPts = this.auth.currentUser?.currentPoints || 0;
          if (currentPts < reward.pointsCost) {
            throw { error: { message: 'Aún no tienes suficientes puntos disponibles para este canje.' } };
          }
          const redemption: RedemptionItem = {
            id: Date.now(),
            rewardCode: reward.code,
            rewardTitle: reward.title,
            rewardIconEmoji: reward.iconEmoji,
            pointsUsed: reward.pointsCost,
            status: 'COMPLETED',
            createdAt: new Date().toISOString()
          };
          this.localRedemptions = [redemption, ...this.localRedemptions];
          this.auth.updatePointsAndLevel(-reward.pointsCost);
          return { redemption };
        })
      )
    ));
  }

  getRedemptions(): Observable<RedemptionItem[]> {
    return this.readFrom(
      () => this.http.get<RedemptionItem[]>(`${this.base}/api/v1/redemptions`).pipe(
        tap(list => {
          this.backendOnlineSubject.next(true);
          if (list) this.localRedemptions = list;
        })
      ),
      () => [...this.localRedemptions]
    );
  }

  getChallenges(): Observable<ChallengeItem[]> {
    return this.readFrom(
      () => this.http.get<ChallengeItem[]>(`${this.base}/api/v1/challenges`).pipe(
        map(list =>
          (list || []).map(c =>
            c.periodEnd && c.periodEnd < '2026-11-28' ? { ...c, periodStart: '2026-11-01', periodEnd: '2026-11-30' } : c
          )
      ),
      tap(list => {
        this.backendOnlineSubject.next(true);
        if (list?.length) this.localChallenges = list;
      })
      ),
      () => this.localChallenges.filter(c => c.active)
    );
  }

  // HU12, HU13 - Administración CRUD (ROLE_ADMIN)
  getAdminRewards(): Observable<RewardItem[]> {
    return this.readFrom(
      () => this.http.get<RewardItem[]>(`${this.base}/api/v1/admin/rewards`).pipe(
        tap(list => {
          this.backendOnlineSubject.next(true);
          if (list) this.localRewards = list;
        })
      ),
      () => [...this.localRewards]
    );
  }

  createAdminReward(req: RewardRequest): Observable<RewardItem> {
    return this.afterSession(() => this.http.post<RewardItem>(`${this.base}/api/v1/admin/rewards`, req).pipe(
      timeout(4000),
      tap(saved => {
        this.backendOnlineSubject.next(true);
        this.localRewards = [...this.localRewards, saved];
      }),
      catchError(
        this.writeFallback(() => {
          const created: RewardItem = { ...req, id: Date.now() };
          this.localRewards = [...this.localRewards, created];
          return created;
        })
      )
    ));
  }

  updateAdminReward(id: number, req: RewardRequest): Observable<RewardItem> {
    return this.afterSession(() => this.http.put<RewardItem>(`${this.base}/api/v1/admin/rewards/${id}`, req).pipe(
      timeout(4000),
      tap(updated => {
        this.backendOnlineSubject.next(true);
        this.localRewards = this.localRewards.map(r => (r.id === id ? updated : r));
      }),
      catchError(
        this.writeFallback(() => {
          const updated: RewardItem = { ...req, id };
          this.localRewards = this.localRewards.map(r => (r.id === id ? updated : r));
          return updated;
        })
      )
    ));
  }

  deleteAdminReward(id: number): Observable<void> {
    return this.afterSession(() => this.http.delete<void>(`${this.base}/api/v1/admin/rewards/${id}`).pipe(
      timeout(4000),
      tap(() => {
        this.backendOnlineSubject.next(true);
        this.localRewards = this.localRewards.filter(r => r.id !== id);
      }),
      catchError(
        this.writeFallback(() => {
          this.localRewards = this.localRewards.filter(r => r.id !== id);
          return void 0;
        })
      )
    ));
  }

  getAdminChallenges(): Observable<ChallengeItem[]> {
    return this.readFrom(
      () => this.http.get<ChallengeItem[]>(`${this.base}/api/v1/admin/challenges`).pipe(
        tap(list => {
          this.backendOnlineSubject.next(true);
          if (list) this.localChallenges = list;
        })
      ),
      () => [...this.localChallenges]
    );
  }

  createAdminChallenge(req: ChallengeRequest): Observable<ChallengeItem> {
    return this.afterSession(() => this.http.post<ChallengeItem>(`${this.base}/api/v1/admin/challenges`, req).pipe(
      timeout(4000),
      tap(saved => {
        this.backendOnlineSubject.next(true);
        this.localChallenges = [...this.localChallenges, saved];
      }),
      catchError(
        this.writeFallback(() => {
          const created: ChallengeItem = { ...req, id: Date.now() };
          this.localChallenges = [...this.localChallenges, created];
          return created;
        })
      )
    ));
  }

  updateAdminChallenge(id: number, req: ChallengeRequest): Observable<ChallengeItem> {
    return this.afterSession(() => this.http.put<ChallengeItem>(`${this.base}/api/v1/admin/challenges/${id}`, req).pipe(
      timeout(4000),
      tap(updated => {
        this.backendOnlineSubject.next(true);
        this.localChallenges = this.localChallenges.map(c => (c.id === id ? updated : c));
      }),
      catchError(
        this.writeFallback(() => {
          const updated: ChallengeItem = { ...req, id };
          this.localChallenges = this.localChallenges.map(c => (c.id === id ? updated : c));
          return updated;
        })
      )
    ));
  }

  deleteAdminChallenge(id: number): Observable<void> {
    return this.afterSession(() => this.http.delete<void>(`${this.base}/api/v1/admin/challenges/${id}`).pipe(
      timeout(4000),
      tap(() => {
        this.backendOnlineSubject.next(true);
        this.localChallenges = this.localChallenges.filter(c => c.id !== id);
      }),
      catchError(
        this.writeFallback(() => {
          this.localChallenges = this.localChallenges.filter(c => c.id !== id);
          return void 0;
        })
      )
    ));
  }
}
