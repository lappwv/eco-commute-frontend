import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatTabsModule } from '@angular/material/tabs';
import { AuthService, DEFAULT_RENDER_API, LOCAL_BACKEND_API } from '../../services/auth.service';
import { ApiService } from '../../services/api.service';
import { UserProfile } from '../../models/api.models';
import { EcoIconComponent } from '../icon/eco-icon.component';
import { I18nService } from '../../services/i18n.service';

@Component({
  selector: 'app-auth',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    EcoIconComponent,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatTabsModule
  ],
  template: `
    <section class="page-section">
      <div class="section-header-row">
        <div>
          <span class="eyebrow-tag">
            <app-icon name="user" [size]="14"></app-icon>
            {{ i18n.t('auth.eyebrow') }}
          </span>
          <h1 class="page-title">{{ i18n.t('auth.title') }}</h1>
          <p class="page-subtitle">
            {{ i18n.t('auth.subtitle') }}
          </p>
        </div>
      </div>

      <div class="grid-2-col">
        <!-- Left Card: Login / Register & 1-Click Demo Profiles -->
        <mat-card class="eco-card">
          <mat-tab-group class="auth-tab-group" [(selectedIndex)]="tabIndex" animationDuration="0ms">
            <mat-tab [label]="i18n.t('auth.tabLogin')">
              <form (ngSubmit)="onLogin()" class="eco-form mat-tab-form">
                <mat-form-field appearance="outline" class="full-width">
                  <mat-label>{{ i18n.t('auth.email') }}</mat-label>
                  <input matInput type="email" [(ngModel)]="loginEmail" name="loginEmail" required />
                </mat-form-field>
                <mat-form-field appearance="outline" class="full-width">
                  <mat-label>{{ i18n.t('auth.password') }}</mat-label>
                  <input matInput type="password" [(ngModel)]="loginPassword" name="loginPassword" required />
                </mat-form-field>
                <button mat-flat-button color="primary" type="submit" class="full-width">
                  <app-icon name="check" [size]="16"></app-icon>
                  <span>{{ i18n.t('auth.enter') }}</span>
                </button>
              </form>
            </mat-tab>

            <mat-tab [label]="i18n.t('auth.tabRegister')">
              <form (ngSubmit)="onRegister()" class="eco-form mat-tab-form">
                <mat-form-field appearance="outline" class="full-width">
                  <mat-label>{{ i18n.t('auth.fullName') }}</mat-label>
                  <input matInput type="text" [(ngModel)]="regName" name="regName" required maxlength="120" [placeholder]="i18n.t('auth.namePlaceholder')" />
                </mat-form-field>
                <mat-form-field appearance="outline" class="full-width">
                  <mat-label>{{ i18n.t('auth.email') }}</mat-label>
                  <input matInput type="email" [(ngModel)]="regEmail" name="regEmail" required placeholder="valeria&#64;lima.pe" />
                </mat-form-field>
                <mat-form-field appearance="outline" class="full-width">
                  <mat-label>{{ i18n.t('auth.password') }}</mat-label>
                  <input matInput type="password" [(ngModel)]="regPassword" name="regPassword" required maxlength="72" />
                </mat-form-field>
                <div class="form-row-2">
                  <div class="form-group checkbox-align">
                    <label class="checkbox-label">
                      <input type="checkbox" [(ngModel)]="regBicycle" name="regBicycle" />
                      <span>{{ i18n.t('auth.hasBike') }}</span>
                    </label>
                  </div>
                  <mat-form-field appearance="outline">
                    <mat-label>{{ i18n.t('auth.walkMax') }}</mat-label>
                    <input matInput type="number" [(ngModel)]="regWalkMin" name="regWalkMin" min="5" max="120" step="1" />
                  </mat-form-field>
                </div>
                <div class="form-group">
                  <label class="checkbox-label">
                    <input type="checkbox" [(ngModel)]="regAcceptTerms" name="regAcceptTerms" required />
                    <span>{{ i18n.t('auth.acceptPre') }} <a routerLink="/terms" target="_blank">{{ i18n.t('auth.termsLink') }}</a></span>
                  </label>
                </div>
                <button mat-flat-button color="primary" type="submit" class="full-width">
                  <app-icon name="plus" [size]="16"></app-icon>
                  <span>{{ i18n.t('auth.register') }}</span>
                </button>
              </form>
            </mat-tab>
          </mat-tab-group>

          <div class="demo-accounts-box">
            <h3>{{ i18n.t('auth.demoTitle') }}</h3>
            <p class="card-sub">{{ i18n.t('auth.demoSub') }}</p>
            <div class="demo-btns-row">
              <button mat-stroked-button type="button" (click)="quickDemoUser()">
                <app-icon name="user" [size]="16"></app-icon>
                <span>{{ i18n.t('auth.demoUser') }}</span>
              </button>
              <button mat-stroked-button type="button" (click)="quickDemoAdmin()">
                <app-icon name="shield" [size]="16"></app-icon>
                <span>{{ i18n.t('auth.demoAdmin') }}</span>
              </button>
            </div>
          </div>

          <div class="toast-success" *ngIf="feedbackMsg" role="status">
            <app-icon name="check" [size]="17"></app-icon>
            <span>{{ feedbackMsg }}</span>
          </div>

        </mat-card>

        <!-- Right Card: Active Profile Summary & Optional Server Settings -->
        <div class="stack-col">
          <mat-card class="eco-card" *ngIf="profile as p">
            <div class="profile-header">
              <img [src]="p.avatarUrl" [alt]="p.fullName" class="avatar-lg" />
              <div style="flex: 1">
                <span class="badge-emerald">{{ p.role === 'ROLE_ADMIN' ? i18n.t('auth.roleAdmin') : i18n.t('auth.roleUser') }}</span>
                <h2>{{ p.fullName }}</h2>
                <p class="card-sub">{{ p.email }}</p>
              </div>
              <button mat-stroked-button type="button" (click)="onLogout()" class="btn-logout-inline">
                <span>{{ i18n.t('auth.logoutBtn') }}</span>
              </button>
            </div>

            <div class="kpi-mini-grid">
              <div class="kpi-mini">
                <strong>{{ p.currentPoints }} pts</strong>
                <span>{{ i18n.t('auth.points') }}</span>
              </div>
              <div class="kpi-mini">
                <strong>{{ i18n.tn('auth.level', { level: p.currentLevel }) }}</strong>
                <span>{{ i18n.t('auth.progress') }}</span>
              </div>
              <div class="kpi-mini">
                <strong>{{ i18n.tn(p.streakDays === 1 ? 'auth.daysOne' : 'auth.daysOther', { count: p.streakDays }) }}</strong>
                <span>{{ i18n.t('auth.streak') }}</span>
              </div>
              <div class="kpi-mini">
                <strong>{{ p.totalCo2SavedKg | number: '1.2-2' }} kg</strong>
                <span>{{ i18n.t('auth.co2Avoided') }}</span>
              </div>
            </div>

            <details class="coords-drawer mt-4">
              <summary>
                <app-icon name="sliders" [size]="14"></app-icon>
                <span>{{ i18n.t('auth.advanced') }}</span>
              </summary>
              <div class="coords-drawer-body">
                <div class="demo-btns-row">
                  <button mat-stroked-button type="button" (click)="setServer(renderUrl)">
                    <span>{{ i18n.t('auth.cloud') }}</span>
                  </button>
                  <button mat-stroked-button type="button" (click)="setServer(localUrl)">
                    <span>Localhost (8080)</span>
                  </button>
                </div>
                <mat-form-field appearance="outline" class="full-width">
                  <mat-label>{{ i18n.t('auth.serverUrl') }}</mat-label>
                  <input matInput type="text" [(ngModel)]="customServerUrl" (change)="setServer(customServerUrl)" />
                </mat-form-field>
              </div>
            </details>
          </mat-card>
        </div>
      </div>
    </section>
  `
})
export class AuthComponent implements OnInit {
  tabIndex = 0;
  loginEmail = 'demo@ecocommute.org';
  loginPassword = 'Demo123!';

