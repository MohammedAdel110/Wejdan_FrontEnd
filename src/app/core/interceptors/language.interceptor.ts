import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { LanguageService } from '../i18n/language.service';

function isApiRequest(url: string): boolean {
  return url.startsWith('/api/') || url.includes('/api/v1/');
}

/**
 * Sends `Accept-Language: en | ar` matching `LanguageService` so backend localized
 * messages and Problem Details respect the user's active language.
 */
export const languageInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isApiRequest(req.url) || req.headers.has('Accept-Language')) {
    return next(req);
  }

  const lang = inject(LanguageService).lang();
  return next(
    req.clone({
      setHeaders: {
        'Accept-Language': lang,
      },
    }),
  );
};
