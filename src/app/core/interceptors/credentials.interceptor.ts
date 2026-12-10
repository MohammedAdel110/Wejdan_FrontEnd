import { isPlatformBrowser } from '@angular/common';
import { HttpInterceptorFn } from '@angular/common/http';
import { PLATFORM_ID, inject } from '@angular/core';
import { switchMap } from 'rxjs';
import { GALLERY_API_CONTRACT } from './backend-contract';
import { CsrfService } from './csrf.service';
import { SKIP_CSRF } from './http-context.tokens';

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function isApiRequest(url: string): boolean {
  return url.startsWith('/api/') || url.includes('/api/v1/');
}

/**
 * Attaches `withCredentials: true` on all `/api/` requests, and ensures `X-XSRF-TOKEN`
 * is present on unsafe methods (`POST`, `PUT`, `PATCH`, `DELETE`) in the browser,
 * transparently bootstrapping `GET /api/v1/auth/csrf` once when the cookie is absent.
 */
export const credentialsInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isApiRequest(req.url)) {
    return next(req);
  }

  const withCredsReq = req.withCredentials ? req : req.clone({ withCredentials: true });
  const isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  const method = withCredsReq.method.toUpperCase();

  if (
    !isBrowser ||
    !UNSAFE_METHODS.has(method) ||
    withCredsReq.context.get(SKIP_CSRF) ||
    withCredsReq.headers.has(GALLERY_API_CONTRACT.xsrfHeaderName)
  ) {
    return next(withCredsReq);
  }

  const csrfService = inject(CsrfService);
  const existingCookieToken = csrfService.readCookieToken();

  if (existingCookieToken) {
    const securedReq = withCredsReq.clone({
      setHeaders: {
        [GALLERY_API_CONTRACT.xsrfHeaderName]: existingCookieToken,
      },
    });
    return next(securedReq);
  }

  return csrfService.ensureToken().pipe(
    switchMap((token) => {
      if (!token) {
        return next(withCredsReq);
      }
      return next(
        withCredsReq.clone({
          setHeaders: {
            [GALLERY_API_CONTRACT.xsrfHeaderName]: token,
          },
        }),
      );
    }),
  );
};