  regName = '';
  regEmail = '';
  regPassword = '';
  regBicycle = true;
  regWalkMin = 30;
  regAcceptTerms = false;

  renderUrl = DEFAULT_RENDER_API;
  localUrl = LOCAL_BACKEND_API;
  customServerUrl = DEFAULT_RENDER_API;

  profile: UserProfile | null = null;
  feedbackMsg = '';
  errorMsg = '';

  constructor(private auth: AuthService, private api: ApiService, private router: Router, public i18n: I18nService) {
    this.customServerUrl = this.auth.apiBase;
  }

  ngOnInit(): void {
    if (this.auth.consumeSessionExpired()) {
      this.fail(this.i18n.t('auth.sessionExpired'));
    }
    this.refreshProfile();
  }

  refreshProfile(): void {
    if (!this.auth.isAuthenticated) {
      this.profile = null;
      return;
    }
    this.auth.getMyProfile().subscribe({
      next: res => (this.profile = res),
      error: () => this.api.showErrorPopup(this.i18n.t('auth.errProfileLoad'))
    });
  }

  private isValidEmail(email: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test((email || '').trim());
  }

  /** Muestra el error en un popup y lo deja también en errorMsg (lectores de pantalla y pruebas). */
  private fail(message: string): void {
    this.errorMsg = message;
    this.api.showErrorPopup(message);
  }

