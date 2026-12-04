import { Component, OnInit, AfterViewInit, OnDestroy, Inject, PLATFORM_ID, NgZone } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { ApiService } from '../../services/api.service';
import { I18nService } from '../../services/i18n.service';
import { FormCheck } from '../../services/form-check';
import { LimaPlaceSuggestion, LimaPlacesService } from '../../services/lima-places.service';
import { RouteOption, RoutePlanResponse, TransportMode } from '../../models/api.models';
import { EcoIconComponent } from '../icon/eco-icon.component';
import { CountUpDirective } from '../../directives/count-up.directive';

export type { LimaPlaceSuggestion };

interface LimaPreset {
  label: string;
  corridorTag: string;
  originName: string;
  originLat: number;
  originLng: number;
  destName: string;
  destLat: number;
  destLng: number;
}

@Component({
  selector: 'app-routes-planner',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    EcoIconComponent,
    CountUpDirective,
    MatAutocompleteModule,
    MatButtonModule,
    MatChipsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSnackBarModule
  ],
  template: `
    <section class="page-section">
      <!-- Cabecera con Título -->
      <div class="section-header-row">
        <div>
          <span class="eyebrow-tag">
            <app-icon name="route" [size]="14"></app-icon>
            {{ i18n.t('routes.eyebrow') }}
          </span>
          <h1 class="page-title">{{ i18n.t('routes.title') }}</h1>
          <p class="page-subtitle">{{ i18n.t('routes.subtitle') }}</p>
        </div>
      </div>

      <!-- Corredores Rápidos: Centrados sobre el Mapa de Simulación -->
      <div class="preset-chips-centered-wrapper" role="region" [attr.aria-label]="i18n.t('routes.presetsAria')">
        <mat-chip-listbox [attr.aria-label]="i18n.t('routes.presetsSelectAria')">
          <mat-chip-option
            *ngFor="let p of presets; let idx = index"
            class="corridor-preset-chip"
            [value]="idx"
            [selected]="activePresetIndex === idx"
            [class.is-active-preset]="activePresetIndex === idx"
            (click)="applyPreset(p, idx)"
          >
            <div class="corridor-chip-content">
              <span class="corridor-chip-label">{{ p.label }}</span>
              <span class="corridor-chip-tag">{{ p.corridorTag }}</span>
            </div>
          </mat-chip-option>
        </mat-chip-listbox>
      </div>

      <!-- 1. Escenario Unificado: Controles Verticales + Mapa Interactivo en un solo contenedor -->
      <div class="planner-unified-stage">
        <form (ngSubmit)="calculateRoutes()" class="planner-sidebar-form">
          <div class="planner-title-row">
            <h3>{{ i18n.t('routes.configureTrip') }}</h3>
            <button
              type="button"
              class="btn-swap-stops"
              (click)="swapOriginAndDest()"
              [title]="i18n.t('routes.swapStops')"
              [attr.aria-label]="i18n.t('routes.swapStops')"
            >
              <span>⇅</span>
              <small>{{ i18n.t('routes.swapStops') }}</small>
            </button>
          </div>

          <div class="vertical-route-stops">
            <mat-form-field appearance="outline" class="full-width">
              <mat-label>{{ i18n.t('routes.origin') }}</mat-label>
              <app-icon matPrefix name="pin" [size]="16"></app-icon>
              <input
                matInput
                type="text"
                [(ngModel)]="originName"
                (ngModelChange)="onOriginQueryChange($event)"
                (focus)="onOriginFocus()"
                name="originName"
                required
                [attr.title]="originName"
                [placeholder]="i18n.t('routes.originPlaceholder')"
                [matAutocomplete]="originAuto"
              />
              <button
                *ngIf="originName"
                type="button"
                matSuffix
                class="input-clear-btn"
                [title]="i18n.t('routes.clearField')"
                [attr.aria-label]="i18n.t('routes.clearField')"
                (mousedown)="$event.preventDefault()"
                (click)="clearOrigin()"
              >
                <app-icon name="close" [size]="14"></app-icon>
              </button>
              <mat-autocomplete
                #originAuto="matAutocomplete"
                class="eco-place-autocomplete"
                (optionSelected)="selectOriginPlace($event.option.value)"
              >
                <mat-option *ngFor="let loc of originSuggestions" [value]="loc.name">
                  <div class="eco-place-option">
                    <span class="eco-place-pin"><app-icon name="pin" [size]="14"></app-icon></span>
                    <div class="eco-place-copy">
                      <strong>{{ loc.name }}</strong>
                      <small>
                        {{ loc.district }} · {{ loc.tag }}
                        <span class="live-osm-badge" *ngIf="loc.isLiveOsm">{{ i18n.t('routes.liveMapTag') }}</span>
                      </small>
                    </div>
                  </div>
                </mat-option>
              </mat-autocomplete>
            </mat-form-field>

            <mat-form-field appearance="outline" class="full-width">
              <mat-label>{{ i18n.t('routes.destination') }}</mat-label>
              <app-icon matPrefix name="flag" [size]="16"></app-icon>
              <input
                matInput
                type="text"
                [(ngModel)]="destName"
                (ngModelChange)="onDestQueryChange($event)"
                (focus)="onDestFocus()"
                name="destName"
                required
                [attr.title]="destName"
                [placeholder]="i18n.t('routes.destinationPlaceholder')"
                [matAutocomplete]="destAuto"
              />
              <button
                *ngIf="destName"
                type="button"
                matSuffix
                class="input-clear-btn"
                [title]="i18n.t('routes.clearField')"
                [attr.aria-label]="i18n.t('routes.clearField')"
                (mousedown)="$event.preventDefault()"
                (click)="clearDest()"
              >
                <app-icon name="close" [size]="14"></app-icon>
              </button>
              <mat-autocomplete
                #destAuto="matAutocomplete"
                class="eco-place-autocomplete"
                (optionSelected)="selectDestPlace($event.option.value)"
              >
                <mat-option *ngFor="let loc of destSuggestions" [value]="loc.name">
                  <div class="eco-place-option">
                    <span class="eco-place-pin dest"><app-icon name="flag" [size]="14"></app-icon></span>
                    <div class="eco-place-copy">
                      <strong>{{ loc.name }}</strong>
                      <small>
                        {{ loc.district }} · {{ loc.tag }}
                        <span class="live-osm-badge" *ngIf="loc.isLiveOsm">{{ i18n.t('routes.liveMapTag') }}</span>
                      </small>
                    </div>
                  </div>
                </mat-option>
              </mat-autocomplete>
            </mat-form-field>
          </div>

          <div class="form-group">
            <label>{{ i18n.t('routes.travelMode') }}</label>
            <div class="mode-pills-vertical" role="group" [attr.aria-label]="i18n.t('routes.travelMode')">
              <button
                type="button"
                class="mode-pill-row"
                [attr.aria-pressed]="selectedProfile === 'BICYCLE'"
                [class.selected]="selectedProfile === 'BICYCLE'"
                (click)="selectedProfile = 'BICYCLE'; calculateRoutes()"
              >
                <app-icon name="bike" [size]="18"></app-icon>
                <span>{{ i18n.t('routes.modeBike') }}</span>
                <small>0 g CO₂/km</small>
              </button>

              <button
                type="button"
                class="mode-pill-row"
                [attr.aria-pressed]="selectedProfile === 'WALKING'"
                [class.selected]="selectedProfile === 'WALKING'"
                (click)="selectedProfile = 'WALKING'; calculateRoutes()"
              >
                <app-icon name="walk" [size]="18"></app-icon>
                <span>{{ i18n.t('routes.modeWalk') }}</span>
                <small>0 g CO₂/km</small>
              </button>

              <button
                type="button"
                class="mode-pill-row"
                [attr.aria-pressed]="selectedProfile === 'CAR'"
                [class.selected]="selectedProfile === 'CAR'"
                (click)="selectedProfile = 'CAR'; calculateRoutes()"
              >
                <app-icon name="car" [size]="18"></app-icon>
                <span>{{ i18n.t('routes.modeCar') }}</span>
                <small>170 g CO₂/km</small>
              </button>
            </div>
          </div>

          <label class="checkbox-label">
            <input type="checkbox" [(ngModel)]="enableAiOptimization" name="enableAi" />
            <span>{{ i18n.t('routes.prioritizeTrees') }}</span>
          </label>

          <details class="coords-drawer">
            <summary>
              <app-icon name="sliders" [size]="14"></app-icon>
              <span>{{ i18n.t('routes.manualGps') }}</span>
            </summary>
            <div class="coords-drawer-body">
              <div class="form-row-2">
                <mat-form-field appearance="outline">
                  <mat-label>{{ i18n.t('routes.latOrigin') }}</mat-label>
                  <input matInput type="number" step="0.0001" min="-90" max="90" [(ngModel)]="originLat" name="originLat" required />
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>{{ i18n.t('routes.lngOrigin') }}</mat-label>
                  <input matInput type="number" step="0.0001" min="-180" max="180" [(ngModel)]="originLng" name="originLng" required />
                </mat-form-field>
              </div>
              <div class="form-row-2">
                <mat-form-field appearance="outline">
                  <mat-label>{{ i18n.t('routes.latDest') }}</mat-label>
                  <input matInput type="number" step="0.0001" min="-90" max="90" [(ngModel)]="destLat" name="destLat" required />
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>{{ i18n.t('routes.lngDest') }}</mat-label>
                  <input matInput type="number" step="0.0001" min="-180" max="180" [(ngModel)]="destLng" name="destLng" required />
                </mat-form-field>
              </div>
            </div>
          </details>

          <button mat-flat-button color="primary" type="submit" class="btn-emerald full-width" [disabled]="loading">
            <app-icon name="route" [size]="17"></app-icon>
            <span>{{ loading ? i18n.t('routes.calculating') : i18n.t('routes.updateMap') }}</span>
          </button>

          <div class="saving-teaser" *ngIf="planResult as r">
            <svg class="teaser-leaf leaf-1" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19C5 10 10 5 20 4c0 10-4 15-13 15z" fill="currentColor" /></svg>
            <svg class="teaser-leaf leaf-2" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19C5 10 10 5 20 4c0 10-4 15-13 15z" fill="currentColor" /></svg>
            <svg class="teaser-leaf leaf-3" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19C5 10 10 5 20 4c0 10-4 15-13 15z" fill="currentColor" /></svg>
            <small>{{ i18n.t('routes.savingsTeaser') }}</small>
            <strong><span [appCountUp]="r.aiGreenCorridorRoute.co2SavedGrams"></span> {{ i18n.t('routes.gramsCo2') }}</strong>
            <span class="teaser-pts">+<span [appCountUp]="r.aiGreenCorridorRoute.potentialPoints"></span> {{ i18n.t('routes.savingsPts') }}</span>
          </div>
        </form>

        <div class="planner-map-pane">
          <div class="map-overlay-bar">
            <strong>{{ originName }} → {{ destName }}</strong>
            <div class="map-legend-pills">
              <span class="legend-chip eco"><i class="dot-green"></i> {{ i18n.t('routes.legendGreen') }}</span>
              <span class="legend-chip direct"><i class="dot-blue"></i> {{ i18n.t('routes.legendDirect') }}</span>
              <span class="legend-chip car"><i class="dot-red"></i> {{ i18n.t('routes.legendCar') }}</span>
            </div>
          </div>
          <div class="map-loading-bar" *ngIf="loading"></div>
                    <div id="eco-leaflet-map" class="leaflet-box-tall"></div>
        </div>
      </div>

      <div class="toast-success" *ngIf="recordedBanner">
        <app-icon name="check" [size]="18"></app-icon>
        <span>{{ recordedBanner }}</span>
      </div>

      <!-- 2. Comparativa: 3 tarjetas con filas alineadas (subgrid) -->
      <div class="route-cards-grid" *ngIf="planResult as res">
        <article
          class="route-card"
          *ngFor="let opt of getOrderedRoutes(res)"
          [ngClass]="'route-card--' + modeClass(opt)"
          [class.is-recommended]="isRecommended(opt, res)"
        >
          <header class="route-card-head">
            <span class="route-card-icon">
              <app-icon [name]="opt.mode" [size]="30"></app-icon>
            </span>
            <div class="route-card-heading">
              <span class="route-card-kicker">{{ modeLabel(opt) }}</span>
              <h3>{{ translateRouteTitle(opt) }}</h3>
            </div>
            <span class="route-card-badge" *ngIf="isRecommended(opt, res)">{{ i18n.t('routes.recommended') }}</span>
          </header>

          <div class="route-card-intro">
            <p class="route-card-summary">{{ translateRouteSummary(opt) }}</p>

            <div class="ai-provider-badge" *ngIf="opt.aiInsight?.advisor as advisor" [class.ai-provider-badge--fallback]="advisor === 'Heuristic fallback'">
              <span class="ai-provider-mark" aria-hidden="true">✦</span>
              <span>{{ advisor === 'Gemini' ? 'Generado por Gemini' : advisor === 'OpenAI' ? 'Generado por OpenAI' : 'Recomendación automática' }}</span>
            </div>
          </div>

          <ul class="route-card-metrics">
            <li>
              <app-icon name="route" [size]="16"></app-icon>
              <span class="metric-label">{{ i18n.t('routes.distanceTotal') }}</span>
              <strong><span [appCountUp]="opt.distanceKm" [decimals]="2"></span> km</strong>
            </li>
            <li>
              <app-icon name="clock" [size]="16"></app-icon>
              <span class="metric-label">{{ i18n.t('routes.timeEstimate') }}</span>
              <strong><span [appCountUp]="opt.durationMinutes"></span> min</strong>
            </li>
            <li>
              <app-icon name="flame" [size]="16"></app-icon>
              <span class="metric-label">{{ i18n.t('routes.activeEnergy') }}</span>
              <strong><span [appCountUp]="opt.caloriesBurned"></span> kcal</strong>
            </li>
            <li>
              <app-icon name="globe" [size]="16"></app-icon>
              <span class="metric-label">{{ i18n.t('routes.card.co2Emitted') }}</span>
              <strong><span [appCountUp]="opt.co2EmittedGrams"></span> g</strong>
            </li>
            <li>
              <app-icon name="tree" [size]="16"></app-icon>
              <span class="metric-label">{{ i18n.t('routes.greenIndex') }}</span>
              <strong *ngIf="opt.aiInsight as ai; else noGreen">{{ i18n.tn('routes.greenIndexValue', { green: ai.greenScore, shade: ai.shadeTreeCoveragePercent }) }}</strong>
              <ng-template #noGreen><strong class="metric-empty">{{ i18n.t('routes.card.noGreenData') }}</strong></ng-template>
            </li>
          </ul>

          <div class="route-card-bars">
            <div class="route-bar">
              <div class="route-bar-label">
                <span><app-icon name="leaf" [size]="14"></app-icon> {{ i18n.t('routes.co2Avoided') }}</span>
                <strong>{{ opt.co2SavedGrams > 0 ? '-' : '' }}<span [appCountUp]="opt.co2SavedGrams"></span> g</strong>
              </div>
              <div class="route-bar-track" role="presentation">
                <span class="route-bar-fill co2" [style.width.%]="barPercent(opt.co2SavedGrams, maxCo2(res))"></span>
              </div>
            </div>
            <div class="route-bar">
              <div class="route-bar-label">
                <span><app-icon name="clock" [size]="14"></app-icon> {{ i18n.t('routes.card.relativeTime') }}</span>
                <strong>{{ barPercent(opt.durationMinutes, maxDuration(res)) }}%</strong>
              </div>
              <div class="route-bar-track" role="presentation">
                <span class="route-bar-fill time" [style.width.%]="barPercent(opt.durationMinutes, maxDuration(res))"></span>
              </div>
            </div>
          </div>

          <button
            mat-flat-button
            type="button"
            class="route-card-cta"
            (click)="recordThisRoute(opt)"
          >
            <app-icon name="check" [size]="16"></app-icon>
            <span>{{ i18n.t('routes.recordTrip') }}</span>
            <span class="route-card-cta-pts" *ngIf="opt.potentialPoints > 0">+{{ opt.potentialPoints }} pts</span>
          </button>
        </article>
      </div>
    </section>
  `
})
export class RoutesPlannerComponent implements OnInit, AfterViewInit, OnDestroy {
  originName = 'San Isidro (Centro Financiero)';
  originLat = -12.0965;
  originLng = -77.0285;
  destName = 'Miraflores (Parque Kennedy)';
  destLat = -12.1215;
  destLng = -77.0298;
  selectedProfile: 'BICYCLE' | 'WALKING' | 'CAR' = 'BICYCLE';
  enableAiOptimization = true;
  loading = false;
  planResult: RoutePlanResponse | null = null;
  recordedBanner = '';
  activePresetIndex = 0;

