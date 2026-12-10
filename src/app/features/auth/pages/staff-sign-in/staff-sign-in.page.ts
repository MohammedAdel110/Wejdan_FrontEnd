import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LucideAngularModule,
  ShieldCheck,
} from 'lucide-angular';
import { firstValueFrom } from 'rxjs';
import { RoleNames } from '../../../../core/api';
import { AuthStore } from '../../../../core/auth';
import { isAppHttpError } from '../../../../core/error-handling';
import { LanguageService } from '../../../../core/i18n';
import { BdiDirective } from '../../../../shared/directives';
import {
  BrandLogoComponent,
  UiBadgeComponent,
  UiButtonComponent,
  UiFieldComponent,
  UiInputComponent,
} from '../../../../shared/ui';
import { AuthApiService, AuthSessionService, resolvePostLoginDestination } from '../../data';

export type StaffSignInStep = 'credentials' | 'two-factor';

const DEFAULT_LOCKOUT_SECONDS = 15 * 60;

/**
 * Staff Sign-In & Mandatory TOTP / Recovery Code 2FA (`/:lang/staff/sign-in`, FR-AUTH-03).
 * Two-step architectural flow matching `POST /api/v1/auth/staff/login` -> `POST /api/v1/auth/staff/2fa`.
 */
@Component({
  selector: 'app-staff-sign-in-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    LucideAngularModule,
    BdiDirective,
    BrandLogoComponent,
    UiBadgeComponent,
    UiButtonComponent,
    UiFieldComponent,
    UiInputComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './staff-sign-in.page.html',
  styleUrl: './staff-sign-in.page.css',
})
export class StaffSignInPageComponent {
  protected readonly language = inject(LanguageService);
  private readonly fb = inject(FormBuilder);
  private readonly authStore = inject(AuthStore);
  private readonly authApi = inject(AuthApiService);
  private readonly authSession = inject(AuthSessionService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  protected readonly ShieldIcon = ShieldCheck;
  protected readonly LockIcon = Lock;
  protected readonly AlertIcon = AlertCircle;
  protected readonly BackIcon = ArrowLeft;
  protected readonly EyeIcon = Eye;
  protected readonly EyeOffIcon = EyeOff;
  protected readonly KeyIcon = KeyRound;

  protected readonly step = signal<StaffSignInStep>('credentials');
  protected readonly showPassword = signal(false);
  protected readonly useRecoveryCode = signal(false);
  protected readonly submitting = signal(false);
  protected readonly challengeToken = signal<string | null>(null);
  protected readonly authenticatedEmail = signal<string>('');
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly errorCode = signal<string | null>(null);
  protected readonly lockoutSeconds = signal<number>(0);

  protected readonly isLockedOut = computed(
    () => this.errorCode() === 'ACCOUNT_LOCKED' || this.lockoutSeconds() > 0,
  );
  protected readonly lockoutFormatted = computed(() => {
    const secs = this.lockoutSeconds();
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  });

  protected readonly credentialsForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(12)]],
  });

  protected readonly twoFactorForm = this.fb.nonNullable.group({
    code: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
  });

  private lockoutTimerId: ReturnType<typeof setInterval> | null = null;
  private redirectedAway = false;

  constructor() {
    const prefilledEmail = this.route.snapshot.queryParamMap.get('email');
    if (prefilledEmail) {
      this.credentialsForm.controls.email.setValue(prefilledEmail.trim());
    }

    effect(() => {
      if (!this.isBrowser) {
        return;
      }
      const user = this.authStore.user();
      const status = this.authStore.status();
      if (
        status === 'authenticated' &&
        user &&
        (user.role === RoleNames.StoreAdmin || user.role === RoleNames.SuperAdmin) &&
        !this.submitting() &&
        !this.redirectedAway
      ) {
        this.redirectedAway = true;
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
        const dest = resolvePostLoginDestination(user.role, this.language.lang(), returnUrl);
        void this.router.navigateByUrl(dest, { replaceUrl: true });
      }
    });

    this.destroyRef.onDestroy(() => {
      this.clearLockoutTimer();
    });
  }

  protected togglePasswordVisibility(): void {
    this.showPassword.update((v) => !v);
  }

  protected toggleRecoveryMode(): void {
    const nextRecovery = !this.useRecoveryCode();
    this.useRecoveryCode.set(nextRecovery);
    this.errorMessage.set(null);
    this.errorCode.set(null);

    const codeCtrl = this.twoFactorForm.controls.code;
    codeCtrl.reset('');
    if (nextRecovery) {
      codeCtrl.setValidators([
        Validators.required,
        Validators.minLength(6),
        Validators.maxLength(32),
      ]);
    } else {
      codeCtrl.setValidators([Validators.required, Validators.pattern(/^\d{6}$/)]);
    }
    codeCtrl.updateValueAndValidity();
  }

  protected backToCredentials(): void {
    this.step.set('credentials');
    this.challengeToken.set(null);
    this.useRecoveryCode.set(false);
    this.errorMessage.set(null);
    this.errorCode.set(null);
    this.twoFactorForm.reset();
    this.twoFactorForm.controls.code.setValidators([
      Validators.required,
      Validators.pattern(/^\d{6}$/),
    ]);
    this.twoFactorForm.controls.code.updateValueAndValidity();
  }

  protected getEmailError(): string | null {
    const ctrl = this.credentialsForm.controls.email;
    if (!ctrl.touched && !ctrl.dirty) {
      return null;
    }
    if (ctrl.hasError('required')) {
      return this.transloco.translate('auth.validation.emailRequired');
    }
    if (ctrl.hasError('email')) {
      return this.transloco.translate('auth.validation.emailInvalid');
    }
    return null;
  }

  protected getPasswordError(): string | null {
    const ctrl = this.credentialsForm.controls.password;
    if (!ctrl.touched && !ctrl.dirty) {
      return null;
    }
    if (ctrl.hasError('required')) {
      return this.transloco.translate('auth.validation.passwordRequired');
    }
    if (ctrl.hasError('minlength')) {
      return this.transloco.translate('auth.validation.passwordMinLength');
    }
    return null;
  }

  protected getCodeError(): string | null {
    const ctrl = this.twoFactorForm.controls.code;
    if (!ctrl.touched && !ctrl.dirty) {
      return null;
    }
    if (ctrl.hasError('required')) {
      return this.transloco.translate(
        this.useRecoveryCode()
          ? 'auth.validation.recoveryCodeRequired'
          : 'auth.validation.totpRequired',
      );
    }
    if (ctrl.hasError('pattern') || ctrl.hasError('minlength') || ctrl.hasError('maxlength')) {
      return this.transloco.translate(
        this.useRecoveryCode()
          ? 'auth.validation.recoveryCodeInvalid'
          : 'auth.validation.totpInvalid',
      );
    }
    return null;
  }

  async submitCredentials(): Promise<void> {
    this.credentialsForm.markAllAsTouched();
    if (this.credentialsForm.invalid || this.submitting()) {
      return;
    }

    this.submitting.set(true);
    this.errorMessage.set(null);
    this.errorCode.set(null);

    const { email, password } = this.credentialsForm.getRawValue();
    try {
      const response = await firstValueFrom(
        this.authApi.staffLogin({
          email: email.trim(),
          password,
        }),
      );

      this.authenticatedEmail.set(email.trim());
      this.challengeToken.set(response.challengeToken);
      this.step.set('two-factor');
      this.clearLockoutTimer();
      this.lockoutSeconds.set(0);
    } catch (err: unknown) {
      this.handleAuthError(err);
    } finally {
      this.submitting.set(false);
    }
  }

  async submitTwoFactor(): Promise<void> {
    this.twoFactorForm.markAllAsTouched();
    const token = this.challengeToken();
    if (this.twoFactorForm.invalid || !token || this.submitting()) {
      return;
    }

    this.submitting.set(true);
    this.errorMessage.set(null);
    this.errorCode.set(null);

    const code = this.twoFactorForm.controls.code.value.trim();
    try {
      const user = await firstValueFrom(
        this.authApi.staffVerifyTwoFactor({
          challengeToken: token,
          code,
        }),
      );
      this.redirectedAway = true;
      const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
      await this.authSession.completeStaffSignIn(user, returnUrl);
    } catch (err: unknown) {
      this.handleAuthError(err);
      if (isAppHttpError(err) && err.code === 'INVALID_2FA_CHALLENGE') {
        this.challengeToken.set(null);
      }
    } finally {
      this.submitting.set(false);
    }
  }

  private handleAuthError(err: unknown): void {
    if (isAppHttpError(err)) {
      this.errorCode.set(err.code);
      this.errorMessage.set(err.message);
      if (err.code === 'ACCOUNT_LOCKED' || err.status === 423 || err.status === 429) {
        const seconds =
          err.retryAfterSeconds && err.retryAfterSeconds > 0
            ? err.retryAfterSeconds
            : DEFAULT_LOCKOUT_SECONDS;
        this.startLockoutCountdown(seconds);
      }
    } else {
      this.errorMessage.set(this.transloco.translate('common.errorGeneric'));
    }
  }

  private startLockoutCountdown(seconds: number): void {
    this.clearLockoutTimer();
    this.lockoutSeconds.set(seconds);
    if (!this.isBrowser) {
      return;
    }

    this.lockoutTimerId = setInterval(() => {
      this.lockoutSeconds.update((current) => {
        if (current <= 1) {
          this.clearLockoutTimer();
          return 0;
        }
        return current - 1;
      });
    }, 1000);
  }

  private clearLockoutTimer(): void {
    if (this.lockoutTimerId !== null) {
      clearInterval(this.lockoutTimerId);
      this.lockoutTimerId = null;
    }
  }
}
