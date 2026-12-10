import { Pipe, PipeTransform, inject } from '@angular/core';
import { AppLanguage, LanguageService } from '../../core/i18n';

/**
 * Formats Egyptian Pound (EGP) amounts with Western digits in both EN and AR (SRS 7.2).
 * Examples:
 * - EN: `EGP 18,500` (or `EGP 18,500.50` when fractional)
 * - AR: `18,500 ج.م` (or `18,500.50 ج.م` when fractional)
 */
@Pipe({
  name: 'money',
  standalone: true,
  pure: false,
})
export class MoneyPipe implements PipeTransform {
  private readonly languageService = inject(LanguageService);

  transform(
    value: number | string | null | undefined,
    options?: { lang?: AppLanguage; forceDecimals?: boolean },
  ): string {
    if (value === null || value === undefined || value === '') {
      return '';
    }

    const numeric = typeof value === 'string' ? Number(value) : value;
    if (!Number.isFinite(numeric)) {
      return '';
    }

    const activeLang = options?.lang ?? this.languageService.lang();
    const hasFraction = Math.abs(numeric % 1) > 0.0001;
    const fractionDigits = options?.forceDecimals || hasFraction ? 2 : 0;

    const formattedNumber = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
      useGrouping: true,
    }).format(numeric);

    return activeLang === 'ar' ? `${formattedNumber} ج.م` : `EGP ${formattedNumber}`;
  }
}
