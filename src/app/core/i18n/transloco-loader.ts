import { Injectable } from '@angular/core';
import { Translation, TranslocoLoader } from '@jsverse/transloco';
import { from, Observable } from 'rxjs';
import { AppLanguage, isSupportedLanguage } from './language.types';

/**
 * SSR- and browser-safe Transloco loader using code-split ES dynamic imports.
 * Eliminates SSR self-HTTP roundtrips and guarantees zero hydration flicker.
 */
@Injectable({ providedIn: 'root' })
export class TranslocoBundleLoader implements TranslocoLoader {
  getTranslation(lang: string): Observable<Translation> {
    const resolved: AppLanguage = isSupportedLanguage(lang) ? lang : 'en';
    const loader =
      resolved === 'ar'
        ? () => import('../../../assets/i18n/ar.json').then((m) => m.default as Translation)
        : () => import('../../../assets/i18n/en.json').then((m) => m.default as Translation);

    return from(loader());
  }
}