  presets: LimaPreset[] = [
    {
      label: 'San Isidro → Miraflores',
      corridorTag: '3.6 km',
      originName: 'San Isidro (Centro Financiero)',
      originLat: -12.0965,
      originLng: -77.0285,
      destName: 'Miraflores (Parque Kennedy)',
      destLat: -12.1215,
      destLng: -77.0298
    },
    {
      label: 'Jesús María → San Isidro',
      corridorTag: '4.2 km',
      originName: 'Av. Salaverry (Jesús María)',
      originLat: -12.085,
      originLng: -77.045,
      destName: 'San Isidro (Óvalo Gutiérrez)',
      destLat: -12.1112,
      destLng: -77.0365
    },
    {
      label: 'Miraflores → Barranco',
      corridorTag: '4.1 km',
      originName: 'Parque Kennedy (Miraflores)',
      originLat: -12.1215,
      originLng: -77.0298,
      destName: 'Plaza de Barranco',
      destLat: -12.1492,
      destLng: -77.0218
    },
    {
      label: 'UNMSM → Centro',
      corridorTag: '5.4 km',
      originName: 'Ciudad Universitaria',
      originLat: -12.056,
      originLng: -77.0845,
      destName: 'Plaza San Martín (Cercado)',
      destLat: -12.0515,
      destLng: -77.0346
    }
  ];

