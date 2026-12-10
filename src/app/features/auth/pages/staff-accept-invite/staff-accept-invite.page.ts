import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  LucideAngularModule,
  ShieldCheck,
} from 'lucide-angular';
import { firstValueFrom } from 'rxjs';
import { isAppHttpError } from '../../../../core/error-handling';
import { LanguageService } from '../../../../core/i18n';
import { BdiDirective } from '../../../../shared/directives';
import {
  BrandLogoComponent,
  ToastService,
  UiBadgeComponent,
  UiButtonComponent,
  UiCheckboxComponent,
  UiFieldComponent,
  UiInputComponent,
} from '../../../../shared/ui';
import { AuthApiService, StaffAcceptInviteResponse } from '../../data';

function passwordsMatchValidator(group: AbstractControl): ValidationErrors | null {
  const pw = group.get('password')?.value as string | undefined;
  const confirm = group.get('confirmPassword')?.value as string | undefined;
  if (!confirm) {
    return null;
  }
  return pw === confirm ? null : { passwordMismatch: true };
}

function staffPasswordPolicyValidator(control: AbstractControl<string>): ValidationErrors | null {
  const value = control.value ?? '';
  if (!value) {
    return null;
  }
  const hasUpper = /[A-Z]/.test(value);
  const hasLower = /[a-z]/.test(value);
  const hasDigit = /\d/.test(value);
  if (!hasUpper || !hasLower || !hasDigit) {
    return { passwordComplexity: true };
  }
  return null;
}

/**
 * Staff Invitation Acceptance & Authenticator Enrollment (`/:lang/staff/accept-invite`, FR-SUP-01 / FR-AUTH-03).
 * Step 1: Set full name & 12+ character policy-compliant password via `POST /api/v1/auth/staff/accept-invite`.
 * Step 2: Lazy-loads `qrcode` to display scannable TOTP QR code, copyable manual secret key,
 * and 8 downloadable/copyable recovery codes with mandatory confirmation before staff sign-in.
 */
