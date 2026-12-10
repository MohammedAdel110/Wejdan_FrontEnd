import { HttpContextToken } from '@angular/common/http';

/** Prevents `errorInterceptor` from redirecting to sign-in on 401 (used by `/auth/me` probe). */
export const SKIP_AUTH_REDIRECT = new HttpContextToken<boolean>(() => false);

/** Prevents `errorInterceptor` from displaying automatic 403/429 toasts. */
export const SKIP_ERROR_TOAST = new HttpContextToken<boolean>(() => false);

/** Prevents `credentialsInterceptor` from attempting CSRF bootstrap on the CSRF fetch itself. */
export const SKIP_CSRF = new HttpContextToken<boolean>(() => false);
