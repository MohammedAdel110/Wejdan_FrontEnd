import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { RoleNames } from '../../../core/api';
import { AuthStore, CurrentUserDto } from '../../../core/auth';
import { LanguageService, isSupportedLanguage } from '../../../core/i18n';
import { CsrfService } from '../../../core/interceptors';
import { RealtimeService } from '../../../core/signalr';
import { ToastService } from '../../../shared/ui';
import { CartStore } from '../../cart/data';
import type { GoogleSignInResponse } from './auth-api.models';
import { AuthApiService } from './auth-api.service';
import { isSafeReturnUrl, resolvePostLoginDestination } from './safe-return-url.util';

/**
 * Coordinates post-authentication state transitions and sign-out cleanup across
 * `AuthStore`, `CartStore`, `RealtimeService`, `CsrfService`, and `LanguageService`.
 */
@Injectable({ providedIn: 'root' })
export class AuthSessionService {
  private readonly authApi = inject(AuthApiService);
  private readonly authStore = inject(AuthStore);
  private readonly cartStore = inject(CartStore);
  private readonly realtime = inject(RealtimeService);
  private readonly csrf = inject(CsrfService);
  private readonly language = inject(LanguageService);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);
  private readonly router = inject(Router);

  /**
   * Completes customer sign-in after `POST /api/v1/auth/google`:
   * 1. Populates `AuthStore` & refreshes XSRF token for the new authenticated principal.
   * 2. Syncs saved `preferredLanguage` when valid without breaking an explicit `returnUrl`.
   * 3. Seamlessly merges local guest cart items into `/api/v1/me/cart` and notifies if warnings exist.
   * 4. Redirects to `/:lang/onboarding` if profile is incomplete (`FR-AUTH-02`), otherwise to
   *    the validated `returnUrl` or default collector landing page.
   */
  async completeCustomerSignIn(
    response: GoogleSignInResponse,
    rawReturnUrl?: string | null,
  ): Promise<void> {
    const user = response.user;
    this.authStore.setAuthenticatedUser(user);

    // Rotate XSRF token so subsequent authenticated POSTs (cart merge, onboarding) match the new user
    await firstValueFrom(this.csrf.refreshToken()).catch(() => null);

    const activeLang = this.language.lang();
    const preferredLang = isSupportedLanguage(user.preferredLanguage)
      ? user.preferredLanguage
      : activeLang;

    const hasSafeReturn = isSafeReturnUrl(rawReturnUrl);
    if (!hasSafeReturn && preferredLang !== activeLang) {
      this.language.applyLanguage(preferredLang, true);
    }

    // Never block login if guest cart merge fails
    const mergeOutcome = await this.cartStore.mergeGuestCartIfPresent();
    if (mergeOutcome.merged && mergeOutcome.warningCount > 0) {
      this.toast.warning(
        this.transloco.translate('auth.toast.cartMergeWarnings', {
          count: mergeOutcome.warningCount,
        }),
        {
          title: this.transloco.translate('auth.toast.cartMergedTitle'),
          durationMs: 7000,
        },
      );
    }

    const targetLang = hasSafeReturn ? activeLang : preferredLang;
    const needsOnboarding =
      response.needsOnboarding || user.needsOnboarding || !user.profileCompleted;

    if (needsOnboarding) {
      await this.router.navigate(['/', targetLang, 'onboarding'], {
        queryParams: hasSafeReturn ? { returnUrl: rawReturnUrl.trim() } : undefined,
        replaceUrl: true,
      });
      return;
    }

    const destination = resolvePostLoginDestination(RoleNames.Customer, targetLang, rawReturnUrl);
    await this.router.navigateByUrl(destination, { replaceUrl: true });
  }

  /**
   * Completes staff sign-in after `POST /api/v1/auth/staff/2fa`:
   * updates `AuthStore`, refreshes CSRF token, and redirects by role (`StoreAdmin` -> `/admin`,
   * `SuperAdmin` -> `/super`, or validated matching `returnUrl`).
   */
  async completeStaffSignIn(user: CurrentUserDto, rawReturnUrl?: string | null): Promise<void> {
    this.authStore.setAuthenticatedUser(user);
    await firstValueFrom(this.csrf.refreshToken()).catch(() => null);

    const lang = this.language.lang();
    const destination = resolvePostLoginDestination(user.role, lang, rawReturnUrl);
    await this.router.navigateByUrl(destination, { replaceUrl: true });
  }

  /**
   * Signs out of the current device (`POST /api/v1/auth/logout`) or all devices
   * (`POST /api/v1/auth/logout-all`), stops SignalR, clears session + cart state,
   * displays a localized confirmation toast, and redirects cleanly to `/:lang`.
   */
  async signOut(allDevices = false): Promise<void> {
    try {
      await firstValueFrom(allDevices ? this.authApi.logoutAll() : this.authApi.logout());
    } catch {
      // Proceed with local session teardown even if server session was already expired
    }

    await this.realtime.disconnect();
    this.authStore.clearSession();
    this.cartStore.clearServerCart();
    this.csrf.clearCachedToken();

    this.toast.success(
      this.transloco.translate(allDevices ? 'auth.toast.signedOutAll' : 'auth.toast.signedOut'),
    );

    await this.router.navigate(this.language.link(), { replaceUrl: true });
  }
}
