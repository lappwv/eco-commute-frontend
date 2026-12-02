import { TestBed } from '@angular/core/testing';
import { FormCheck } from './form-check';
import { I18nService } from './i18n.service';

describe('FormCheck', () => {
  let i18n: I18nService;

  beforeEach(() => {
    localStorage.clear();
    i18n = TestBed.inject(I18nService);
  });

  it('no devuelve error si todo es valido', () => {
    const check = new FormCheck(i18n).text('Miraflores', 'trips.origin', { max: 150 }).number(4, 'trips.distanceKm', { positive: true });
    expect(check.error).toBeNull();
  });

  it('devuelve el primer error con el nombre del campo', () => {
    const check = new FormCheck(i18n)
      .text('  ', 'trips.origin')
      .number(0, 'trips.distanceKm', { positive: true });
    expect(check.error).toContain('Completa el campo');
    expect(check.error).toContain(i18n.t('trips.origin'));
  });

  it('valida largo maximo, enteros, rangos y reglas propias', () => {
    expect(new FormCheck(i18n).text('x'.repeat(151), 'trips.origin', { max: 150 }).error).toContain('150');
    expect(new FormCheck(i18n).number(2.5, 'trips.durationMin', { integer: true }).error).toContain('entero');
    expect(new FormCheck(i18n).number(95, 'routes.latOrigin', { min: -90, max: 90 }).error).toContain('-90');
    expect(new FormCheck(i18n).rule(false, 'val.dateOrder').error).toBe(i18n.t('val.dateOrder'));
  });
});
