import { Pipe, PipeTransform, inject } from '@angular/core';
import { AppLanguage, LanguageService } from '../../core/i18n';

export type CairoDateFormat = 'date' | 'datetime' | 'timestamp' | 'time' | 'long';

const CAIRO_TIME_ZONE = 'Africa/Cairo';

/**
 * Strictly converts UTC timestamps to the `Africa/Cairo` IANA timezone via
 * `Intl.DateTimeFormat` (never a fixed UTC+2 offset; Egypt observes DST).
 * Always renders Western digits (`latn`) in both English and Arabic (SRS 7.2).
 */
@Pipe({
  name: 'cairoDate',
  standalone: true,
  pure: false,
})
export class CairoDatePipe implements PipeTransform {
  private readonly languageService = inject(LanguageService);

  transform(
    value: string | Date | number | null | undefined,
    format: CairoDateFormat = 'date',
    langOverride?: AppLanguage,
  ): string {
    if (value === null || value === undefined || value === '') {
      return '';
    }

    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) {
      return '';
    }

    const activeLang = langOverride ?? this.languageService.lang();
    const locale = activeLang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB-u-nu-latn';

    const formatOptions = this.getFormatOptions(format);

    return new Intl.DateTimeFormat(locale, {
      timeZone: CAIRO_TIME_ZONE,
      numberingSystem: 'latn',
      ...formatOptions,
    }).format(date);
  }

  private getFormatOptions(format: CairoDateFormat): Intl.DateTimeFormatOptions {
    switch (format) {
      case 'datetime':
        return {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        };
      case 'timestamp':
        return {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        };
      case 'time':
        return {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        };
      case 'long':
        return {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        };
      case 'date':
      default:
        return {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        };
    }
  }
}
