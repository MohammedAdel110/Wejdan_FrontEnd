import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { UserRole } from '../api/api-enums';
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
 * Client-side usability role guard (server remains the authoritative RBAC boundary).
 * Redirects unauthenticated users to sign-in and mismatched roles to `/:lang/forbidden`.
 */
export function roleGuard(allowedRoles: readonly UserRole[]): CanActivateFn {
  return async (_route, state) => {
    const authStore = inject(AuthStore);
    const router = inject(Router);
    const languageService = inject(LanguageService);

    await authStore.ensureInitialized();

    const lang = resolveLangFromUrl(state.url, languageService.lang());

    if (!authStore.isAuthenticated()) {
      const signInPath = isStaffAreaUrl(state.url)
        ? ['/', lang, 'staff', 'sign-in']
        : ['/', lang, 'sign-in'];
      return router.createUrlTree(signInPath, {
        queryParams: { returnUrl: state.url },
      });
    }

    const currentRole = authStore.role();
    if (currentRole && allowedRoles.includes(currentRole)) {
      return true;
    }

    return router.createUrlTree(['/', lang, 'forbidden']);
  };
}
