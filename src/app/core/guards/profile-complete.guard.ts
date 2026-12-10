import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthStore } from '../auth/auth.store';
import { LanguageService, isSupportedLanguage } from '../i18n';

function resolveLangFromUrl(url: string, fallback: string): string {
  const firstSegment = (url.split('?')[0] ?? '').replace(/^\/+/, '').split('/')[0];
  return isSupportedLanguage(firstSegment) ? firstSegment : fallback;
}

/**
 * Redirects authenticated customers whose profile is incomplete (missing Egyptian mobile /
 * onboarding) to `/:lang/onboarding?returnUrl=...` (SRS BR-01 & PolicyNames.ProfileComplete).
 */
export const profileCompleteGuard: CanActivateFn = async (_route, state) => {
  const authStore = inject(AuthStore);
  const router = inject(Router);
  const languageService = inject(LanguageService);

  await authStore.ensureInitialized();

  const lang = resolveLangFromUrl(state.url, languageService.lang());

  if (!authStore.isAuthenticated()) {
    return router.createUrlTree(['/', lang, 'sign-in'], {
      queryParams: { returnUrl: state.url },
    });
  }

  if (authStore.isCustomer() && !authStore.isProfileComplete()) {
    return router.createUrlTree(['/', lang, 'onboarding'], {
      queryParams: { returnUrl: state.url },
    });
  }

  return true;
};
