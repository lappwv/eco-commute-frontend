import { Component } from '@angular/core';
import { AsyncPipe, NgIf } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { ApiService } from '../../services/api.service';
import { I18nService } from '../../services/i18n.service';

/**
 * Aviso global del estado del servidor. Reemplaza el popup rojo de "datos de ejemplo":
 * - waking: una lectura tarda (Render despertando), aviso suave y sin accion.
 * - down: el servidor no respondio tras reintentar; no se muestran datos falsos y se ofrece Reintentar.
 * - demo: sesion demo sin conexion; se aclara que los datos son de ejemplo.
 */
@Component({
  selector: 'app-server-status-banner',
  standalone: true,
  imports: [NgIf, AsyncPipe, MatButtonModule],
  template: `
    <ng-container *ngIf="api.serverStatus$ | async as status">
      <div
        *ngIf="status !== 'ok'"
        class="server-status-banner"
        [class.is-waking]="status === 'waking'"
        [class.is-down]="status === 'down'"
        [class.is-demo]="status === 'demo'"
        [attr.role]="status === 'down' ? 'alert' : 'status'"
        aria-live="polite"
      >
        <span class="server-status-dot" aria-hidden="true"></span>
        <span class="server-status-text">{{ i18n.t('server.' + status) }}</span>
        <button *ngIf="status !== 'waking'" mat-stroked-button type="button" class="server-status-retry" (click)="api.retryConnection()">
          {{ i18n.t('server.retry') }}
        </button>
      </div>
    </ng-container>
  `,
  styles: [
    `
      .server-status-banner {
        display: flex;
        align-items: center;
        gap: 12px;
        flex-wrap: wrap;
        margin: 0 auto 16px;
        max-width: 1200px;
        padding: 10px 16px;
        border-radius: 12px;
        font-size: 0.92rem;
        line-height: 1.4;
        border: 1px solid transparent;
      }
      .server-status-text {
        flex: 1 1 240px;
      }
      .server-status-dot {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        flex: none;
        background: currentColor;
      }
      .is-waking {
        background: #eff6ff;
        border-color: #bfdbfe;
        color: #1e3a8a;
      }
      .is-waking .server-status-dot {
        animation: server-pulse 1.2s ease-in-out infinite;
      }
      .is-down {
        background: #fffbeb;
        border-color: #fcd34d;
        color: #78350f;
      }
      .is-demo {
        background: #f5f3ff;
        border-color: #c4b5fd;
        color: #4c1d95;
      }
      :host-context([data-theme='dark']) .is-waking {
        background: #172554;
        border-color: #1e40af;
        color: #dbeafe;
      }
      :host-context([data-theme='dark']) .is-down {
        background: #422006;
        border-color: #a16207;
        color: #fef3c7;
      }
      :host-context([data-theme='dark']) .is-demo {
        background: #2e1065;
        border-color: #6d28d9;
        color: #ede9fe;
      }
      .server-status-retry {
        color: inherit;
      }
      @keyframes server-pulse {
        0%,
        100% {
          opacity: 1;
        }
        50% {
          opacity: 0.3;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .is-waking .server-status-dot {
          animation: none;
        }
      }
    `
  ]
})
export class ServerStatusBannerComponent {
  constructor(public api: ApiService, public i18n: I18nService) {}
}
