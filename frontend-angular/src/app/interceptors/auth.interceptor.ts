import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthService } from '../services/auth.service';

/** Solo el backend propio recibe el JWT; Nominatim, Photon y otros terceros nunca lo ven. */
export function isBackendUrl(url: string, apiBase: string): boolean {
  const base = (apiBase || '').replace(/\/+$/, '');
  if (!base) return false;
  return url === base || url.startsWith(base + '/') || url.startsWith(base + '?');
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (typeof window !== 'undefined' && isBackendUrl(req.url, inject(AuthService).apiBase)) {
    const token = localStorage.getItem('ecocommute_jwt');
    if (token) {
      return next(req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }));
    }
  }
  return next(req);
};
