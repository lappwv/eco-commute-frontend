import { Component, OnInit, AfterViewInit, OnDestroy, Inject, PLATFORM_ID, NgZone } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { ApiService } from '../../services/api.service';
import { I18nService } from '../../services/i18n.service';
import { RouteOption, RoutePlanResponse, TransportMode } from '../../models/api.models';
import { EcoIconComponent } from '../icon/eco-icon.component';
import { CountUpDirective } from '../../directives/count-up.directive';

export interface LimaPlaceSuggestion {
  name: string;
  district: string;
  tag: string;
  keys: string[];
  lat: number;
  lng: number;
}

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
    MatInputModule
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
          <h3>{{ i18n.t('routes.configureTrip') }}</h3>

          <div class="vertical-route-stops">
            <mat-form-field appearance="outline" class="full-width">
              <mat-label>{{ i18n.t('routes.origin') }}</mat-label>
              <app-icon matPrefix name="pin" [size]="16"></app-icon>
              <input
                matInput
                type="text"
                [(ngModel)]="originName"
                name="originName"
                required
                [attr.title]="originName"
                [placeholder]="i18n.t('routes.originPlaceholder')"
                [matAutocomplete]="originAuto"
              />
              <mat-autocomplete
                #originAuto="matAutocomplete"
                class="eco-place-autocomplete"
                (optionSelected)="selectOriginPlace($event.option.value)"
              >
                <mat-option *ngFor="let loc of getFilteredLocations(originName)" [value]="loc.name">
                  <div class="eco-place-option">
                    <span class="eco-place-pin"><app-icon name="pin" [size]="14"></app-icon></span>
                    <div class="eco-place-copy">
                      <strong>{{ loc.name }}</strong>
                      <small>{{ loc.district }} · {{ loc.tag }}</small>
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
                name="destName"
                required
                [attr.title]="destName"
                [placeholder]="i18n.t('routes.destinationPlaceholder')"
                [matAutocomplete]="destAuto"
              />
              <mat-autocomplete
                #destAuto="matAutocomplete"
                class="eco-place-autocomplete"
                (optionSelected)="selectDestPlace($event.option.value)"
              >
                <mat-option *ngFor="let loc of getFilteredLocations(destName)" [value]="loc.name">
                  <div class="eco-place-option">
                    <span class="eco-place-pin dest"><app-icon name="flag" [size]="14"></app-icon></span>
                    <div class="eco-place-copy">
                      <strong>{{ loc.name }}</strong>
                      <small>{{ loc.district }} · {{ loc.tag }}</small>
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
                  <input matInput type="number" step="0.0001" [(ngModel)]="originLat" name="originLat" required />
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>{{ i18n.t('routes.lngOrigin') }}</mat-label>
                  <input matInput type="number" step="0.0001" [(ngModel)]="originLng" name="originLng" required />
                </mat-form-field>
              </div>
              <div class="form-row-2">
                <mat-form-field appearance="outline">
                  <mat-label>{{ i18n.t('routes.latDest') }}</mat-label>
                  <input matInput type="number" step="0.0001" [(ngModel)]="destLat" name="destLat" required />
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>{{ i18n.t('routes.lngDest') }}</mat-label>
                  <input matInput type="number" step="0.0001" [(ngModel)]="destLng" name="destLng" required />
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

          <p class="route-card-summary">{{ translateRouteSummary(opt) }}</p>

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
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private riderMarker: any = null;
  private riderFrame = 0;
  private lastResolvedOrigin = 'San Isidro (Centro Financiero)';
  private lastResolvedDest = 'Miraflores (Parque Kennedy)';

  readonly limaLocations: LimaPlaceSuggestion[] = [
    { name: 'San Isidro (Centro Financiero)', district: 'San Isidro', tag: 'Zona Empresarial', keys: ['san isidro', 'centro financiero', 'canaval y moreyra', 'el golf'], lat: -12.0965, lng: -77.0285 },
    { name: 'San Isidro (Óvalo Gutiérrez)', district: 'San Isidro', tag: 'Ciclovía Santa Cruz', keys: ['ovalo gutierrez', 'óvalo gutiérrez', 'santa cruz', 'conquistadores'], lat: -12.1112, lng: -77.0365 },
    { name: 'Miraflores (Parque Kennedy)', district: 'Miraflores', tag: 'Corredor Arequipa', keys: ['miraflores', 'parque kennedy', 'kennedy', 'ovalo miraflores', 'diagonal'], lat: -12.1215, lng: -77.0298 },
    { name: 'Miraflores (Larcomar / Malecón)', district: 'Miraflores', tag: 'Ciclovía del Malecón', keys: ['larcomar', 'malecon', 'malecón de la reserva', 'armendariz'], lat: -12.1318, lng: -77.0305 },
    { name: 'Santiago de Surco (Óvalo Higuereta)', district: 'Santiago de Surco', tag: 'Estación Cabitos', keys: ['surco', 'santiago de surco', 'higuereta', 'ovalo higuereta', 'cabitos', 'benavides'], lat: -12.1288, lng: -77.0005 },
    { name: 'Santiago de Surco (Chacarilla)', district: 'Santiago de Surco', tag: 'Corredor Primavera', keys: ['chacarilla', 'primavera', 'caminos del inca', 'monte hermoso'], lat: -12.1125, lng: -76.9895 },
    { name: 'UPC Campus Monterrico (Surco)', district: 'Santiago de Surco', tag: 'Campus Universitario', keys: ['upc', 'upc monterrico', 'monterrico', 'prolongacion primavera', 'encalada'], lat: -12.1041, lng: -76.9631 },
    { name: 'Jockey Plaza (Javier Prado / Surco)', district: 'Santiago de Surco', tag: 'Intercambio Vial', keys: ['jockey plaza', 'javier prado', 'camacho', 'universidad de lima', 'ulima'], lat: -12.0858, lng: -76.9765 },
    { name: 'San Borja (La Rambla / Biblioteca Nacional)', district: 'San Borja', tag: 'Estación La Cultura', keys: ['san borja', 'la rambla', 'biblioteca nacional', 'la cultura', 'aviacion'], lat: -12.0885, lng: -77.0045 },
    { name: 'San Borja Norte (Pentagonito)', district: 'San Borja', tag: 'Circuito Ciclista', keys: ['san borja norte', 'pentagonito', 'san borja sur', 'angamos este'], lat: -12.0975, lng: -76.9955 },
    { name: 'Barranco (Plaza Municipal)', district: 'Barranco', tag: 'Ciclovía Grau', keys: ['barranco', 'plaza de barranco', 'puente de los suspiros', 'bajada de banos'], lat: -12.1492, lng: -77.0218 },
    { name: 'Jesús María (Av. Salaverry / Campo de Marte)', district: 'Jesús María', tag: 'Ciclovía Salaverry', keys: ['jesus maria', 'jesús maría', 'salaverry', 'campo de marte', 'real felipe'], lat: -12.085, lng: -77.045 },
    { name: 'UPC Campus San Isidro (Av. Salaverry)', district: 'San Isidro', tag: 'Campus Universitario', keys: ['upc san isidro', 'salaverry cuadra 22', 'cadiz'], lat: -12.0895, lng: -77.0512 },
    { name: 'Lince (Parque Mariscal Castilla / Risso)', district: 'Lince', tag: 'Eje Arequipa', keys: ['lince', 'risso', 'parque castilla', 'arequipa', 'petit thouars'], lat: -12.0845, lng: -77.0325 },
    { name: 'Surquillo (Estación Angamos)', district: 'Surquillo', tag: 'Metropolitano / Línea 1', keys: ['surquillo', 'angamos', 'open plaza angamos', 'marsano', 'villaran'], lat: -12.1128, lng: -77.0155 },
    { name: 'La Molina (UNALM / La Planicie)', district: 'La Molina', tag: 'Corredor Javier Prado', keys: ['la molina', 'molina', 'rinconada', 'la planicie', 'unalm', 'agraria', 'raez'], lat: -12.0785, lng: -76.938 },
    { name: 'Magdalena del Mar (Av. Brasil / Plaza Túpac Amaru)', district: 'Magdalena del Mar', tag: 'Ciclovía Costanera', keys: ['magdalena', 'magdalena del mar', 'brasil', 'costa verde', 'sucre'], lat: -12.0905, lng: -77.0685 },
    { name: 'San Miguel (Plaza San Miguel / PUCP)', district: 'San Miguel', tag: 'Ciclovía Universitaria', keys: ['san miguel', 'plaza san miguel', 'pucp', 'catolica', 'católica', 'la marina'], lat: -12.0768, lng: -77.0835 },
    { name: 'UPC Campus San Miguel (Av. La Marina)', district: 'San Miguel', tag: 'Campus Universitario', keys: ['upc san miguel', 'escardo', 'la marina'], lat: -12.0772, lng: -77.0928 },
    { name: 'Pueblo Libre (Museo Larco / Av. Bolívar)', district: 'Pueblo Libre', tag: 'Eje Bolívar', keys: ['pueblo libre', 'bolivar', 'bolívar', 'museo larco', 'sucre'], lat: -12.0748, lng: -77.0635 },
    { name: 'Ciudad Universitaria (UNMSM)', district: 'Lima Cercado', tag: 'Campus Universitario', keys: ['unmsm', 'san marcos', 'ciudad universitaria', 'venezuela'], lat: -12.056, lng: -77.0845 },
    { name: 'Centro Histórico (Plaza San Martín)', district: 'Lima Cercado', tag: 'Estación Central', keys: ['centro', 'cercado', 'plaza san martin', 'plaza san martín', 'plaza mayor', 'lima centro', 'estacion central', 'wilson'], lat: -12.0515, lng: -77.0346 },
    { name: 'Breña (Plaza Bolognesi / Av. Alfonso Ugarte)', district: 'Breña', tag: 'Corredor Metropolitano', keys: ['brena', 'breña', 'alfonso ugarte', 'plaza bolognesi', 'arikapay'], lat: -12.0598, lng: -77.0468 },
    { name: 'La Victoria (Estadio Nacional / Santa Catalina)', district: 'La Victoria', tag: 'Hub Metropolitano', keys: ['la victoria', 'gamarra', 'santa catalina', 'estadio nacional', 'arriola'], lat: -12.0708, lng: -77.0245 },
    { name: 'Chorrillos (Malecón Grau / Estación Matellini)', district: 'Chorrillos', tag: 'Terminal Sur', keys: ['chorrillos', 'matellini', 'agua dulce', 'pantanos de villa', 'huaylas'], lat: -12.1725, lng: -77.0185 },
    { name: 'UPC Campus Villa (Chorrillos)', district: 'Chorrillos', tag: 'Campus Universitario', keys: ['upc villa', 'alameda san marcos', 'los cedros'], lat: -12.1968, lng: -77.0092 },
    { name: 'Rímac (Alameda de los Descalzos)', district: 'Rímac', tag: 'Centro Patrimonial', keys: ['rimac', 'rímac', 'alameda de los descalzos', 'alcazar'], lat: -12.0355, lng: -77.0295 },
    { name: 'Los Olivos (MegaPlaza / Plaza Norte)', district: 'Los Olivos', tag: 'Lima Norte', keys: ['los olivos', 'megaplaza', 'plaza norte', 'independencia', 'izaguirre'], lat: -11.9915, lng: -77.0645 },
    { name: 'San Martín de Porres (Campus UNI)', district: 'San Martín de Porres', tag: 'Campus Universitario', keys: ['san martin de porres', 'san martín de porres', 'uni', 'habich', 'tupac amaru'], lat: -12.0185, lng: -77.0545 },
    { name: 'San Juan de Lurigancho (Estación Caja de Agua / Bayóvar)', district: 'San Juan de Lurigancho', tag: 'Línea 1 Metro', keys: ['san juan de lurigancho', 'sjl', 'caja de agua', 'bayovar', 'piramide del sol'], lat: -12.0015, lng: -77.0055 },
    { name: 'Ate Vitarte (Puruchuco / Santa Anita)', district: 'Ate', tag: 'Lima Este', keys: ['ate', 'vitarte', 'puruchuco', 'santa anita', 'mall aventura', 'ceres'], lat: -12.0545, lng: -76.9525 },
    { name: 'San Juan de Miraflores (Atocongo / Mall del Sur)', district: 'San Juan de Miraflores', tag: 'Lima Sur', keys: ['san juan de miraflores', 'sjm', 'atocongo', 'mall del sur'], lat: -12.1555, lng: -76.9725 },
    { name: 'Villa El Salvador (Parque Industrial)', district: 'Villa El Salvador', tag: 'Línea 1 Metro', keys: ['villa el salvador', 'ves', 'villa maria del triunfo', 'vmt'], lat: -12.2015, lng: -76.9385 },
    { name: 'Callao (Bellavista / Aeropuerto Jorge Chávez)', district: 'Callao', tag: 'Provincia Constitucional', keys: ['callao', 'bellavista', 'la punta', 'aeropuerto', 'jorge chavez', 'faucett'], lat: -12.0555, lng: -77.1185 }
  ];

  constructor(
    @Inject(PLATFORM_ID) platformId: object,
    private zone: NgZone,
    private api: ApiService,
    public i18n: I18nService,
    private router: Router,
    private route: ActivatedRoute
  ) {
    this.isBrowser = isPlatformBrowser(platformId);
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

  getFilteredLocations(query: string): LimaPlaceSuggestion[] {
    const clean = (query || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
    if (!clean) {
      return this.limaLocations.slice(0, 10);
    }
    const matches = this.limaLocations.filter(loc => {
      const hay = `${loc.name} ${loc.district} ${loc.tag} ${loc.keys.join(' ')}`
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      return hay.includes(clean);
    });
    return (matches.length ? matches : this.limaLocations).slice(0, 10);
  }

  selectOriginPlace(selectedName: string): void {
    const found = this.limaLocations.find(l => l.name === selectedName);
    if (found) {
      this.originName = found.name;
      this.originLat = found.lat;
      this.originLng = found.lng;
      this.lastResolvedOrigin = found.name;
      this.activePresetIndex = -1;
      this.calculateRoutes(true);
    }
  }

  selectDestPlace(selectedName: string): void {
    const found = this.limaLocations.find(l => l.name === selectedName);
    if (found) {
      this.destName = found.name;
      this.destLat = found.lat;
      this.destLng = found.lng;
      this.lastResolvedDest = found.name;
      this.activePresetIndex = -1;
      this.calculateRoutes(true);
    }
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

  private resolveCoordFromText(text: string, fallbackLat: number, fallbackLng: number): { lat: number; lng: number } {
    const clean = (text || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
    if (!clean) return { lat: fallbackLat, lng: fallbackLng };

    for (const loc of this.limaLocations) {
      for (const k of loc.keys) {
        const nk = k.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        if (clean.includes(nk) || nk.includes(clean)) {
          return { lat: loc.lat, lng: loc.lng };
        }
      }
    }

    // Fallback determinista dentro del área urbana de Lima si escriben una dirección libre
    let hash = 0;
    for (let i = 0; i < clean.length; i++) {
      hash = (hash * 31 + clean.charCodeAt(i)) | 0;
    }
    const latOffset = ((Math.abs(hash) % 900) - 450) / 10000;
    const lngOffset = ((Math.abs(hash >> 4) % 900) - 450) / 10000;
    return {
      lat: Number((-12.095 + latOffset).toFixed(4)),
      lng: Number((-77.032 + lngOffset).toFixed(4))
    };
  }

  calculateRoutes(fromPreset = false): void {
    if (!fromPreset) {
      if (this.originName !== this.lastResolvedOrigin) {
        const o = this.resolveCoordFromText(this.originName, this.originLat, this.originLng);
        this.originLat = o.lat;
        this.originLng = o.lng;
        this.lastResolvedOrigin = this.originName;
      }
      if (this.destName !== this.lastResolvedDest) {
        const d = this.resolveCoordFromText(this.destName, this.destLat, this.destLng);
        this.destLat = d.lat;
        this.destLng = d.lng;
        this.lastResolvedDest = this.destName;
      }
      // Si las coordenadas actuales coinciden con algún preset, activarlo; si no, desactivar
      const matchIdx = this.presets.findIndex(
        p =>
          Math.abs(p.originLat - this.originLat) < 0.001 &&
          Math.abs(p.originLng - this.originLng) < 0.001 &&
          Math.abs(p.destLat - this.destLat) < 0.001 &&
          Math.abs(p.destLng - this.destLng) < 0.001
      );
      this.activePresetIndex = matchIdx;
    }

    this.loading = true;
    this.api
      .planRoutes({
        origin: { latitude: this.originLat, longitude: this.originLng },
        destination: { latitude: this.destLat, longitude: this.destLng },
        selectedProfile: this.selectedProfile,
        enableAiOptimization: this.enableAiOptimization
      })
      .subscribe(res => {
        this.planResult = res;
        this.loading = false;
        this.drawRoutesOnMap(res);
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
    if (opt.id === 'route-ai-green-corridor') return this.i18n.t('routes.result.greenSummary');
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
      .subscribe(saved => {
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
      });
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

  private drawRoutesOnMap(res: RoutePlanResponse): void {
    if (!this.L || !this.map) return;
    this.map.invalidateSize();
    for (const layer of this.polylines) {
      this.map.removeLayer(layer);
    }
    this.polylines = [];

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

    const pts = res.aiGreenCorridorRoute?.pathCoordinates;
    if (pts?.length >= 2) {
      const startPt = pts[0];
      const endPt = pts[pts.length - 1];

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

    if (res.aiGreenCorridorRoute?.pathCoordinates?.length) {
      const bounds = this.L.latLngBounds(res.aiGreenCorridorRoute.pathCoordinates);
      this.map.fitBounds(bounds, { padding: [36, 36] });
    }
  }
}