@Component({
  selector: 'app-staff-accept-invite-page',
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
    UiCheckboxComponent,
    UiFieldComponent,
    UiInputComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './staff-accept-invite.page.html',
  styleUrl: './staff-accept-invite.page.css',
})
export class StaffAcceptInvitePageComponent {
  protected readonly language = inject(LanguageService);
  private readonly fb = inject(FormBuilder);
  private readonly authApi = inject(AuthApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  protected readonly ShieldIcon = ShieldCheck;
  protected readonly AlertIcon = AlertCircle;
  protected readonly CheckIcon = Check;
  protected readonly CheckCircleIcon = CheckCircle2;
  protected readonly CopyIcon = Copy;
  protected readonly DownloadIcon = Download;
  protected readonly EyeIcon = Eye;
  protected readonly EyeOffIcon = EyeOff;
  protected readonly KeyIcon = KeyRound;
  protected readonly BackIcon = ArrowLeft;
  protected readonly ArrowIcon = ArrowRight;

  protected readonly hasUrlToken = signal(false);
  protected readonly showPassword = signal(false);
  protected readonly showConfirmPassword = signal(false);
  protected readonly submitting = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly enrollment = signal<StaffAcceptInviteResponse | null>(null);
  protected readonly qrDataUrl = signal<string | null>(null);
  protected readonly qrLoading = signal(false);
  protected readonly copiedSecret = signal(false);
  protected readonly copiedCodes = signal(false);
  protected readonly savedCodesConfirmed = signal(false);
  protected readonly passwordDraft = signal('');

  protected readonly passwordChecks = computed(() => {
    const val = this.passwordDraft();
    return {
      minLength: val.length >= 12 && val.length <= 128,
      hasUpper: /[A-Z]/.test(val),
      hasLower: /[a-z]/.test(val),
      hasDigit: /\d/.test(val),
    };
  });

  protected readonly inviteForm = this.fb.nonNullable.group(
    {
      token: ['', [Validators.required]],
      fullName: ['', [Validators.maxLength(150)]],
      password: [
        '',
        [
          Validators.required,
          Validators.minLength(12),
          Validators.maxLength(128),
          staffPasswordPolicyValidator,
        ],
      ],
      confirmPassword: ['', [Validators.required]],
    },
    { validators: passwordsMatchValidator },
  );

  constructor() {
    const queryToken = this.route.snapshot.queryParamMap.get('token')?.trim() ?? '';
    if (queryToken) {
      this.hasUrlToken.set(true);
      this.inviteForm.controls.token.setValue(queryToken);
    }

    this.inviteForm.controls.password.valueChanges.subscribe((value) => {
      this.passwordDraft.set(value);
    });
  }

  protected getTokenError(): string | null {
    const ctrl = this.inviteForm.controls.token;
    if (!ctrl.touched && !ctrl.dirty) {
      return null;
    }
    return ctrl.hasError('required')
      ? this.transloco.translate('auth.validation.inviteTokenRequired')
      : null;
  }

  protected getPasswordError(): string | null {
    const ctrl = this.inviteForm.controls.password;
    if (!ctrl.touched && !ctrl.dirty) {
      return null;
    }
    if (ctrl.hasError('required')) {
      return this.transloco.translate('auth.validation.passwordRequired');
    }
    if (ctrl.hasError('minlength')) {
      return this.transloco.translate('auth.validation.passwordMinLength');
    }
    if (ctrl.hasError('maxlength')) {
      return this.transloco.translate('errors.PASSWORD_TOO_LONG');
    }
    if (ctrl.hasError('passwordComplexity')) {
      return this.transloco.translate('errors.PASSWORD_COMPLEXITY');
    }
    return null;
  }

  protected getConfirmPasswordError(): string | null {
    const ctrl = this.inviteForm.controls.confirmPassword;
    if (!ctrl.touched && !ctrl.dirty) {
      return null;
    }
    if (ctrl.hasError('required')) {
      return this.transloco.translate('auth.validation.confirmPasswordRequired');
    }
    if (this.inviteForm.hasError('passwordMismatch')) {
      return this.transloco.translate('auth.validation.passwordMismatch');
    }
    return null;
  }

  async submitInvite(): Promise<void> {
    this.inviteForm.markAllAsTouched();
    if (this.inviteForm.invalid || this.submitting()) {
      return;
    }

    this.submitting.set(true);
    this.errorMessage.set(null);

    const { token, fullName, password } = this.inviteForm.getRawValue();
    try {
      const response = await firstValueFrom(
        this.authApi.staffAcceptInvite({
          token: token.trim(),
          password,
          fullName: fullName.trim() || null,
        }),
      );

      this.enrollment.set(response);
      this.inviteForm.reset();
      this.passwordDraft.set('');
      await this.generateQrCode(response.otpAuthUri);
    } catch (err: unknown) {
      if (isAppHttpError(err)) {
        this.errorMessage.set(err.message);
      } else {
        this.errorMessage.set(this.transloco.translate('common.errorGeneric'));
      }
    } finally {
      this.submitting.set(false);
    }
  }

  protected async copyManualKey(): Promise<void> {
    const key = this.enrollment()?.manualEntryKey;
    if (!key || !this.isBrowser) {
      return;
    }
    const ok = await this.copyText(key);
    if (ok) {
      this.copiedSecret.set(true);
      this.toast.success(this.transloco.translate('auth.invite.secretCopied'));
      setTimeout(() => this.copiedSecret.set(false), 2400);
    }
  }

  protected async copyRecoveryCodes(): Promise<void> {
    const codes = this.enrollment()?.recoveryCodes;
    if (!codes?.length || !this.isBrowser) {
      return;
    }
    const ok = await this.copyText(codes.join('\n'));
    if (ok) {
      this.copiedCodes.set(true);
      this.toast.success(this.transloco.translate('auth.invite.codesCopied'));
      setTimeout(() => this.copiedCodes.set(false), 2400);
    }
  }

  protected downloadRecoveryCodes(): void {
    const data = this.enrollment();
    if (!data || !this.isBrowser) {
      return;
    }

    const lines = [
      'Wejdan Art Gallery — Staff Recovery Codes',
      `Account: ${data.email}`,
      'Store these one-time recovery codes in a secure password manager.',
      '',
      ...data.recoveryCodes,
      '',
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'wejdan-staff-recovery-codes.txt';
    link.click();
    URL.revokeObjectURL(url);
  }

  protected async proceedToStaffSignIn(): Promise<void> {
    const email = this.enrollment()?.email;
    await this.router.navigate(this.language.link('staff', 'sign-in'), {
      queryParams: email ? { email } : undefined,
      replaceUrl: true,
    });
  }

  private async generateQrCode(otpAuthUri: string): Promise<void> {
    if (!this.isBrowser) {
      return;
    }

    this.qrLoading.set(true);
    try {
      const { renderSVG } = await import('uqr');
      const svg = renderSVG(otpAuthUri, {
        ecc: 'M',
        border: 2,
        pixelSize: 6,
        blackColor: '#1c1b19',
        whiteColor: '#ffffff',
      });
      this.qrDataUrl.set(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
    } catch {
      this.qrDataUrl.set(null);
    } finally {
      this.qrLoading.set(false);
    }
  }

  private async copyText(text: string): Promise<boolean> {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }
}
