import { HttpInterceptorFn } from '@angular/common/http';
import { DEFAULT_RENDER_API } from '../services/auth.service';

/** Solo el backend propio recibe el JWT; Nominatim, Photon y otros terceros nunca lo ven. */
export function isBackendUrl(url: string, apiBase: string): boolean {
  const base = (apiBase || '').replace(/\/+$/, '');
  if (!base) return false;
  return url === base || url.startsWith(base + '/') || url.startsWith(base + '?');
}

/**
 * Lee la URL base desde localStorage (la misma clave que usa AuthService) en vez de inyectar AuthService:
 * AuthService hace un POST en su constructor y la inyeccion desde el interceptor seria circular.
 */
function currentApiBase(): string {
  return localStorage.getItem('ecocommute_api_base') || DEFAULT_RENDER_API;
}

/** Idioma del API segun el selector de la app: es_419 -> es-419, en_US -> en-US. */
export function apiLanguage(): string {
  return localStorage.getItem('ecocommute_locale') === 'en_US' ? 'en-US' : 'es-419';
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (typeof window !== 'undefined' && isBackendUrl(req.url, currentApiBase())) {
    const headers: Record<string, string> = { 'Accept-Language': apiLanguage() };
    const token = localStorage.getItem('ecocommute_jwt');
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return next(req.clone({ setHeaders: headers }));
  }
  return next(req);
};