  private isBrowser = false;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private L: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private map: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private polylines: any[] = [];
  private planRequestId = 0;
  private lastDrawnKey = '';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private riderMarker: any = null;
  private riderFrame = 0;
  private lastResolvedOrigin = 'San Isidro (Centro Financiero)';
  private lastResolvedDest = 'Miraflores (Parque Kennedy)';
  private originSearchTimer: ReturnType<typeof setTimeout> | null = null;
  private destSearchTimer: ReturnType<typeof setTimeout> | null = null;

  originSuggestions: LimaPlaceSuggestion[] = [];
  destSuggestions: LimaPlaceSuggestion[] = [];

  constructor(
    @Inject(PLATFORM_ID) platformId: object,
    private zone: NgZone,
    private api: ApiService,
    public i18n: I18nService,
    private limaPlaces: LimaPlacesService,
    private router: Router,
    private route: ActivatedRoute,
    private snackBar: MatSnackBar
  ) {
    this.isBrowser = isPlatformBrowser(platformId);
    this.originSuggestions = this.limaPlaces.baseCatalog.slice(0, 10);
    this.destSuggestions = this.limaPlaces.baseCatalog.slice(0, 10);
  }

  ngOnInit(): void {
    const rawPreset = this.route.snapshot.queryParamMap.get('preset');
    const idx = rawPreset !== null ? Number(rawPreset) : NaN;
    if (!Number.isNaN(idx) && idx >= 0 && idx < this.presets.length) {
      this.applyPreset(this.presets[idx], idx);
    } else {
      this.calculateRoutes();
    }
  }

