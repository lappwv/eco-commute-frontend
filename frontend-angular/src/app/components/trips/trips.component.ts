import { Component, ElementRef, OnInit, Optional, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { I18nService } from '../../services/i18n.service';
import { TransportMode, TripRequest, TripResponse } from '../../models/api.models';
import { EcoIconComponent } from '../icon/eco-icon.component';
import { ConfirmDialogComponent } from '../confirm-dialog/confirm-dialog.component';
import { LimaPlaceSuggestion } from '../routes-planner/routes-planner.component';

type PeriodFilter = 'ALL' | 'LAST_7' | 'LAST_30';
type ModeFilter = TransportMode | 'ALL';

@Component({
  selector: 'app-trips',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    EcoIconComponent,
    MatAutocompleteModule,
    MatButtonModule,
    MatCardModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule
  ],
  template: `
    <section class="page-section trips-page">
      <div class="section-header-row">
        <div>
          <span class="eyebrow-tag">
            <app-icon name="bike" [size]="14"></app-icon>
            {{ i18n.t('trips.eyebrow') }}
          </span>
          <h1 class="page-title">{{ i18n.t('trips.title') }}</h1>
          <p class="page-subtitle">{{ i18n.t('trips.subtitle') }}</p>
        </div>
      </div>

      <!-- Dos paneles simetricos: formulario a la izquierda, historial a la derecha -->
      <div class="trips-split-layout">
        <!-- Panel izquierdo: anotar o editar un viaje -->
        <mat-card class="eco-card trips-panel trips-form-panel" [ngClass]="'mode-' + form.transportMode">
          <div class="trips-panel-head">
            <span class="trips-head-badge" aria-hidden="true">
              <app-icon [name]="form.transportMode" [size]="20"></app-icon>
            </span>
            <div class="trips-head-text">
              <h2>{{ editingTripId ? i18n.t('trips.editTitle') : i18n.t('trips.newTitle') }}</h2>
              <p class="card-sub">{{ i18n.t('trips.formSub') }}</p>
            </div>
            <span class="trips-editing-pill" *ngIf="editingTripId">
              <app-icon name="edit" [size]="12"></app-icon>
              {{ i18n.t('trips.editing') }}
            </span>
          </div>

          <form (ngSubmit)="saveTrip()" class="trips-form">
            <div class="trips-form-fields">
              <mat-form-field appearance="outline" class="full-width">
                <mat-label>{{ i18n.t('trips.transportMode') }}</mat-label>
                <mat-select [(ngModel)]="form.transportMode" name="transportMode" required>
                  <mat-option *ngFor="let m of transportModes" [value]="m">{{ i18n.t('mode.form.' + m) }}</mat-option>
                </mat-select>
              </mat-form-field>

              <mat-form-field appearance="outline" class="full-width">
                <mat-label>{{ i18n.t('trips.origin') }}</mat-label>
                <input
                  matInput
                  type="text"
                  [(ngModel)]="form.originName"
                  name="originName"
                  required
                  [placeholder]="i18n.t('trips.originPlaceholder')"
                  [matAutocomplete]="tripOriginAuto"
                />
                <mat-autocomplete
                  #tripOriginAuto="matAutocomplete"
                  class="eco-place-autocomplete"
                  (optionSelected)="selectTripOrigin($event.option.value)"
                >
                  <mat-option *ngFor="let loc of getFilteredPlaces(form.originName)" [value]="loc.name">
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
                <mat-label>{{ i18n.t('trips.destination') }}</mat-label>
                <input
                  matInput
                  type="text"
                  [(ngModel)]="form.destinationName"
                  name="destinationName"
                  required
                  [placeholder]="i18n.t('trips.destinationPlaceholder')"
                  [matAutocomplete]="tripDestAuto"
                />
                <mat-autocomplete
                  #tripDestAuto="matAutocomplete"
                  class="eco-place-autocomplete"
                  (optionSelected)="selectTripDest($event.option.value)"
                >
                  <mat-option *ngFor="let loc of getFilteredPlaces(form.destinationName)" [value]="loc.name">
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

              <div class="form-row-2">
                <mat-form-field appearance="outline">
                  <mat-label>{{ i18n.t('trips.distanceKm') }}</mat-label>
                  <input matInput type="number" step="0.1" min="0.1" [(ngModel)]="form.distanceKm" name="distanceKm" required />
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>{{ i18n.t('trips.durationMin') }}</mat-label>
                  <input matInput type="number" min="1" [(ngModel)]="form.durationMinutes" name="durationMinutes" required />
                </mat-form-field>
              </div>
            </div>

            <!-- Resumen vivo: cada cifra hace un pequeno rebote cuando cambia -->
            <div class="trips-live-summary">
              <span class="trips-live-label">{{ i18n.t('trips.liveSummary') }}</span>
              <div class="trips-live-grid">
                <div class="trips-live-tile tone-leaf">
                  <span class="trips-live-icon"><app-icon name="leaf" [size]="15"></app-icon></span>
                  <span class="trips-live-caption">{{ i18n.t('trips.avoidsEmitting') }}</span>
                  <strong *ngFor="let v of [getPreviewSaved()]" class="trips-live-value">-{{ v | number: '1.0-0' }} <small>g CO₂</small></strong>
                </div>
                <div class="trips-live-tile tone-energy">
                  <span class="trips-live-icon"><app-icon name="flame" [size]="15"></app-icon></span>
                  <span class="trips-live-caption">{{ i18n.t('trips.energy') }}</span>
                  <strong *ngFor="let v of [getPreviewCalories()]" class="trips-live-value">{{ v | number: '1.0-0' }} <small>kcal</small></strong>
                </div>
                <div class="trips-live-tile tone-points">
                  <span class="trips-live-icon"><app-icon name="spark" [size]="15"></app-icon></span>
                  <span class="trips-live-caption">{{ i18n.t('trips.earns') }}</span>
                  <strong *ngFor="let v of [getPreviewPoints()]" class="trips-live-value">+{{ v }} <small>pts</small></strong>
                </div>
              </div>
            </div>

            <div class="form-actions-stack">
              <button mat-flat-button color="primary" type="submit" class="btn-emerald full-width" #saveBtn>
                <app-icon [name]="editingTripId ? 'check' : 'plus'" [size]="16"></app-icon>
                <span>{{ editingTripId ? i18n.t('trips.saveChanges') : i18n.t('trips.addToLog') }}</span>
              </button>
              <button mat-stroked-button type="button" class="full-width" *ngIf="editingTripId" (click)="cancelEdit()">
                <span>{{ i18n.t('trips.cancelEdit') }}</span>
              </button>
            </div>
          </form>

          <div class="toast-success trips-toast" *ngIf="feedbackMsg" role="status">
            <app-icon name="check" [size]="17"></app-icon>
            <span>{{ feedbackMsg }}</span>
          </div>
        </mat-card>

        <!-- Panel derecho: historial con filtros -->
        <mat-card class="eco-card trips-panel trips-history-panel">
          <div class="trips-panel-head">
            <span class="trips-head-badge tone-neutral" aria-hidden="true">
              <app-icon name="route" [size]="20"></app-icon>
            </span>
            <div class="trips-head-text">
              <h2>{{ i18n.t('trips.historyTitle') }}</h2>
              <p class="card-sub">{{ i18n.t('trips.historySub') }}</p>
            </div>
            <span class="trips-filter-counter">{{ i18n.tn('trips.counterOf', { count: filteredTrips.length, total: trips.length }) }}</span>
          </div>

          <div class="trips-filters">
            <div class="trips-chip-row trips-mode-filters" role="group" [attr.aria-label]="i18n.t('trips.filterModeAria')">
              <button type="button" class="trips-chip" [attr.aria-pressed]="selectedMode === 'ALL'" [class.active]="selectedMode === 'ALL'" (click)="setModeFilter('ALL')">
                <span>{{ i18n.t('trips.filterAll') }}</span>
              </button>
              <button
                type="button"
                class="trips-chip"
                *ngFor="let m of transportModes"
                [ngClass]="'mode-' + m"
                [attr.aria-pressed]="selectedMode === m"
                [class.active]="selectedMode === m"
                (click)="setModeFilter(m)"
              >
                <app-icon [name]="m" [size]="14"></app-icon>
                <span>{{ formatShortMode(m) }}</span>
              </button>
            </div>

            <div class="trips-chip-row trips-period-filters" role="group" [attr.aria-label]="i18n.t('trips.filterPeriodAria')">
              <span class="trips-filter-lead" aria-hidden="true"><app-icon name="clock" [size]="14"></app-icon></span>
              <button type="button" class="trips-chip" [attr.aria-pressed]="selectedPeriod === 'ALL'" [class.active]="selectedPeriod === 'ALL'" (click)="setPeriodFilter('ALL')">
                <span>{{ i18n.t('trips.filterAnytime') }}</span>
              </button>
              <button type="button" class="trips-chip" [attr.aria-pressed]="selectedPeriod === 'LAST_7'" [class.active]="selectedPeriod === 'LAST_7'" (click)="setPeriodFilter('LAST_7')">
                <span>{{ i18n.t('trips.last7days') }}</span>
              </button>
              <button type="button" class="trips-chip" [attr.aria-pressed]="selectedPeriod === 'LAST_30'" [class.active]="selectedPeriod === 'LAST_30'" (click)="setPeriodFilter('LAST_30')">
                <span>{{ i18n.t('trips.last30days') }}</span>
              </button>
            </div>
          </div>

          <div class="trips-list-scroll">
            <div class="trips-empty-state" *ngIf="filteredTrips.length === 0">
              <span class="trips-empty-icon"><app-icon [name]="trips.length === 0 ? 'leaf' : 'route'" [size]="26"></app-icon></span>
              <strong>{{ trips.length === 0 ? i18n.t('trips.emptyNoTripsTitle') : i18n.t('trips.emptyTitle') }}</strong>
              <span>{{ trips.length === 0 ? i18n.t('trips.emptyNoTripsSub') : i18n.t('trips.emptySub') }}</span>
              <button mat-stroked-button type="button" class="trips-empty-action" *ngIf="hasActiveFilters" (click)="clearFilters()">
                {{ i18n.t('trips.clearFilters') }}
              </button>
            </div>

            <ul class="trips-timeline-list" *ngIf="filteredTrips.length > 0">
              <li
                class="trip-entry"
                *ngFor="let t of filteredTrips; let i = index; trackBy: trackTrip"
                [ngClass]="'mode-' + t.transportMode"
                [class.editing-row]="t.id === editingTripId"
                [class.just-added]="t.id === justAddedId"
                [style.--i]="i"
              >
                <span class="trip-mode-badge" aria-hidden="true">
                  <app-icon [name]="t.transportMode" [size]="20"></app-icon>
                </span>

                <div class="trip-feed-main">
                  <div class="trip-feed-route">
                    <strong>{{ t.originName }}</strong>
                    <span class="arrow-sep" aria-hidden="true">→</span>
                    <strong>{{ t.destinationName }}</strong>
                  </div>
                  <div class="trip-feed-meta">
                    <span class="trip-mode-label">{{ formatShortMode(t.transportMode) }}</span>
                    <span>{{ i18n.tn('trips.tripMeta', { distance: (t.distanceKm | number: '1.1-2'), duration: t.durationMinutes }) }}</span>
                    <span>{{ t.caloriesBurned }} kcal</span>
                    <span>{{ i18n.formatDate(t.completedAt) }}</span>
                    <span class="trip-suspicious-pill" *ngIf="t.suspicious" [title]="t.suspiciousReason || ''">
                      {{ i18n.t('trips.suspiciousBadge') }}
                    </span>
                  </div>
                  <div class="trip-dist-bar" aria-hidden="true">
                    <span [style.--w]="distanceRatio(t)"></span>
                  </div>
                </div>

                <div class="trip-feed-impact">
                  <strong class="trip-co2">-{{ (t.co2SavedGrams | number: '1.0-0') }} g CO₂</strong>
                  <span class="trip-pts">+{{ t.pointsEarned }} pts</span>
                </div>

                <div class="trip-feed-actions">
                  <button mat-icon-button type="button" class="btn-table-action" (click)="startEdit(t)" [title]="i18n.t('trips.editTooltip')" [attr.aria-label]="i18n.t('trips.editTooltip')">
                    <app-icon name="edit" [size]="14"></app-icon>
                  </button>
                  <button mat-icon-button type="button" class="btn-table-action danger" (click)="removeTrip(t)" [title]="i18n.t('trips.deleteTooltip')" [attr.aria-label]="i18n.t('trips.deleteTooltip')">
                    <app-icon name="trash" [size]="14"></app-icon>
                  </button>
                </div>
              </li>
            </ul>
          </div>
        </mat-card>
      </div>
    </section>
  `
})
export class TripsComponent implements OnInit {
  trips: TripResponse[] = [];
  editingTripId: string | null = null;
  feedbackMsg = '';
  /** Id del viaje recién registrado: activa su animación de entrada unos segundos. */
  justAddedId: string | null = null;
  @ViewChild('saveBtn', { read: ElementRef }) private saveBtn?: ElementRef<HTMLElement>;

