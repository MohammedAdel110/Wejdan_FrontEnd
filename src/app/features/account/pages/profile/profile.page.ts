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
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AlertCircle,
  CheckCircle2,
  LogOut,
  LucideAngularModule,
  MapPin,
  Pencil,
  Plus,
  Shield,
  Star,
  Trash2,
  User,
} from 'lucide-angular';
import { LanguageService, isSupportedLanguage } from '../../../../core/i18n';
import { BdiDirective } from '../../../../shared/directives';
import {
  UiBadgeComponent,
  UiButtonComponent,
  UiCheckboxComponent,
  UiEmptyStateComponent,
  UiErrorStateComponent,
  UiFieldComponent,
  UiInputComponent,
  UiModalComponent,
  UiPhoneInputComponent,
  UiSelectComponent,
  UiSelectOption,
  UiSkeletonComponent,
} from '../../../../shared/ui';
import {
  convertArabicDigitsToWestern,
  egyptianPhoneValidator,
} from '../../../../shared/validators';
import { AddressDto, ProfileStore } from '../../data';

/**
 * Collector Account Profile, Multiple Addresses Manager, and Session Security (`/:lang/account/profile`).
 * Covers FR-AUTH-05 (logout / logout-all) and FR-AUTH-06 (profile + multiple Egyptian addresses).
 */
