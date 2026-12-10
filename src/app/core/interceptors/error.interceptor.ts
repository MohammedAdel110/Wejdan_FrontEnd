import { isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { PLATFORM_ID, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { catchError, throwError } from 'rxjs';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { AuthStore } from '../auth/auth.store';
import { AppHttpError, ProblemDetailsPayload } from '../error-handling/app-http-error';
import { ErrorTranslationService } from '../error-handling/error-translation.service';
import { LanguageService } from '../i18n/language.service';
import { GALLERY_API_CONTRACT } from './backend-contract';
import { SKIP_AUTH_REDIRECT, SKIP_ERROR_TOAST } from './http-context.tokens';

const KNOWN_PROBLEM_KEYS = new Set([
  'type',
  'title',
  'status',
  'detail',
  'instance',
  'code',
  'traceId',
  'correlationId',
  'errors',
]);

function parseRetryAfterSeconds(rawHeader: string | null): number | undefined {
  if (!rawHeader) {
    return undefined;
  }

  const numeric = Number(rawHeader.trim());
  if (Number.isFinite(numeric) && numeric >= 0) {
    return Math.ceil(numeric);
  }

  const parsedDate = Date.parse(rawHeader);
  if (!Number.isNaN(parsedDate)) {
    const diffSeconds = Math.ceil((parsedDate - Date.now()) / 1000);
    return Math.max(0, diffSeconds);
  }

  return undefined;
}

function isAuthMeRequest(url: string): boolean {
  const path = url.split('?')[0] ?? '';
  return path.endsWith('/api/v1/auth/me') || path.endsWith('/auth/me');
}

function isAlreadyOnSignInRoute(currentUrl: string): boolean {
  const path = currentUrl.split('?')[0] ?? '';
  return /\/(?:en|ar)\/(?:staff\/)?sign-in(?:\/|$)/.test(path);
}

function resolveSignInPath(lang: string, currentUrl: string): string[] {
  const path = currentUrl.split('?')[0] ?? '';
  const isStaffArea = /\/(?:en|ar)\/(?:admin|super)(?:\/|$)/.test(path);
  return isStaffArea ? ['/', lang, 'staff', 'sign-in'] : ['/', lang, 'sign-in'];
}

function normalizeProblemDetails(
  httpError: HttpErrorResponse,
  translator: ErrorTranslationService,
): AppHttpError {
  const isNetworkFailure = httpError.status === 0;
  const payload: ProblemDetailsPayload =
    httpError.error && typeof httpError.error === 'object'
      ? (httpError.error as ProblemDetailsPayload)
      : {};

  const status = payload.status ?? httpError.status;
  const code = isNetworkFailure
    ? 'NETWORK_ERROR'
    : typeof payload.code === 'string' && payload.code.length > 0
      ? payload.code
      : status === 401
        ? 'UNAUTHORIZED'
        : status === 403
          ? 'FORBIDDEN'
          : status === 404
            ? 'NOT_FOUND'
            : status === 429
              ? 'RATE_LIMITED'
              : 'INTERNAL_SERVER_ERROR';

  const retryAfterSeconds = parseRetryAfterSeconds(httpError.headers?.get('Retry-After') ?? null);
  const correlationId =
    (typeof payload.correlationId === 'string' && payload.correlationId) ||
    httpError.headers?.get(GALLERY_API_CONTRACT.correlationIdHeader) ||
    undefined;

  const traceId = typeof payload.traceId === 'string' ? payload.traceId : undefined;
  const rawDetail = typeof payload.detail === 'string' ? payload.detail : undefined;
  const fieldErrors: Record<string, readonly string[]> = {};

  if (payload.errors && typeof payload.errors === 'object') {
    for (const [field, messages] of Object.entries(payload.errors)) {
      if (Array.isArray(messages)) {
        fieldErrors[field] = messages.map((m) => String(m));
      }
    }
  }

  const extensions: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload)) {
    if (!KNOWN_PROBLEM_KEYS.has(key)) {
      extensions[key] = value;
    }
  }

  const message = translator.translate(code, rawDetail, {
    seconds: retryAfterSeconds,
  });

  return {
    status,
    code,
    message,
    rawDetail,
    title: typeof payload.title === 'string' ? payload.title : undefined,
    fieldErrors,
    traceId,
    correlationId,
    retryAfterSeconds,
    extensions,
  };
}

/**
 * Normalizes backend RFC 9457 Problem Details into `AppHttpError`, translates error codes
 * into active EN/AR language, handles 401 session clearing & sign-in redirect (without
 * redirecting on `/auth/me` probes), and surfaces localized 403 / 429 toasts.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const translator = inject(ErrorTranslationService);
  const authStore = inject(AuthStore);
  const toastService = inject(ToastService);
  const router = inject(Router);
  const languageService = inject(LanguageService);
  const transloco = inject(TranslocoService);
  const isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  return next(req).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse)) {
        return throwError(() => error);
      }

      const normalized = normalizeProblemDetails(error, translator);
      const skipRedirect = req.context.get(SKIP_AUTH_REDIRECT) || isAuthMeRequest(req.url);
      const skipToast = req.context.get(SKIP_ERROR_TOAST);

      if (normalized.status === 401) {
        authStore.clearSession();

        if (isBrowser && !skipRedirect && !isAlreadyOnSignInRoute(router.url)) {
          const lang = languageService.lang();
          const signInPath = resolveSignInPath(lang, router.url);
          const returnUrl = router.url && router.url !== '/' ? router.url : undefined;
          void router.navigate(signInPath, {
            queryParams: returnUrl ? { returnUrl } : undefined,
          });
        }
      } else if (normalized.status === 403 && !skipToast) {
        toastService.error(normalized.message, {
          title: transloco.translate('errors.titles.forbidden'),
        });
      } else if (normalized.status === 429 && !skipToast) {
        const rateLimitMessage =
          normalized.retryAfterSeconds && normalized.retryAfterSeconds > 0
            ? transloco.translate('errors.RATE_LIMITED_RETRY', {
                seconds: normalized.retryAfterSeconds,
              })
            : normalized.message;

        toastService.warning(rateLimitMessage, {
          title: transloco.translate('errors.titles.rateLimited'),
        });
      }

      return throwError(() => normalized);
    }),
  );
};