  async ngAfterViewInit(): Promise<void> {
    if (!this.isBrowser) return;
    try {
      const leafletModule = await import('leaflet');
      this.L = leafletModule.default || leafletModule;
      this.initMap();
      if (this.planResult) {
        this.drawRoutesOnMap(this.planResult);
      }
    } catch {
      // Fallback if leaflet fails in headless test
    }
  }

  onOriginFocus(): void {
    if (!this.originName || this.originName === this.lastResolvedOrigin) {
      this.originSuggestions = this.limaPlaces.baseCatalog.slice(0, 12);
    } else {
      this.onOriginQueryChange(this.originName);
    }
  }

  onDestFocus(): void {
    if (!this.destName || this.destName === this.lastResolvedDest) {
      this.destSuggestions = this.limaPlaces.baseCatalog.slice(0, 12);
    } else {
      this.onDestQueryChange(this.destName);
    }
  }

  clearOrigin(): void {
    this.originName = '';
    this.originSuggestions = this.limaPlaces.baseCatalog.slice(0, 12);
  }

  clearDest(): void {
    this.destName = '';
    this.destSuggestions = this.limaPlaces.baseCatalog.slice(0, 12);
  }

  swapOriginAndDest(): void {
    const tmpName = this.originName;
    const tmpLat = this.originLat;
    const tmpLng = this.originLng;
    this.originName = this.destName;
    this.originLat = this.destLat;
    this.originLng = this.destLng;
    this.destName = tmpName;
    this.destLat = tmpLat;
    this.destLng = tmpLng;
    this.lastResolvedOrigin = this.originName;
    this.lastResolvedDest = this.destName;
    this.activePresetIndex = -1;
    this.calculateRoutes(true);
  }

