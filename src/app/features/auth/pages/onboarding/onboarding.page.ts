import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AlertCircle, CheckCircle2, LucideAngularModule, MapPin, UserCheck } from 'lucide-angular';
import { firstValueFrom } from 'rxjs';
import { RoleNames } from '../../../../core/api';
import { AuthStore } from '../../../../core/auth';
import { isAppHttpError } from '../../../../core/error-handling';
import { LanguageService, isSupportedLanguage } from '../../../../core/i18n';
import { BdiDirective } from '../../../../shared/directives';
import {
  BrandLogoComponent,
  ToastService,
  UiButtonComponent,
  UiErrorStateComponent,
  UiFieldComponent,
  UiInputComponent,
  UiPhoneInputComponent,
  UiSelectComponent,
  UiSelectOption,
  UiSkeletonComponent,
} from '../../../../shared/ui';
import {
  convertArabicDigitsToWestern,
  egyptianPhoneValidator,
} from '../../../../shared/validators';
import { AddressDto, GovernorateDto, ProfileApiService } from '../../../account/data';
import { isSafeReturnUrl, resolvePostLoginDestination } from '../../data';

/**
 * Customer Onboarding screen (`/:lang/onboarding`, FR-AUTH-02, BR-01, BR-03).
 * Collects mandatory collector profile (Full Name, Egyptian Mobile, Preferred Language)
 * and first default shipping address across Egypt's 27 governorates, refreshes `AuthStore.loadMe()`,
 * and redirects seamlessly to the validated `returnUrl` or `/:lang/store`.
 */