  readonly transportModes: TransportMode[] = [
    'BICYCLE',
    'WALKING',
    'ELECTRIC_SCOOTER',
    'PUBLIC_TRANSIT',
    'CARPOOL',
    'CAR_SOLO'
  ];

  selectedMode: ModeFilter = 'ALL';
  selectedPeriod: PeriodFilter = 'ALL';

  form: TripRequest = {
    transportMode: 'BICYCLE',
    originName: 'San Isidro (Centro Financiero)',
    originLat: -12.0965,
    originLng: -77.0285,
    destinationName: 'Miraflores (Parque Kennedy)',
    destinationLat: -12.1215,
    destinationLng: -77.0298,
    distanceKm: 5.4,
    durationMinutes: 20
  };

  private co2Rates: Record<TransportMode, number> = {
    BICYCLE: 0,
    WALKING: 0,
    ELECTRIC_SCOOTER: 15,
    PUBLIC_TRANSIT: 45,
    CARPOOL: 85,
    CAR_SOLO: 170
  };

  private kcalRates: Record<TransportMode, number> = {
    BICYCLE: 35,
    WALKING: 40,
    ELECTRIC_SCOOTER: 8,
    PUBLIC_TRANSIT: 10,
    CARPOOL: 3,
    CAR_SOLO: 0
  };