  onOriginQueryChange(query: string): void {
    this.originSuggestions = this.limaPlaces.filterLocal(query, 10);
    if (this.originSearchTimer) clearTimeout(this.originSearchTimer);
    if (!query || query.trim().length < 2) return;
    this.originSearchTimer = setTimeout(() => {
      this.limaPlaces.searchLimaPlaces(query).subscribe(list => {
        this.originSuggestions = list;
      });
    }, 220);
  }

  onDestQueryChange(query: string): void {
    this.destSuggestions = this.limaPlaces.filterLocal(query, 10);
    if (this.destSearchTimer) clearTimeout(this.destSearchTimer);
    if (!query || query.trim().length < 2) return;
    this.destSearchTimer = setTimeout(() => {
      this.limaPlaces.searchLimaPlaces(query).subscribe(list => {
        this.destSuggestions = list;
      });
    }, 220);
  }

  selectOriginPlace(selectedName: string): void {
    const resolved = this.limaPlaces.resolveBestCoordinates(selectedName, this.originSuggestions, this.originLat, this.originLng);
    this.originName = resolved.matchedPlace?.name || selectedName;
    this.originLat = resolved.lat;
    this.originLng = resolved.lng;
    this.lastResolvedOrigin = this.originName;
    this.activePresetIndex = -1;
    this.calculateRoutes(true);
  }

  selectDestPlace(selectedName: string): void {
    const resolved = this.limaPlaces.resolveBestCoordinates(selectedName, this.destSuggestions, this.destLat, this.destLng);
    this.destName = resolved.matchedPlace?.name || selectedName;
    this.destLat = resolved.lat;
    this.destLng = resolved.lng;
    this.lastResolvedDest = this.destName;
    this.activePresetIndex = -1;
    this.calculateRoutes(true);
  }

  applyPreset(p: LimaPreset, idx: number): void {
    this.activePresetIndex = idx;
    this.originName = p.originName;
    this.originLat = p.originLat;
    this.originLng = p.originLng;
    this.destName = p.destName;
    this.destLat = p.destLat;
    this.destLng = p.destLng;
    this.lastResolvedOrigin = p.originName;
    this.lastResolvedDest = p.destName;
    this.calculateRoutes(true);
  }

