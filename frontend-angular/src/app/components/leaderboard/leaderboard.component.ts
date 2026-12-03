import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { ApiService } from '../../services/api.service';
import { I18nService } from '../../services/i18n.service';
import { DistrictsSummary, LeaderboardEntry } from '../../models/api.models';
import { EcoIconComponent } from '../icon/eco-icon.component';

@Component({
  selector: 'app-leaderboard',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    EcoIconComponent,
    MatCardModule,
    MatFormFieldModule,
    MatSelectModule,
    MatTableModule
  ],
  template: `
    <section class="page-section">
      <div class="section-header-row">
        <div>
          <span class="eyebrow-tag">
            <app-icon name="trophy" [size]="14"></app-icon>
            {{ i18n.t('leaderboard.eyebrow') }}
          </span>
          <h1 class="page-title">{{ i18n.t('leaderboard.title') }}</h1>
          <p class="page-subtitle">{{ i18n.t('leaderboard.subtitle') }}</p>
        </div>
        <div class="district-summary-pill" *ngIf="districtsSummary as ds">
          <app-icon name="pin" [size]="16"></app-icon>
          <span>{{ i18n.tn('leaderboard.summary', { districts: ds.activeDistrictsCount, neighbors: totalCitizenCount }) }}</span>
        </div>
      </div>

      <!-- Podio Escalonado Vertical (#2 - #1 - #3) con Alineación Vertical Centrada -->
      <div class="podium-stepped-stage" *ngIf="entries.length >= 3">
        <article
          class="podium-pillar"
          *ngFor="let top of entries | slice: 0 : 3"
          [class.pillar-gold]="top.rank === 1"
          [class.pillar-silver]="top.rank === 2"
          [class.pillar-bronze]="top.rank === 3"
        >
          <span class="podium-medal-floating">
            <app-icon [name]="top.rank === 1 ? 'trophy' : 'medal'" [size]="16"></app-icon>
            <span>#{{ top.rank }}</span>
          </span>
          <img [src]="top.avatarUrl" [alt]="top.fullName" class="avatar-lg" />
          <h3>{{ top.fullName }}</h3>
          <span class="district-chip">
            <app-icon name="pin" [size]="12"></app-icon>
            {{ top.district }}
          </span>
          <div class="podium-pillar-score">
            <strong>{{ top.totalCo2SavedKg | number: '1.2-2' }} kg CO₂</strong>
            <span>{{ top.currentPoints }} {{ i18n.t('leaderboard.pts') }} · {{ top.tripsCount }} {{ i18n.plural(top.tripsCount, 'leaderboard.tripsSingular', 'leaderboard.tripsPlural') }}</span>
          </div>
        </article>
      </div>

      <!-- Barra de Filtros en Línea + Tabla Limpia -->
      <mat-card class="eco-card">
        <div class="filter-bar">
          <mat-form-field appearance="outline" class="filter-group">
            <mat-label>{{ i18n.t('leaderboard.filterDistrict') }}</mat-label>
            <mat-select [(ngModel)]="selectedDistrict" (selectionChange)="loadLeaderboard()">
              <mat-option value="ALL">{{ i18n.t('leaderboard.allDistricts') }}</mat-option>
              <mat-option *ngFor="let d of districts" [value]="d">{{ d }}</mat-option>
            </mat-select>
          </mat-form-field>

          <mat-form-field appearance="outline" class="filter-group">
            <mat-label>{{ i18n.t('leaderboard.sortBy') }}</mat-label>
            <mat-select [(ngModel)]="sortBy" (selectionChange)="loadLeaderboard()">
              <mat-option value="co2">{{ i18n.t('leaderboard.sortCo2') }}</mat-option>
              <mat-option value="points">{{ i18n.t('leaderboard.sortPoints') }}</mat-option>
            </mat-select>
          </mat-form-field>
        </div>

        <div class="table-responsive">
          <table mat-table [dataSource]="entries" class="eco-table">
            <ng-container matColumnDef="rank">
              <th mat-header-cell *matHeaderCellDef>{{ i18n.t('leaderboard.colRank') }}</th>
              <td mat-cell *matCellDef="let item">
                <span class="rank-badge" [class.rank-1]="item.rank === 1" [class.rank-2]="item.rank === 2" [class.rank-3]="item.rank === 3">
                  <app-icon *ngIf="item.rank <= 3" [name]="item.rank === 1 ? 'trophy' : 'medal'" [size]="14"></app-icon>
                  <span>#{{ item.rank }}</span>
                </span>
              </td>
            </ng-container>

            <ng-container matColumnDef="user">
              <th mat-header-cell *matHeaderCellDef>{{ i18n.t('leaderboard.colCitizen') }}</th>
              <td mat-cell *matCellDef="let item" class="user-cell">
                <img [src]="item.avatarUrl" [alt]="item.fullName" class="avatar-sm" />
                <strong>{{ item.fullName }}</strong>
              </td>
            </ng-container>

            <ng-container matColumnDef="district">
              <th mat-header-cell *matHeaderCellDef>{{ i18n.t('leaderboard.colDistrict') }}</th>
              <td mat-cell *matCellDef="let item">
                <span class="district-chip">
                  <app-icon name="pin" [size]="12"></app-icon>
                  <span>{{ item.district }}</span>
                </span>
              </td>
            </ng-container>

            <ng-container matColumnDef="co2">
              <th mat-header-cell *matHeaderCellDef>{{ i18n.t('leaderboard.colCo2') }}</th>
              <td mat-cell *matCellDef="let item" class="text-emerald font-bold">{{ item.totalCo2SavedKg | number: '1.2-2' }} kg</td>
            </ng-container>

            <ng-container matColumnDef="points">
              <th mat-header-cell *matHeaderCellDef>{{ i18n.t('leaderboard.colPoints') }}</th>
              <td mat-cell *matCellDef="let item"><span class="pts-pill">{{ item.currentPoints }} {{ i18n.t('leaderboard.pts') }}</span></td>
            </ng-container>

            <ng-container matColumnDef="trips">
              <th mat-header-cell *matHeaderCellDef>{{ i18n.t('leaderboard.colTrips') }}</th>
              <td mat-cell *matCellDef="let item">{{ item.tripsCount }}</td>
            </ng-container>

            <ng-container matColumnDef="streak">
              <th mat-header-cell *matHeaderCellDef>{{ i18n.t('leaderboard.colStreak') }}</th>
              <td mat-cell *matCellDef="let item">
                <span class="streak-inline">
                  <app-icon name="flame" [size]="14"></app-icon>
                  <span>{{ item.streakDays }} {{ i18n.t('leaderboard.daysAbbrev') }}</span>
                </span>
              </td>
            </ng-container>

            <tr mat-header-row *matHeaderRowDef="displayedColumns"></tr>
            <tr mat-row *matRowDef="let row; columns: displayedColumns;" [class.top-rank]="row.rank <= 3"></tr>
          </table>
        </div>
      </mat-card>

      <!-- Ranking Interdistrital Agregado (GROUP BY Distrito) -->
      <mat-card class="eco-card mt-4" *ngIf="districtStandings.length > 0">
        <div class="card-head-row">
          <div>
            <h2>{{ i18n.t('leaderboard.districtRankingTitle') }}</h2>
            <p class="card-sub">{{ i18n.t('leaderboard.districtRankingSub') }}</p>
          </div>
        </div>
        <div class="kpi-mini-grid">
          <div class="kpi-mini" *ngFor="let d of districtStandings; let idx = index">
            <span class="district-chip" style="margin-bottom: 6px">
              <app-icon name="pin" [size]="12"></app-icon>
              <span>#{{ idx + 1 }} {{ d.district }}</span>
            </span>
            <strong class="text-emerald">{{ d.totalCo2Kg | number: '1.2-2' }} kg CO₂</strong>
            <span>{{ d.totalPoints }} {{ i18n.t('leaderboard.pts') }} · {{ d.tripsCount }} {{ i18n.plural(d.tripsCount, 'leaderboard.tripsSingular', 'leaderboard.tripsPlural') }}</span>
          </div>
        </div>
      </mat-card>
    </section>
  `
})
export class LeaderboardComponent implements OnInit {
  entries: LeaderboardEntry[] = [];
  allCitizenEntries: LeaderboardEntry[] = [];
  districtsSummary: DistrictsSummary | null = null;
  districts: string[] = ['San Isidro', 'Miraflores', 'Lince', 'Surco', 'Surquillo', 'Barranco', 'Breña'];
  selectedDistrict = 'ALL';
  sortBy: 'co2' | 'points' = 'co2';
  readonly displayedColumns = ['rank', 'user', 'district', 'co2', 'points', 'trips', 'streak'];

