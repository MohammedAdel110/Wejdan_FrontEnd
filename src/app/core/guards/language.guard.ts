import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { catchError, map, of } from 'rxjs';
import { DEFAULT_LANGUAGE, LanguageService, isSupportedLanguage } from '../i18n';

/**
 * Validates the `:lang` URL prefix (`en` | `ar`), applies `<html lang dir>`
 * synchronously for both SSR and browser, and preloads the active Transloco
 * translation dictionary so SSR output is fully localized on first paint.
 */
export const languageGuard: CanActivateFn = (route) => {
  const languageService = inject(LanguageService);
  const transloco = inject(TranslocoService);
  const router = inject(Router);

  const rawLang = route.paramMap.get('lang');
  if (!isSupportedLanguage(rawLang)) {
    const preferred = languageService.resolvePreferredLanguage();
    return router.createUrlTree(['/', preferred]);
  }

  languageService.applyLanguage(rawLang, false);

  return transloco.load(rawLang).pipe(
    map(() => true),
    catchError(() => {
      languageService.applyLanguage(DEFAULT_LANGUAGE, false);
      return of(true);
    }),
  );
};

/**
 * Redirects bare root `/` to the user's preferred language (`/en` on SSR,
 * or saved preference in browser).
 */
export const rootLanguageRedirectGuard: CanActivateFn = () => {
  const languageService = inject(LanguageService);
  const router = inject(Router);
  const preferred = languageService.resolvePreferredLanguage();
  return router.createUrlTree(['/', preferred]);
};