  calculateRoutes(fromPreset = false): void {
    if (!fromPreset) {
      const check = new FormCheck(this.i18n)
        .rule(!!this.originName?.trim() && !!this.destName?.trim(), 'val.pickPlace')
        .number(this.originLat, 'routes.latOrigin', { min: -90, max: 90 })
        .number(this.originLng, 'routes.lngOrigin', { min: -180, max: 180 })
        .number(this.destLat, 'routes.latDest', { min: -90, max: 90 })
        .number(this.destLng, 'routes.lngDest', { min: -180, max: 180 });
      if (check.error) {
        this.api.showErrorPopup(check.error);
        return;
      }
      if (this.originName !== this.lastResolvedOrigin) {
        const o = this.limaPlaces.resolveBestCoordinates(this.originName, this.originSuggestions, this.originLat, this.originLng);
        this.originLat = o.lat;
        this.originLng = o.lng;
        this.lastResolvedOrigin = this.originName;
        if (!o.matchedPlace && this.originName.trim().length >= 3) {
          this.limaPlaces.searchLimaPlaces(this.originName).subscribe(list => {
            const live = list.find(x => x.isLiveOsm) || list[0];
            if (live) {
              this.originLat = live.lat;
              this.originLng = live.lng;
              this.executeRoutePlanRequest();
            }
          });
        }
      }
      if (this.destName !== this.lastResolvedDest) {
        const d = this.limaPlaces.resolveBestCoordinates(this.destName, this.destSuggestions, this.destLat, this.destLng);
        this.destLat = d.lat;
        this.destLng = d.lng;
        this.lastResolvedDest = this.destName;
        if (!d.matchedPlace && this.destName.trim().length >= 3) {
          this.limaPlaces.searchLimaPlaces(this.destName).subscribe(list => {
            const live = list.find(x => x.isLiveOsm) || list[0];
            if (live) {
              this.destLat = live.lat;
              this.destLng = live.lng;
              this.executeRoutePlanRequest();
            }
          });
        }
      }
      const matchIdx = this.presets.findIndex(
        p =>
          Math.abs(p.originLat - this.originLat) < 0.001 &&
          Math.abs(p.originLng - this.originLng) < 0.001 &&
          Math.abs(p.destLat - this.destLat) < 0.001 &&
          Math.abs(p.destLng - this.destLng) < 0.001
      );
      this.activePresetIndex = matchIdx;
    }

    this.executeRoutePlanRequest();
  }

  private executeRoutePlanRequest(): void {
    this.loading = true;
    const requestId = ++this.planRequestId;
    const req = {
      origin: { latitude: this.originLat, longitude: this.originLng },
      destination: { latitude: this.destLat, longitude: this.destLng },
      selectedProfile: this.selectedProfile,
      enableAiOptimization: this.enableAiOptimization
    };
    // Se quita al instante el trazado anterior para no mostrar una ruta vieja.
    this.clearMapLayers();
    let backendArrived = false;

    // Trazado real por calles en cuanto OSRM responde (sin esperar al backend).
    if (this.isBrowser) {
      this.api.previewStreetPlan(req).then(preview => {
        if (preview && !backendArrived && requestId === this.planRequestId) {
          this.zone.run(() => this.drawRoutesOnMap(preview));
        }
      });
    }

    this.api.planRoutes(req).subscribe({
      next: res => {
        if (requestId !== this.planRequestId) return;
        backendArrived = true;
        this.planResult = res;
        this.loading = false;
        this.drawRoutesOnMap(res);
      },
      error: () => {
        if (requestId === this.planRequestId) this.loading = false;
      }
    });
  }

  getOrderedRoutes(res: RoutePlanResponse): RouteOption[] {
    return [res.aiGreenCorridorRoute, res.standardProfileRoute, res.baselineCarRoute];
  }

  isRecommended(opt: RouteOption, res: RoutePlanResponse): boolean {
    return opt.id === res.recommendedRouteId || opt.isAiRecommended;
  }

  // Solo presentacion: clase y etiqueta por medio, y anchos relativos de las barras
  modeClass(opt: RouteOption): string {
    if (opt.mode === 'CAR_SOLO') return 'car';
    return opt.id === 'route-ai-green-corridor' ? 'green' : 'direct';
  }

  modeLabel(opt: RouteOption): string {
    if (opt.mode === 'CAR_SOLO') return this.i18n.t('routes.modeCar');
    if (opt.mode === 'WALKING') return this.i18n.t('routes.modeWalk');
    return this.i18n.t('routes.modeBike');
  }

  maxCo2(res: RoutePlanResponse): number {
    return Math.max(...this.getOrderedRoutes(res).map(o => o.co2SavedGrams || 0));
  }

  maxDuration(res: RoutePlanResponse): number {
    return Math.max(...this.getOrderedRoutes(res).map(o => o.durationMinutes || 0));
  }

  barPercent(value: number, max: number): number {
    if (!max || !value) return 0;
    return Math.round((value / max) * 100);
  }

