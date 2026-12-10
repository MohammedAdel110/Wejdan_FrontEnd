import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  PLATFORM_ID,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AlertCircle, ArrowRight, Lock, LucideAngularModule, ShieldCheck } from 'lucide-angular';
import { firstValueFrom } from 'rxjs';
import { RoleNames } from '../../../../core/api';
import { AuthStore } from '../../../../core/auth';
import { isAppHttpError } from '../../../../core/error-handling';
import { LanguageService } from '../../../../core/i18n';
import { ThemeService } from '../../../../core/theme';
import { BrandLogoComponent, UiButtonComponent } from '../../../../shared/ui';
import {
  AuthApiService,
  AuthSessionService,
  GoogleButtonMountStatus,
  GoogleIdentityService,
  isSafeReturnUrl,
  resolvePostLoginDestination,
} from '../../data';

/**
 * Customer Sign-In screen (`/:lang/sign-in`, FR-AUTH-01).
 * Uses Google Identity Services (GIS) exclusively for customers, redirects authenticated users
 * cleanly away, enforces neutral blacklist errors (BR-04 / BR-06), and offers a quiet link
 * to the Staff Portal (`/:lang/staff/sign-in`).
 */
@Component({
  selector: 'app-customer-sign-in-page',
  standalone: true,
  imports: [RouterLink, TranslocoPipe, LucideAngularModule, BrandLogoComponent, UiButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './customer-sign-in.page.html',
  styleUrl: './customer-sign-in.page.css',
})
export class CustomerSignInPageComponent {
  protected readonly language = inject(LanguageService);
  private readonly theme = inject(ThemeService);
  private readonly authStore = inject(AuthStore);
  private readonly authApi = inject(AuthApiService);
  private readonly authSession = inject(AuthSessionService);
  private readonly googleIdentity = inject(GoogleIdentityService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly googleBtnHost = viewChild<ElementRef<HTMLDivElement>>('googleBtnHost');

  protected readonly ShieldIcon = ShieldCheck;
  protected readonly AlertIcon = AlertCircle;
  protected readonly LockIcon = Lock;
  protected readonly ArrowIcon = ArrowRight;

  protected readonly gisStatus = signal<'loading' | GoogleButtonMountStatus>('loading');
  protected readonly verifying = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly errorCode = signal<string | null>(null);
  protected readonly isStaffHint = computed(() => this.errorCode() === 'STAFF_USE_PASSWORD_LOGIN');

  private viewMounted = false;
  private redirectedAway = false;

  constructor() {
    effect(() => {
      if (!this.isBrowser) {
        return;
      }
      const status = this.authStore.status();
      const user = this.authStore.user();
      if (status === 'authenticated' && user && !this.verifying() && !this.redirectedAway) {
        this.redirectedAway = true;
        void this.redirectAuthenticatedUser();
      }
    });

    // Re-render GIS button cleanly when language or theme switches
    effect(() => {
      const lang = this.language.lang();
      const isDark = this.theme.isDark();
      const host = this.googleBtnHost()?.nativeElement;
      if (!this.isBrowser || !this.viewMounted || !host) {
        return;
      }
      void this.mountGoogleButton(host, lang, isDark);
    });

    afterNextRender(() => {
      this.viewMounted = true;
      void this.initializeView();
    });
  }

  protected async retryGoogleLoad(): Promise<void> {
    const host = this.googleBtnHost()?.nativeElement;
    if (!host) {
      return;
    }
    this.errorMessage.set(null);
    this.errorCode.set(null);
    await this.mountGoogleButton(host, this.language.lang(), this.theme.isDark());
  }

  /**
   * Public hook used by the GIS credential callback (and unit tests) to exchange
   * a Google ID token with `POST /api/v1/auth/google`.
   */
  async handleGoogleCredential(idToken: string): Promise<void> {
    if (!idToken || this.verifying()) {
      return;
    }

    this.verifying.set(true);
    this.errorMessage.set(null);
    this.errorCode.set(null);

    try {
      const response = await firstValueFrom(
        this.authApi.googleSignIn({
          idToken,
          preferredLanguage: this.language.lang(),
        }),
      );
      this.redirectedAway = true;
      const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
      await this.authSession.completeCustomerSignIn(response, returnUrl);
    } catch (err: unknown) {
      if (isAppHttpError(err)) {
        this.errorCode.set(err.code);
        // BR-04 / BR-06: Always present neutral access-denied copy for blacklisted/banned accounts
        if (err.code === 'ACCESS_DENIED') {
          this.errorMessage.set(this.transloco.translate('errors.ACCESS_DENIED'));
        } else {
          this.errorMessage.set(err.message);
        }
      } else {
        this.errorMessage.set(this.transloco.translate('common.errorGeneric'));
      }
    } finally {
      this.verifying.set(false);
    }
  }

  private async initializeView(): Promise<void> {
    await this.authStore.ensureInitialized();
    if (this.authStore.isAuthenticated()) {
      return;
    }

    const host = this.googleBtnHost()?.nativeElement;
    if (host) {
      await this.mountGoogleButton(host, this.language.lang(), this.theme.isDark());
    }
  }

  private async mountGoogleButton(
    host: HTMLElement,
    locale: 'en' | 'ar',
    isDark: boolean,
  ): Promise<void> {
    this.gisStatus.set('loading');
    const result = await this.googleIdentity.renderSignInButton(host, {
      locale,
      isDark,
      onCredential: (idToken) => {
        void this.handleGoogleCredential(idToken);
      },
    });
    this.gisStatus.set(result);
  }

  private async redirectAuthenticatedUser(): Promise<void> {
    const user = this.authStore.user();
    if (!user) {
      return;
    }

    const lang = this.language.lang();
    const rawReturnUrl = this.route.snapshot.queryParamMap.get('returnUrl');

    if (user.role === RoleNames.Customer && !user.profileCompleted) {
      await this.router.navigate(['/', lang, 'onboarding'], {
        queryParams: isSafeReturnUrl(rawReturnUrl) ? { returnUrl: rawReturnUrl.trim() } : undefined,
        replaceUrl: true,
      });
      return;
    }

    const destination = resolvePostLoginDestination(user.role, lang, rawReturnUrl);
    await this.router.navigateByUrl(destination, { replaceUrl: true });
  }
}
