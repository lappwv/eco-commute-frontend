import { I18nService } from './i18n.service';

/**
 * Validación previa de formularios: acumula el primer error y devuelve un mensaje
 * listo para mostrar en un popup. Los límites siguen a los DTO del backend.
 */
export class FormCheck {
  private firstError: string | null = null;

  constructor(private i18n: I18nService) {}

  text(value: string | null | undefined, fieldKey: string, opts: { required?: boolean; max?: number } = {}): this {
    const v = (value ?? '').trim();
    const field = this.i18n.t(fieldKey);
    if ((opts.required ?? true) && !v) return this.fail(this.i18n.tn('val.required', { field }));
    if (opts.max && v.length > opts.max) return this.fail(this.i18n.tn('val.maxLength', { field, max: opts.max }));
    return this;
  }

  number(
    value: number | null | undefined,
    fieldKey: string,
    opts: { positive?: boolean; nonNegative?: boolean; integer?: boolean; min?: number; max?: number } = {}
  ): this {
    const field = this.i18n.t(fieldKey);
    if (value === null || value === undefined || (value as unknown) === '' || Number.isNaN(Number(value))) {
      return this.fail(this.i18n.tn('val.required', { field }));
    }
    const n = Number(value);
    if (opts.positive && n <= 0) return this.fail(this.i18n.tn('val.positive', { field }));
    if (opts.nonNegative && n < 0) return this.fail(this.i18n.tn('val.nonNegative', { field }));
    if (opts.integer && !Number.isInteger(n)) return this.fail(this.i18n.tn('val.integer', { field }));
    if (opts.min !== undefined && opts.max !== undefined && (n < opts.min || n > opts.max)) {
      return this.fail(this.i18n.tn('val.range', { field, min: opts.min, max: opts.max }));
    }
    return this;
  }

  rule(ok: boolean, messageKey: string): this {
    return ok ? this : this.fail(this.i18n.t(messageKey));
  }

  /** Primer error encontrado, o null si el formulario es válido. */
  get error(): string | null {
    return this.firstError;
  }

  private fail(message: string): this {
    if (!this.firstError) this.firstError = message;
    return this;
  }
}