@Component({
  selector: 'app-onboarding-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    LucideAngularModule,
    BdiDirective,
    BrandLogoComponent,
    UiButtonComponent,
    UiErrorStateComponent,
    UiFieldComponent,
    UiInputComponent,
    UiPhoneInputComponent,
    UiSelectComponent,
    UiSkeletonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './onboarding.page.html',
  styleUrl: './onboarding.page.css',
})
export class OnboardingPageComponent {
  protected readonly language = inject(LanguageService);
  private readonly fb = inject(FormBuilder);
  private readonly authStore = inject(AuthStore);
  private readonly profileApi = inject(ProfileApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  protected readonly UserCheckIcon = UserCheck;
  protected readonly MapPinIcon = MapPin;
  protected readonly AlertIcon = AlertCircle;
  protected readonly CheckIcon = CheckCircle2;

  protected readonly user = this.authStore.user;
  protected readonly governorates = signal<readonly GovernorateDto[]>([]);
  protected readonly loadingInitial = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly submitting = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly serverPhoneError = signal<string | null>(null);

  private existingDefaultAddress: AddressDto | null = null;
  private redirectedAway = false;

  protected readonly languageOptions = computed<readonly UiSelectOption[]>(() => [
    { value: 'en', label: 'English' },
    { value: 'ar', label: 'العربية' },
  ]);

  protected readonly governorateOptions = computed<readonly UiSelectOption[]>(() => {
    const isAr = this.language.isRtl();
    return this.governorates().map((gov) => ({
      value: gov.id,
      label: isAr ? gov.nameAr : gov.nameEn,
    }));
  });

  protected readonly onboardingForm = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150)]],
    phone: ['', [Validators.required, egyptianPhoneValidator()]],
    preferredLanguage: ['en', [Validators.required]],
    governorateId: ['', [Validators.required]],
    city: ['', [Validators.required, Validators.maxLength(100)]],
    street: ['', [Validators.required, Validators.maxLength(250)]],
    building: ['', [Validators.required, Validators.maxLength(100)]],
    floor: ['', [Validators.maxLength(50)]],
    apartment: ['', [Validators.maxLength(50)]],
    landmark: ['', [Validators.maxLength(250)]],
  });

  constructor() {
    this.onboardingForm.controls.phone.valueChanges.subscribe(() => {
      if (this.serverPhoneError()) {
        this.serverPhoneError.set(null);
      }
    });

    effect(() => {
      if (!this.isBrowser) {
        return;
      }
      const current = this.authStore.user();
      if (current && current.profileCompleted && !this.submitting() && !this.redirectedAway) {
        this.redirectedAway = true;
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
        const destination = resolvePostLoginDestination(
          RoleNames.Customer,
          this.language.lang(),
          returnUrl,
        );
        void this.router.navigateByUrl(destination, { replaceUrl: true });
      }
    });

    if (this.isBrowser) {
      void this.bootstrapOnboarding();
    }
  }

  protected async retryLoad(): Promise<void> {
    await this.bootstrapOnboarding();
  }

  protected getFullNameError(): string | null {
    const ctrl = this.onboardingForm.controls.fullName;
    if (!ctrl.touched && !ctrl.dirty) {
      return null;
    }
    if (ctrl.hasError('required')) {
      return this.transloco.translate('auth.validation.fullNameRequired');
    }
    if (ctrl.hasError('minlength') || ctrl.hasError('maxlength')) {
      return this.transloco.translate('errors.FULL_NAME_INVALID');
    }
    return null;
  }

  protected getPhoneError(): string | null {
    if (this.serverPhoneError()) {
      return this.serverPhoneError();
    }
    const ctrl = this.onboardingForm.controls.phone;
    if (!ctrl.touched && !ctrl.dirty) {
      return null;
    }
    if (ctrl.hasError('required')) {
      return this.transloco.translate('errors.PHONE_REQUIRED');
    }
    const phoneErr = ctrl.getError('egyptianPhone') as { code?: string } | null;
    if (phoneErr?.code) {
      return this.transloco.translate(`errors.${phoneErr.code}`);
    }
    return null;
  }

  protected getRequiredFieldError(
    field: 'governorateId' | 'city' | 'street' | 'building',
  ): string | null {
    const ctrl = this.onboardingForm.controls[field];
    if (!ctrl.touched && !ctrl.dirty) {
      return null;
    }
    if (ctrl.hasError('required')) {
      return this.transloco.translate(`auth.validation.${field}Required`);
    }
    if (ctrl.hasError('maxlength')) {
      return this.transloco.translate('errors.VALIDATION_ERROR');
    }
    return null;
  }

  async submitOnboarding(): Promise<void> {
    this.onboardingForm.markAllAsTouched();
    if (this.onboardingForm.invalid || this.submitting()) {
      return;
    }

    this.submitting.set(true);
    this.formError.set(null);
    this.serverPhoneError.set(null);

    const raw = this.onboardingForm.getRawValue();
    const normalizedPhone = convertArabicDigitsToWestern(raw.phone.trim());
    const preferredLang = isSupportedLanguage(raw.preferredLanguage)
      ? raw.preferredLanguage
      : this.language.lang();

    try {
      // Step 1: Update profile (validates BR-01 phone, BR-02 uniqueness, BR-04/06 blacklist)
      await firstValueFrom(
        this.profileApi.updateProfile({
          fullName: raw.fullName.trim(),
          phone: normalizedPhone,
          preferredLanguage: preferredLang,
        }),
      );

      // Step 2: Create or update the customer's default Egyptian delivery address
      const addressPayload = {
        governorateId: raw.governorateId,
        city: raw.city.trim(),
        street: raw.street.trim(),
        building: raw.building.trim(),
        floor: raw.floor.trim() || null,
        apartment: raw.apartment.trim() || null,
        landmark: raw.landmark.trim() || null,
        isDefault: true,
      };

      if (this.existingDefaultAddress) {
        await firstValueFrom(
          this.profileApi.updateAddress(this.existingDefaultAddress.id, addressPayload),
        );
      } else {
        await firstValueFrom(this.profileApi.createAddress(addressPayload));
      }

      // Step 3: Refresh authoritative session state so `profileCompleted` becomes `true`
      await this.authStore.loadMe(true);
      this.redirectedAway = true;

      const rawReturnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
      const hasSafeReturn = isSafeReturnUrl(rawReturnUrl);
      const targetLang = hasSafeReturn ? this.language.lang() : preferredLang;

      if (!hasSafeReturn && preferredLang !== this.language.lang()) {
        this.language.applyLanguage(preferredLang, true);
      }

      this.toast.success(this.transloco.translate('auth.onboarding.toastCompleted'));
      const destination = resolvePostLoginDestination(RoleNames.Customer, targetLang, rawReturnUrl);
      await this.router.navigateByUrl(destination, { replaceUrl: true });
    } catch (err: unknown) {
      if (isAppHttpError(err)) {
        if (
          err.code === 'PHONE_ALREADY_IN_USE' ||
          err.code === 'PHONE_INVALID_FORMAT' ||
          err.code === 'PHONE_CONTAINS_SPACES' ||
          err.code === 'PHONE_COUNTRY_CODE_NOT_ALLOWED' ||
          err.code === 'PHONE_REQUIRED'
        ) {
          this.serverPhoneError.set(err.message);
        } else {
          this.formError.set(err.message);
        }
      } else {
        this.formError.set(this.transloco.translate('common.errorGeneric'));
      }
    } finally {
      this.submitting.set(false);
    }
  }

  private async bootstrapOnboarding(): Promise<void> {
    this.loadingInitial.set(true);
    this.loadError.set(null);

    try {
      const user = await this.authStore.ensureInitialized();
      if (user) {
        this.onboardingForm.patchValue({
          fullName: user.fullName || '',
          phone: user.phone ?? '',
          preferredLanguage: isSupportedLanguage(user.preferredLanguage)
            ? user.preferredLanguage
            : this.language.lang(),
        });
      }

      const [govs, existingAddresses] = await Promise.all([
        firstValueFrom(this.profileApi.getGovernorates()),
        firstValueFrom(this.profileApi.listAddresses()).catch(() => [] as readonly AddressDto[]),
      ]);

      this.governorates.set(govs);

      const firstAddress = existingAddresses.find((a) => a.isDefault) ?? existingAddresses[0];
      if (firstAddress) {
        this.existingDefaultAddress = firstAddress;
        this.onboardingForm.patchValue({
          governorateId: firstAddress.governorateId,
          city: firstAddress.city,
          street: firstAddress.street,
          building: firstAddress.building,
          floor: firstAddress.floor ?? '',
          apartment: firstAddress.apartment ?? '',
          landmark: firstAddress.landmark ?? '',
        });
      }
    } catch (err: unknown) {
      this.loadError.set(
        isAppHttpError(err) ? err.message : this.transloco.translate('common.errorGeneric'),
      );
    } finally {
      this.loadingInitial.set(false);
    }
  }
}
