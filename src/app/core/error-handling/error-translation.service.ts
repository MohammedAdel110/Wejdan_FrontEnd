import { Injectable, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { ERROR_CODE_TRANSLATION_MAP } from './error-code-map';

/**
 * Translates backend RFC 9457 error codes into localized EN/AR messages
 * using Transloco, with safe fallback to server detail or generic text.
 */
@Injectable({ providedIn: 'root' })
export class ErrorTranslationService {
  private readonly transloco = inject(TranslocoService);

  translate(
    code: string | null | undefined,
    fallbackDetail?: string | null,
    params?: Record<string, unknown>,
  ): string {
    if (code) {
      const mappedKey = ERROR_CODE_TRANSLATION_MAP[code];
      if (mappedKey) {
        const translated = this.transloco.translate(mappedKey, params);
        if (translated && translated !== mappedKey) {
          return translated;
        }
      }
    }

    if (fallbackDetail && fallbackDetail.trim().length > 0) {
      return fallbackDetail;
    }

    const generic = this.transloco.translate('common.errorGeneric');
    return generic && generic !== 'common.errorGeneric'
      ? generic
      : 'Something unexpected occurred. Please try again.';
  }
}