  // Los titulos/resumenes de ruta pueden venir del backend en espanol (sin codigo propio);
  // se traducen por id + modo, que son estables, en vez de parchear el texto recibido.
  translateRouteTitle(opt: RouteOption): string {
    if (opt.id === 'route-baseline-car') return this.i18n.t('routes.result.carTitle');
    if (opt.id === 'route-standard-direct') {
      return opt.mode === 'WALKING'
        ? this.i18n.t('routes.result.walkDirectTitle')
        : this.i18n.t('routes.result.bikeDirectTitle');
    }
    if (opt.id === 'route-ai-green-corridor') {
      return opt.isAiRecommended
        ? this.i18n.t('routes.result.greenRecommendedTitle')
        : this.i18n.t('routes.result.greenTitle');
    }
    return opt.title;
  }

  translateRouteSummary(opt: RouteOption): string {
    if (opt.id === 'route-baseline-car') return this.i18n.t('routes.result.carSummary');
    if (opt.id === 'route-standard-direct') return this.i18n.t('routes.result.directSummary');
    if (opt.id === 'route-ai-green-corridor') {
      const advisor = opt.aiInsight?.advisor;
      const reasoning = opt.aiInsight?.ecoReasoning?.trim();
      if (reasoning && (advisor === 'Gemini' || advisor === 'OpenAI')) {
        return reasoning
          .replace(/\*\*(.*?)\*\*/g, '$1')
          .replace(/__(.*?)__/g, '$1')
          .replace(/^#+\s*/gm, '')
          .replace(/\n{2,}/g, ' ')
          .replace(/\n/g, ' ')
          .trim();
      }
      return this.i18n.t('routes.result.greenSummary');
    }
    return opt.summary;
  }

  recordThisRoute(opt: RouteOption): void {
    const mode: TransportMode = opt.mode || 'BICYCLE';
    this.api
      .recordTrip({
        transportMode: mode,
        originName: this.originName,
        originLat: this.originLat,
        originLng: this.originLng,
        destinationName: this.destName,
        destinationLat: this.destLat,
        destinationLng: this.destLng,
        distanceKm: opt.distanceKm,
        durationMinutes: opt.durationMinutes
      })
      .subscribe({
        next: saved => {
          this.recordedBanner = this.i18n.tn('routes.recordedMsg', {
            co2: saved.co2SavedGrams,
            points: saved.pointsEarned
          });
          setTimeout(
            () =>
              this.router.navigate(['/trips'], {
                queryParams: {
                  origin: this.originName,
                  destination: this.destName,
                  distance: opt.distanceKm,
                  duration: opt.durationMinutes,
                  mode
                }
              }),
            900
          );
        },
        error: err => this.showError(err)
      });
  }

  private showError(err: unknown): void {
    this.snackBar.open(this.api.describeError(err), this.i18n.t('api.close'), { duration: 5000 });
  }

  ngOnDestroy(): void {
    this.stopRider();
  }

  private stopRider(): void {
    cancelAnimationFrame(this.riderFrame);
    if (this.riderMarker && this.map) {
      this.map.removeLayer(this.riderMarker);
    }
    this.riderMarker = null;
  }

  // Ciclista que recorre el corredor verde en bucle (fuera de la zona de Angular)
  private startRider(coords: number[][]): void {
    this.stopRider();
    if (!this.L || !this.map || !coords || coords.length < 2) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    // Distancias acumuladas para avanzar a velocidad constante
    const cum: number[] = [0];
    for (let i = 1; i < coords.length; i++) {
      const dLat = coords[i][0] - coords[i - 1][0];
      const dLng = coords[i][1] - coords[i - 1][1];
      cum.push(cum[i - 1] + Math.hypot(dLat, dLng));
    }
    const total = cum[cum.length - 1];
    if (!total) return;

    const icon = this.L.divIcon({
      className: 'rider-marker',
      html: '<span class="rider-pulse"></span><span class="rider-dot"></span>',
      iconSize: [26, 26],
      iconAnchor: [13, 13]
    });
    this.riderMarker = this.L.marker(coords[0], { icon, interactive: false, keyboard: false }).addTo(this.map);

    const duration = 9000;
    const start = performance.now();
    this.zone.runOutsideAngular(() => {
      const step = (now: number): void => {
        const target = (((now - start) % duration) / duration) * total;
        let i = 1;
        while (i < cum.length - 1 && cum[i] < target) i++;
        const seg = cum[i] - cum[i - 1] || 1;
        const k = Math.min(Math.max((target - cum[i - 1]) / seg, 0), 1);
        const lat = coords[i - 1][0] + (coords[i][0] - coords[i - 1][0]) * k;
        const lng = coords[i - 1][1] + (coords[i][1] - coords[i - 1][1]) * k;
        this.riderMarker?.setLatLng([lat, lng]);
        this.riderFrame = requestAnimationFrame(step);
      };
      this.riderFrame = requestAnimationFrame(step);
    });
  }

  private initMap(): void {
    if (!this.L || this.map) return;
    const container = document.getElementById('eco-leaflet-map');
    if (!container) return;
    this.map = this.L.map(container).setView([this.originLat, this.originLng], 13);
    this.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(this.map);

    // Permite hacer clic en cualquier punto del mapa de Lima para fijar nuevo destino y recalcular
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.map.on('click', (e: any) => {
      if (!e?.latlng) return;
      this.zone.run(() => {
        this.destLat = Number(e.latlng.lat.toFixed(4));
        this.destLng = Number(e.latlng.lng.toFixed(4));
        this.destName = `Punto en Mapa (${this.destLat}, ${this.destLng})`;
        this.lastResolvedDest = this.destName;
        this.activePresetIndex = -1;
        this.calculateRoutes(true);
      });
    });
  }

  private clearMapLayers(): void {
    if (!this.map) return;
    for (const layer of this.polylines) {
      this.map.removeLayer(layer);
    }
    this.polylines = [];
    this.lastDrawnKey = '';
  }

  private drawRoutesOnMap(res: RoutePlanResponse): void {
    if (!this.L || !this.map) return;
    // Si el backend devuelve el mismo trazado que ya se pinto, no se redibuja.
    const key = JSON.stringify([
      res.baselineCarRoute?.pathCoordinates,
      res.standardProfileRoute?.pathCoordinates,
      res.aiGreenCorridorRoute?.pathCoordinates
    ]);
    if (key === this.lastDrawnKey && this.polylines.length) return;
    this.map.invalidateSize();
    this.clearMapLayers();
    this.lastDrawnKey = key;

    const drawPoly = (coords: number[][], color: string, weight: number, dashArray?: string) => {
      if (!coords?.length) return;
      const poly = this.L.polyline(coords, { color, weight, dashArray }).addTo(this.map);
      this.polylines.push(poly);

      // Animación de trazado solo para líneas continuas (la punteada se queda como está)
      if (!dashArray) {
        const path = poly.getElement?.() as SVGPathElement | undefined;
        if (path) {
          path.setAttribute('pathLength', '1');
          path.classList.add('route-draw');
          path.addEventListener('animationend', () => path.classList.remove('route-draw'), { once: true });
        }
      }
    };

    drawPoly(res.baselineCarRoute?.pathCoordinates, '#dc2626', 3, '6, 8');
    drawPoly(res.standardProfileRoute?.pathCoordinates, '#2563eb', 4);
    drawPoly(res.aiGreenCorridorRoute?.pathCoordinates, '#15803D', 6);

    // Los marcadores van en el origen y destino pedidos, aunque no haya trazado
    // real: nunca se dibuja una linea recta como sustituto.
    {
      const startPt = [this.originLat, this.originLng];
      const endPt = [this.destLat, this.destLng];

      const originIcon = this.L.divIcon({
        className: 'eco-map-pin-wrap',
        html: `<div class="eco-map-pin origin-pin" title="${this.originName}"><span>A</span></div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15]
      });
      const destIcon = this.L.divIcon({
        className: 'eco-map-pin-wrap',
        html: `<div class="eco-map-pin dest-pin" title="${this.destName}"><span>B</span></div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15]
      });

      const startMarker = this.L.marker(startPt, { icon: originIcon, draggable: true }).addTo(this.map);
      startMarker.bindTooltip(`<strong>Origen:</strong> ${this.originName}`, { direction: 'top', offset: [0, -14] });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      startMarker.on('dragend', (ev: any) => {
        const ll = ev.target.getLatLng();
        this.zone.run(() => {
          this.originLat = Number(ll.lat.toFixed(4));
          this.originLng = Number(ll.lng.toFixed(4));
          this.originName = `Origen (${this.originLat}, ${this.originLng})`;
          this.lastResolvedOrigin = this.originName;
          this.activePresetIndex = -1;
          this.calculateRoutes(true);
        });
      });

      const endMarker = this.L.marker(endPt, { icon: destIcon, draggable: true }).addTo(this.map);
      endMarker.bindTooltip(`<strong>Destino:</strong> ${this.destName}`, { direction: 'top', offset: [0, -14] });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      endMarker.on('dragend', (ev: any) => {
        const ll = ev.target.getLatLng();
        this.zone.run(() => {
          this.destLat = Number(ll.lat.toFixed(4));
          this.destLng = Number(ll.lng.toFixed(4));
          this.destName = `Destino (${this.destLat}, ${this.destLng})`;
          this.lastResolvedDest = this.destName;
          this.activePresetIndex = -1;
          this.calculateRoutes(true);
        });
      });

      this.polylines.push(startMarker, endMarker);
    }

    this.startRider(res.aiGreenCorridorRoute?.pathCoordinates);

    const boundsPts = [
      [this.originLat, this.originLng],
      [this.destLat, this.destLng],
      ...(res.aiGreenCorridorRoute?.pathCoordinates ?? []),
      ...(res.standardProfileRoute?.pathCoordinates ?? [])
    ];
    this.map.fitBounds(this.L.latLngBounds(boundsPts), { padding: [36, 36] });
  }
}

