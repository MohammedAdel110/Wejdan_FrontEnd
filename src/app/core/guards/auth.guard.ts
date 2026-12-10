import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthStore } from '../auth/auth.store';
import { LanguageService, isSupportedLanguage } from '../i18n';

function resolveLangFromUrl(url: string, fallback: string): string {
  const firstSegment = (url.split('?')[0] ?? '').replace(/^\/+/, '').split('/')[0];
  return isSupportedLanguage(firstSegment) ? firstSegment : fallback;
}

function isStaffAreaUrl(url: string): boolean {
  const path = url.split('?')[0] ?? '';
  return /^\/(?:en|ar)\/(?:admin|super)(?:\/|$)/.test(path);
}

/**
 * Protects authenticated routes. Waits for initial `/api/v1/auth/me` probe when status is `unknown`,
 * then redirects anonymous users to `/:lang/sign-in` (or `/:lang/staff/sign-in` for `/admin` & `/super`).
 */
export const authGuard: CanActivateFn = async (_route, state) => {
  const authStore = inject(AuthStore);
  const router = inject(Router);
  const languageService = inject(LanguageService);

  await authStore.ensureInitialized();

  if (authStore.isAuthenticated()) {
    return true;
  }

  const lang = resolveLangFromUrl(state.url, languageService.lang());
  const target = isStaffAreaUrl(state.url)
    ? ['/', lang, 'staff', 'sign-in']
    : ['/', lang, 'sign-in'];

  return router.createUrlTree(target, {
    queryParams: { returnUrl: state.url },
  });
};