  constructor(private api: ApiService, public i18n: I18nService) {}

  get totalCitizenCount(): number {
    return this.allCitizenEntries.length || this.entries.length || 6;
  }

  get districtStandings(): { district: string; totalCo2Kg: number; totalPoints: number; tripsCount: number }[] {
    const source = this.allCitizenEntries.length ? this.allCitizenEntries : this.entries;
    const map = new Map<string, { district: string; totalCo2Kg: number; totalPoints: number; tripsCount: number }>();
    for (const e of source) {
      const curr = map.get(e.district) || { district: e.district, totalCo2Kg: 0, totalPoints: 0, tripsCount: 0 };
      curr.totalCo2Kg = Math.round((curr.totalCo2Kg + (e.totalCo2SavedKg || 0)) * 100) / 100;
      curr.totalPoints += e.currentPoints || 0;
      curr.tripsCount += e.tripsCount || 0;
      map.set(e.district, curr);
    }
    return Array.from(map.values()).sort((a, b) =>
      this.sortBy === 'points' ? b.totalPoints - a.totalPoints : b.totalCo2Kg - a.totalCo2Kg
    );
  }

  private destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.load();
    this.api.reload$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  load(): void {
    this.loadLeaderboard();
    this.api.getDistrictsSummary().subscribe(res => {
      this.districtsSummary = res;
      if (res?.activeDistricts?.length) {
        this.districts = res.activeDistricts;
      }
    });
  }

  loadLeaderboard(): void {
    this.api.getLeaderboard(this.selectedDistrict, this.sortBy).subscribe(res => {
      this.entries = res;
      if (this.selectedDistrict === 'ALL') {
        this.allCitizenEntries = res;
      }
    });
  }
}