  readonly limaPlaces: LimaPlaceSuggestion[] = [
    { name: 'San Isidro (Centro Financiero)', district: 'San Isidro', tag: 'Zona Empresarial', keys: ['san isidro', 'centro financiero', 'canaval y moreyra'], lat: -12.0965, lng: -77.0285 },
    { name: 'San Isidro (Óvalo Gutiérrez)', district: 'San Isidro', tag: 'Ciclovía Santa Cruz', keys: ['ovalo gutierrez', 'óvalo gutiérrez', 'santa cruz'], lat: -12.1112, lng: -77.0365 },
    { name: 'Miraflores (Parque Kennedy)', district: 'Miraflores', tag: 'Corredor Arequipa', keys: ['miraflores', 'parque kennedy', 'kennedy'], lat: -12.1215, lng: -77.0298 },
    { name: 'Miraflores (Larcomar / Malecón)', district: 'Miraflores', tag: 'Ciclovía del Malecón', keys: ['larcomar', 'malecon', 'malecón de la reserva'], lat: -12.1318, lng: -77.0305 },
    { name: 'Santiago de Surco (Óvalo Higuereta)', district: 'Santiago de Surco', tag: 'Estación Cabitos', keys: ['surco', 'santiago de surco', 'higuereta', 'cabitos'], lat: -12.1288, lng: -77.0005 },
    { name: 'Santiago de Surco (Chacarilla)', district: 'Santiago de Surco', tag: 'Corredor Primavera', keys: ['chacarilla', 'primavera', 'caminos del inca'], lat: -12.1125, lng: -76.9895 },
    { name: 'UPC Campus Monterrico (Surco)', district: 'Santiago de Surco', tag: 'Campus Universitario', keys: ['upc', 'upc monterrico', 'monterrico'], lat: -12.1041, lng: -76.9631 },
    { name: 'Jockey Plaza (Javier Prado / Surco)', district: 'Santiago de Surco', tag: 'Intercambio Vial', keys: ['jockey plaza', 'javier prado', 'camacho', 'ulima'], lat: -12.0858, lng: -76.9765 },
    { name: 'San Borja (La Rambla / Biblioteca Nacional)', district: 'San Borja', tag: 'Estación La Cultura', keys: ['san borja', 'la rambla', 'biblioteca nacional', 'la cultura'], lat: -12.0885, lng: -77.0045 },
    { name: 'San Borja Norte (Pentagonito)', district: 'San Borja', tag: 'Circuito Ciclista', keys: ['san borja norte', 'pentagonito'], lat: -12.0975, lng: -76.9955 },
    { name: 'Barranco (Plaza Municipal)', district: 'Barranco', tag: 'Ciclovía Grau', keys: ['barranco', 'plaza de barranco', 'puente de los suspiros'], lat: -12.1492, lng: -77.0218 },
    { name: 'Jesús María (Av. Salaverry / Campo de Marte)', district: 'Jesús María', tag: 'Ciclovía Salaverry', keys: ['jesus maria', 'jesús maría', 'salaverry', 'campo de marte'], lat: -12.085, lng: -77.045 },
    { name: 'UPC Campus San Isidro (Av. Salaverry)', district: 'San Isidro', tag: 'Campus Universitario', keys: ['upc san isidro', 'salaverry cuadra 22'], lat: -12.0895, lng: -77.0512 },
    { name: 'Lince (Parque Mariscal Castilla / Risso)', district: 'Lince', tag: 'Eje Arequipa', keys: ['lince', 'risso', 'parque castilla', 'arequipa'], lat: -12.0845, lng: -77.0325 },
    { name: 'Surquillo (Estación Angamos)', district: 'Surquillo', tag: 'Metropolitano / Línea 1', keys: ['surquillo', 'angamos', 'open plaza angamos'], lat: -12.1128, lng: -77.0155 },
    { name: 'La Molina (UNALM / La Planicie)', district: 'La Molina', tag: 'Corredor Javier Prado', keys: ['la molina', 'molina', 'unalm', 'agraria'], lat: -12.0785, lng: -76.938 },
    { name: 'Magdalena del Mar (Av. Brasil)', district: 'Magdalena del Mar', tag: 'Ciclovía Costanera', keys: ['magdalena', 'magdalena del mar', 'brasil'], lat: -12.0905, lng: -77.0685 },
    { name: 'San Miguel (Plaza San Miguel / PUCP)', district: 'San Miguel', tag: 'Ciclovía Universitaria', keys: ['san miguel', 'plaza san miguel', 'pucp', 'catolica'], lat: -12.0768, lng: -77.0835 },
    { name: 'UPC Campus San Miguel (Av. La Marina)', district: 'San Miguel', tag: 'Campus Universitario', keys: ['upc san miguel', 'la marina'], lat: -12.0772, lng: -77.0928 },
    { name: 'Pueblo Libre (Museo Larco / Av. Bolívar)', district: 'Pueblo Libre', tag: 'Eje Bolívar', keys: ['pueblo libre', 'bolivar', 'museo larco'], lat: -12.0748, lng: -77.0635 },
    { name: 'Ciudad Universitaria (UNMSM)', district: 'Lima Cercado', tag: 'Campus Universitario', keys: ['unmsm', 'san marcos', 'ciudad universitaria'], lat: -12.056, lng: -77.0845 },
    { name: 'Centro Histórico (Plaza San Martín)', district: 'Lima Cercado', tag: 'Estación Central', keys: ['centro', 'cercado', 'plaza san martin', 'plaza mayor'], lat: -12.0515, lng: -77.0346 },
    { name: 'Breña (Plaza Bolognesi)', district: 'Breña', tag: 'Corredor Metropolitano', keys: ['brena', 'breña', 'plaza bolognesi'], lat: -12.0598, lng: -77.0468 },
    { name: 'La Victoria (Estadio Nacional / Santa Catalina)', district: 'La Victoria', tag: 'Hub Metropolitano', keys: ['la victoria', 'santa catalina', 'estadio nacional'], lat: -12.0708, lng: -77.0245 },
    { name: 'Chorrillos (Malecón Grau / Matellini)', district: 'Chorrillos', tag: 'Terminal Sur', keys: ['chorrillos', 'matellini', 'agua dulce'], lat: -12.1725, lng: -77.0185 },
    { name: 'UPC Campus Villa (Chorrillos)', district: 'Chorrillos', tag: 'Campus Universitario', keys: ['upc villa', 'los cedros'], lat: -12.1968, lng: -77.0092 },
    { name: 'Los Olivos (MegaPlaza / Plaza Norte)', district: 'Los Olivos', tag: 'Lima Norte', keys: ['los olivos', 'megaplaza', 'plaza norte'], lat: -11.9915, lng: -77.0645 },
    { name: 'San Martín de Porres (Campus UNI)', district: 'San Martín de Porres', tag: 'Campus Universitario', keys: ['san martin de porres', 'uni', 'habich'], lat: -12.0185, lng: -77.0545 },
    { name: 'San Juan de Lurigancho (Estación Bayóvar)', district: 'San Juan de Lurigancho', tag: 'Línea 1 Metro', keys: ['san juan de lurigancho', 'sjl', 'bayovar'], lat: -12.0015, lng: -77.0055 },
    { name: 'Callao (Bellavista / Aeropuerto)', district: 'Callao', tag: 'Provincia Constitucional', keys: ['callao', 'bellavista', 'aeropuerto'], lat: -12.0555, lng: -77.1185 }
  ];