@Component({
  selector: 'app-profile-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    LucideAngularModule,
    BdiDirective,
    UiBadgeComponent,
    UiButtonComponent,
    UiCheckboxComponent,
    UiEmptyStateComponent,
    UiErrorStateComponent,
    UiFieldComponent,
    UiInputComponent,
    UiModalComponent,
    UiPhoneInputComponent,
    UiSelectComponent,
    UiSkeletonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './profile.page.html',
  styleUrl: './profile.page.css',
})
export class ProfilePageComponent {
  protected readonly store = inject(ProfileStore);
  protected readonly language = inject(LanguageService);
  private readonly fb = inject(FormBuilder);
  private readonly transloco = inject(TranslocoService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  protected readonly UserIcon = User;
  protected readonly MapPinIcon = MapPin;
  protected readonly ShieldIcon = Shield;
  protected readonly CheckIcon = CheckCircle2;
  protected readonly AlertIcon = AlertCircle;
  protected readonly PlusIcon = Plus;
  protected readonly EditIcon = Pencil;
  protected readonly DeleteIcon = Trash2;
  protected readonly StarIcon = Star;
  protected readonly LogoutIcon = LogOut;

  protected readonly profileError = signal<string | null>(null);
  protected readonly serverPhoneError = signal<string | null>(null);
  protected readonly addressModalOpen = signal(false);
  protected readonly editingAddress = signal<AddressDto | null>(null);
  protected readonly addressModalError = signal<string | null>(null);

  protected readonly languageOptions = computed<readonly UiSelectOption[]>(() => [
    { value: 'en', label: 'English' },
    { value: 'ar', label: 'العربية' },
  ]);

  protected readonly governorateOptions = computed<readonly UiSelectOption[]>(() => {
    const isAr = this.language.isRtl();
    return this.store.governorates().map((gov) => ({
      value: gov.id,
      label: isAr ? gov.nameAr : gov.nameEn,
    }));
  });

  protected readonly profileForm = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150)]],
    phone: ['', [Validators.required, egyptianPhoneValidator()]],
    preferredLanguage: ['en', [Validators.required]],
  });

  protected readonly addressForm = this.fb.nonNullable.group({
    governorateId: ['', [Validators.required]],
    city: ['', [Validators.required, Validators.maxLength(100)]],
    street: ['', [Validators.required, Validators.maxLength(250)]],
    building: ['', [Validators.required, Validators.maxLength(100)]],
    floor: ['', [Validators.maxLength(50)]],
    apartment: ['', [Validators.maxLength(50)]],
    landmark: ['', [Validators.maxLength(250)]],
    isDefault: [false],
  });

  private initializedProfileUserId: string | null = null;

  constructor() {
    this.profileForm.controls.phone.valueChanges.subscribe(() => {
      if (this.serverPhoneError()) {
        this.serverPhoneError.set(null);
      }
    });

    effect(() => {
      const user = this.store.user();
      if (user && this.initializedProfileUserId !== user.id) {
        this.initializedProfileUserId = user.id;
        this.profileForm.reset({
          fullName: user.fullName || '',
          phone: user.phone ?? '',
          preferredLanguage: isSupportedLanguage(user.preferredLanguage)
            ? user.preferredLanguage
            : this.language.lang(),
        });
      }
    });

    if (this.isBrowser) {
      void this.store.loadInitialData();
    }
  }

  protected getGovernorateLabel(address: AddressDto): string {
    if (this.language.isRtl()) {
      return address.governorateNameAr || address.governorateNameEn;
    }
    return address.governorateNameEn || address.governorateNameAr;
  }

  protected getFullNameError(): string | null {
    const ctrl = this.profileForm.controls.fullName;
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
    const ctrl = this.profileForm.controls.phone;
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

  protected getAddressFieldError(
    field: 'governorateId' | 'city' | 'street' | 'building',
  ): string | null {
    const ctrl = this.addressForm.controls[field];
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

  protected async saveProfile(): Promise<void> {
    this.profileForm.markAllAsTouched();
    if (this.profileForm.invalid || this.store.savingProfile()) {
      return;
    }

    this.profileError.set(null);
    this.serverPhoneError.set(null);

    const raw = this.profileForm.getRawValue();
    const result = await this.store.updateProfile({
      fullName: raw.fullName.trim(),
      phone: convertArabicDigitsToWestern(raw.phone.trim()),
      preferredLanguage: raw.preferredLanguage,
    });

    if (result.ok) {
      this.profileForm.markAsPristine();
      return;
    }

    const err = result.error;
    if (
      err &&
      (err.code === 'PHONE_ALREADY_IN_USE' ||
        err.code === 'PHONE_INVALID_FORMAT' ||
        err.code === 'PHONE_CONTAINS_SPACES' ||
        err.code === 'PHONE_COUNTRY_CODE_NOT_ALLOWED' ||
        err.code === 'PHONE_REQUIRED')
    ) {
      this.serverPhoneError.set(err.message);
    } else {
      this.profileError.set(err?.message ?? this.transloco.translate('common.errorGeneric'));
    }
  }

  protected openCreateAddressModal(): void {
    this.editingAddress.set(null);
    this.addressModalError.set(null);
    this.addressForm.reset({
      governorateId: '',
      city: '',
      street: '',
      building: '',
      floor: '',
      apartment: '',
      landmark: '',
      isDefault: this.store.addresses().length === 0,
    });
    this.addressModalOpen.set(true);
    void this.store.loadGovernorates();
  }

  protected openEditAddressModal(address: AddressDto): void {
    this.editingAddress.set(address);
    this.addressModalError.set(null);
    this.addressForm.reset({
      governorateId: address.governorateId,
      city: address.city,
      street: address.street,
      building: address.building,
      floor: address.floor ?? '',
      apartment: address.apartment ?? '',
      landmark: address.landmark ?? '',
      isDefault: address.isDefault,
    });
    this.addressModalOpen.set(true);
    void this.store.loadGovernorates();
  }

  protected closeAddressModal(): void {
    this.addressModalOpen.set(false);
    this.addressModalError.set(null);
  }

  protected async saveAddress(): Promise<void> {
    this.addressForm.markAllAsTouched();
    if (this.addressForm.invalid || this.store.savingAddress()) {
      return;
    }

    this.addressModalError.set(null);
    const raw = this.addressForm.getRawValue();
    const payload = {
      governorateId: raw.governorateId,
      city: raw.city.trim(),
      street: raw.street.trim(),
      building: raw.building.trim(),
      floor: raw.floor.trim() || null,
      apartment: raw.apartment.trim() || null,
      landmark: raw.landmark.trim() || null,
      isDefault: raw.isDefault,
    };

    const editing = this.editingAddress();
    const result = editing
      ? await this.store.updateAddress(editing.id, payload)
      : await this.store.createAddress(payload);

    if (result.ok) {
      this.closeAddressModal();
    } else {
      this.addressModalError.set(
        result.error?.message ?? this.transloco.translate('common.errorGeneric'),
      );
    }
  }
}