  private isValidPassword(pass: string): boolean {
    return (pass || '').length >= 8 && /[A-Za-z]/.test(pass) && /[0-9]/.test(pass);
  }

  onLogin(): void {
    this.errorMsg = '';
    this.feedbackMsg = '';
    if (!this.isValidEmail(this.loginEmail)) {
      this.fail(this.i18n.t('auth.errInvalidEmail'));
      return;
    }
    if (!this.loginPassword) {
      this.fail(this.i18n.t('auth.errPasswordRequired'));
      return;
    }
    this.auth.login({ email: this.loginEmail.trim(), password: this.loginPassword }).subscribe({
      next: res => {
        this.feedbackMsg = this.i18n.tn('auth.loggedAs', { name: res.fullName });
        this.refreshProfile();
        setTimeout(() => this.router.navigate(['/dashboard']), 700);
      },
      error: err => {
        this.fail(this.authErrorMessage(err, 'auth.errCredentials'));
      }
    });
  }

  onRegister(): void {
    this.errorMsg = '';
    this.feedbackMsg = '';
    const name = (this.regName || '').trim();
    const walk = Number(this.regWalkMin);
    const error =
      name.length < 2 ? 'auth.errNameRequired'
      : name.length > 120 ? 'auth.errNameTooLong'
      : !this.isValidEmail(this.regEmail) ? 'auth.errInvalidEmail'
      : !this.isValidPassword(this.regPassword) ? 'auth.errInvalidPassword'
      : this.regPassword.length > 72 ? 'auth.errPasswordTooLong'
      : !Number.isInteger(walk) || walk < 5 || walk > 120 ? 'auth.errWalkRange'
      : !this.regAcceptTerms ? 'auth.errAcceptTerms'
      : null;
    if (error) {
      this.fail(this.i18n.t(error));
      return;
    }
    this.auth
      .register({
        fullName: this.regName.trim(),
        email: this.regEmail.trim(),
        password: this.regPassword,
        hasBicycle: this.regBicycle,
        maxWalkingMinutes: this.regWalkMin
      })
      .subscribe({
        next: res => {
          this.feedbackMsg = this.i18n.tn('auth.created', { name: res.fullName });
          this.refreshProfile();
          setTimeout(() => this.router.navigate(['/dashboard']), 700);
        },
        error: err => {
          this.fail(this.authErrorMessage(err, 'auth.errRegister'));
        }
      });
  }

  /** Mensaje para cada respuesta del backend en login y registro. */
  private authErrorMessage(err: { status?: number; error?: { message?: string } } | null, fallbackKey: string): string {
    const status = err?.status ?? 0;
    if (status === 0 || status >= 500) return this.i18n.t('auth.errServerUnavailable');
    if (status === 401) return this.i18n.t('auth.errCredentials');
    if (status === 403) return this.i18n.t('auth.errSuspended');
    if (status === 409) return this.i18n.t('auth.errEmailTaken');
    if (status === 429) return this.i18n.t('auth.errTooManyAttempts');
    if (status === 400) return this.api.describeError(err) || this.i18n.t(fallbackKey);
    return this.i18n.t(fallbackKey);
  }

  onLogout(): void {
    this.auth.logout();
    this.profile = null;
    this.errorMsg = '';
    this.feedbackMsg = this.i18n.t('auth.loggedOut');
  }

  quickDemoUser(): void {
    this.loginEmail = 'demo@ecocommute.org';
    this.loginPassword = 'Demo123!';
    this.onLogin();
  }

  quickDemoAdmin(): void {
    this.loginEmail = 'admin@ecocommute.org';
    this.loginPassword = 'Admin123!';
    this.onLogin();
  }

  setServer(url: string): void {
    this.customServerUrl = url;
    this.auth.setApiBase(url);
    this.api.checkHealth().subscribe(res => {
      if (res?.status === 'RESILIENT_FALLBACK') {
        this.fail(this.i18n.t('auth.errServerUnreachable'));
        return;
      }
      this.feedbackMsg = this.i18n.tn('auth.serverUpdated', { url });
      this.refreshProfile();
    });
  }
}