  getFilteredPlaces(query: string): LimaPlaceSuggestion[] {
    const clean = (query || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
    if (!clean) {
      return this.limaPlaces.slice(0, 8);
    }
    const matches = this.limaPlaces.filter(loc => {
      const hay = `${loc.name} ${loc.district} ${loc.tag} ${loc.keys.join(' ')}`
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      return hay.includes(clean);
    });
    return (matches.length ? matches : this.limaPlaces).slice(0, 8);
  }

  selectTripOrigin(selectedName: string): void {
    const found = this.limaPlaces.find(l => l.name === selectedName);
    if (found) {
      this.form.originName = found.name;
      this.form.originLat = found.lat;
      this.form.originLng = found.lng;
      this.recomputeTripDistanceAndDuration();
    }
  }

  selectTripDest(selectedName: string): void {
    const found = this.limaPlaces.find(l => l.name === selectedName);
    if (found) {
      this.form.destinationName = found.name;
      this.form.destinationLat = found.lat;
      this.form.destinationLng = found.lng;
      this.recomputeTripDistanceAndDuration();
    }
  }

  private recomputeTripDistanceAndDuration(): void {
    const oLat = this.form.originLat;
    const oLng = this.form.originLng;
    const dLat = this.form.destinationLat;
    const dLng = this.form.destinationLng;
    if (!oLat || !oLng || !dLat || !dLng) return;
    const dLatRad = ((dLat - oLat) * Math.PI) / 180;
    const dLngRad = ((dLng - oLng) * Math.PI) / 180;
    const a =
      Math.sin(dLatRad / 2) ** 2 +
      Math.cos((oLat * Math.PI) / 180) * Math.cos((dLat * Math.PI) / 180) * Math.sin(dLngRad / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distKm = Math.max(0.8, Math.round(6371 * c * 1.32 * 10) / 10);
    const speedKmh = this.form.transportMode === 'WALKING' ? 4.8 : this.form.transportMode === 'BICYCLE' ? 16 : 22;
    this.form.distanceKm = distKm;
    this.form.durationMinutes = Math.max(4, Math.round((distKm / speedKmh) * 60));
  }

  constructor(
    private api: ApiService,
    private auth: AuthService,
    public i18n: I18nService,
    private dialog: MatDialog,
    @Optional() private route?: ActivatedRoute
  ) {}

  ngOnInit(): void {
    const qp = this.route?.snapshot?.queryParamMap;
    if (qp) {
      const origin = qp.get('origin');
      const destination = qp.get('destination');
      const distance = Number(qp.get('distance'));
      const duration = Number(qp.get('duration'));
      const mode = qp.get('mode') as TransportMode | null;
      if (origin) this.form.originName = origin;
      if (destination) this.form.destinationName = destination;
      if (!Number.isNaN(distance) && distance > 0) this.form.distanceKm = distance;
      if (!Number.isNaN(duration) && duration > 0) this.form.durationMinutes = duration;
      if (mode && this.transportModes.includes(mode)) this.form.transportMode = mode;
    }
    this.loadTrips();
  }

  loadTrips(): void {
    this.api.getTripsHistory(0, 25).subscribe(page => {
      this.trips = page.content || [];
    });
  }

  get filteredTrips(): TripResponse[] {
    const periodLimitMs = this.selectedPeriod === 'LAST_7'
      ? 7 * 24 * 60 * 60 * 1000
      : this.selectedPeriod === 'LAST_30'
        ? 30 * 24 * 60 * 60 * 1000
        : null;
    const now = Date.now();

    return this.trips.filter(t => {
      if (this.selectedMode !== 'ALL' && t.transportMode !== this.selectedMode) {
        return false;
      }
      if (periodLimitMs !== null) {
        const completedMs = new Date(t.completedAt).getTime();
        if (now - completedMs > periodLimitMs) {
          return false;
        }
      }
      return true;
    });
  }

  setModeFilter(mode: ModeFilter): void {
    this.selectedMode = mode;
  }

  setPeriodFilter(period: PeriodFilter): void {
    this.selectedPeriod = period;
  }

  get hasActiveFilters(): boolean {
    return this.selectedMode !== 'ALL' || this.selectedPeriod !== 'ALL';
  }

  clearFilters(): void {
    this.selectedMode = 'ALL';
    this.selectedPeriod = 'ALL';
  }

  trackTrip(_index: number, t: TripResponse): string {
    return t.id;
  }

  getPreviewBaseline(): number {
    return Math.round((this.form.distanceKm || 0) * 170);
  }

  getPreviewSaved(): number {
    const base = this.getPreviewBaseline();
    const emit = Math.round((this.form.distanceKm || 0) * (this.co2Rates[this.form.transportMode] ?? 0));
    return Math.round(Math.max(0, base - emit));
  }

  getPreviewCalories(): number {
    return Math.round((this.form.distanceKm || 0) * (this.kcalRates[this.form.transportMode] ?? 10));
  }

  getPreviewPoints(): number {
    const saved = this.getPreviewSaved();
    if (this.form.transportMode === 'CAR_SOLO' || saved <= 0) return 0;
    const basePoints = (saved / 1000) * 10;
    const pointsWithMode = basePoints * 3.0;
    const streakDays = this.auth.currentUser?.streakDays ?? 1;
    const streakMultiplier = 1.0 + Math.min(0.5, streakDays * 0.05);
    return Math.max(1, Math.round(pointsWithMode * streakMultiplier));
  }

  saveTrip(): void {
    if (this.editingTripId) {
      const id = this.editingTripId;
      this.api.updateTrip(id, this.form).subscribe(updated => {
        this.feedbackMsg = this.i18n.tn('trips.updatedMsg', {
          origin: updated.originName,
          destination: updated.destinationName,
          co2: Math.round(updated.co2SavedGrams)
        });
        this.editingTripId = null;
        this.loadTrips();
      });
    } else {
      this.api.recordTrip(this.form).subscribe(created => {
        this.feedbackMsg = this.i18n.tn('trips.createdMsg', {
          co2: Math.round(created.co2SavedGrams),
          points: created.pointsEarned
        });
        this.justAddedId = created.id;
        setTimeout(() => (this.justAddedId = null), 2400);
        this.flyPoints(created.pointsEarned);
        this.loadTrips();
      });
    }
  }

  /** Largo de la barra de un viaje (0 a 1) respecto al más largo de la lista visible. */
  distanceRatio(t: TripResponse): number {
    const max = Math.max(...this.filteredTrips.map(x => x.distanceKm), 0.1);
    return Math.round(Math.max(0.06, t.distanceKm / max) * 100) / 100;
  }

  /**
   * Un "+N pts" sale del botón y vuela hasta el contador del menú. Usa la API de
   * animaciones web (solo transform y opacity) y se omite con prefers-reduced-motion.
   */
  private flyPoints(points: number): void {
    if (points <= 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const from = this.saveBtn?.nativeElement.getBoundingClientRect();
    const target = document.querySelector<HTMLElement>('.user-pill-pts');
    const to = target?.getBoundingClientRect();
    if (!from || !target || !to || to.width === 0) return;

    const startX = from.left + from.width / 2;
    const startY = from.top + from.height / 2;
    const dx = to.left + to.width / 2 - startX;
    const dy = to.top + to.height / 2 - startY;

    const chip = document.createElement('span');
    chip.className = 'points-fly';
    chip.textContent = `+${points} pts`;
    chip.setAttribute('aria-hidden', 'true');
    chip.style.left = `${startX}px`;
    chip.style.top = `${startY}px`;
    document.body.appendChild(chip);

    const flight = chip.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.8)', opacity: 0 },
        { offset: 0.18, transform: 'translate(-50%, calc(-50% - 26px)) scale(1.1)', opacity: 1 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.55)`, opacity: 0.25 }
      ],
      { duration: 800, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' }
    );
    setTimeout(() => chip.remove(), 2000); // respaldo si la pestaña estaba en segundo plano
    flight.onfinish = () => {
      chip.remove();
      target.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.14)' }, { transform: 'scale(1)' }],
        { duration: 320, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
      );
    };
  }

  startEdit(t: TripResponse): void {
    this.editingTripId = t.id;
    this.form = {
      transportMode: t.transportMode,
      originName: t.originName,
      originLat: t.originLat || -12.0965,
      originLng: t.originLng || -77.0285,
      destinationName: t.destinationName,
      destinationLat: t.destinationLat || -12.1215,
      destinationLng: t.destinationLng || -77.0298,
      distanceKm: t.distanceKm,
      durationMinutes: t.durationMinutes
    };
    this.feedbackMsg = '';
  }

  cancelEdit(): void {
    this.editingTripId = null;
    this.feedbackMsg = '';
  }

  removeTrip(t: TripResponse): void {
    this.dialog
      .open(ConfirmDialogComponent, {
        width: '400px',
        data: {
          title: this.i18n.t('trips.deleteConfirmTitle'),
          message: this.i18n.tn('trips.deleteConfirmMsg', { origin: t.originName, destination: t.destinationName })
        }
      })
      .afterClosed()
      .subscribe(confirmed => {
        if (!confirmed) return;
        this.performDeleteTrip(t);
      });
  }

  performDeleteTrip(t: TripResponse): void {
    this.api.deleteTrip(t.id).subscribe(() => {
      this.feedbackMsg = this.i18n.tn('trips.deletedMsg', { origin: t.originName, destination: t.destinationName });
      if (this.editingTripId === t.id) {
        this.editingTripId = null;
      }
      this.loadTrips();
    });
  }

  formatShortMode(mode: TransportMode): string {
    return this.i18n.t(`mode.short.${mode}`);
  }
}
