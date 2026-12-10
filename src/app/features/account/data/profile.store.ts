import { Injectable, computed, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { AuthStore } from '../../../core/auth';
import { AppHttpError, isAppHttpError } from '../../../core/error-handling';
import { LanguageService, isSupportedLanguage } from '../../../core/i18n';
import { ConfirmDialogService, ToastService } from '../../../shared/ui';
import { AuthSessionService } from '../../auth/data';
import type {
  AddressDto,
  AddressRequest,
  GovernorateDto,
  UpdateProfileRequest,
} from './profile-api.models';
import { ProfileApiService } from './profile-api.service';

export interface ProfileMutationResult<T = void> {
  readonly ok: boolean;
  readonly data?: T;
  readonly error?: AppHttpError;
}

/**
 * Signal-based collector account store powering `/account/profile` (FR-AUTH-05 & FR-AUTH-06).
 * Manages personal profile updates, multi-address CRUD, default address toggling,
 * governorates lookup, and current/all-device session sign-out.
 */
@Injectable({ providedIn: 'root' })
export class ProfileStore {
  private readonly profileApi = inject(ProfileApiService);
  private readonly authStore = inject(AuthStore);
  private readonly authSession = inject(AuthSessionService);
  private readonly language = inject(LanguageService);
  private readonly toast = inject(ToastService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly transloco = inject(TranslocoService);

  private readonly _addresses = signal<readonly AddressDto[]>([]);
  private readonly _governorates = signal<readonly GovernorateDto[]>([]);
  private readonly _loadingAddresses = signal(false);
  private readonly _loadingGovernorates = signal(false);
  private readonly _savingProfile = signal(false);
  private readonly _savingAddress = signal(false);
  private readonly _deletingAddressId = signal<string | null>(null);
  private readonly _settingDefaultId = signal<string | null>(null);
  private readonly _signingOut = signal(false);
  private readonly _addressesError = signal<AppHttpError | null>(null);
  private readonly _governoratesError = signal<AppHttpError | null>(null);

  readonly user = this.authStore.user;
  readonly addresses = this._addresses.asReadonly();
  readonly governorates = this._governorates.asReadonly();
  readonly loadingAddresses = this._loadingAddresses.asReadonly();
  readonly loadingGovernorates = this._loadingGovernorates.asReadonly();
  readonly savingProfile = this._savingProfile.asReadonly();
  readonly savingAddress = this._savingAddress.asReadonly();
  readonly deletingAddressId = this._deletingAddressId.asReadonly();
  readonly settingDefaultId = this._settingDefaultId.asReadonly();
  readonly signingOut = this._signingOut.asReadonly();
  readonly addressesError = this._addressesError.asReadonly();
  readonly governoratesError = this._governoratesError.asReadonly();

  readonly sortedAddresses = computed(() => {
    const items = [...this._addresses()];
    return items.sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
  });

  async loadInitialData(): Promise<void> {
    await Promise.all([this.loadAddresses(), this.loadGovernorates()]);
  }

  async loadAddresses(): Promise<void> {
    this._loadingAddresses.set(true);
    this._addressesError.set(null);
    try {
      const list = await firstValueFrom(this.profileApi.listAddresses());
      this._addresses.set(list);
    } catch (err: unknown) {
      this._addressesError.set(this.toAppError(err));
    } finally {
      this._loadingAddresses.set(false);
    }
  }

  async loadGovernorates(): Promise<void> {
    if (this._governorates().length > 0 && !this._governoratesError()) {
      return;
    }

    this._loadingGovernorates.set(true);
    this._governoratesError.set(null);
    try {
      const list = await firstValueFrom(this.profileApi.getGovernorates());
      this._governorates.set(list);
    } catch (err: unknown) {
      this._governoratesError.set(this.toAppError(err));
    } finally {
      this._loadingGovernorates.set(false);
    }
  }

  async updateProfile(request: UpdateProfileRequest): Promise<ProfileMutationResult> {
    this._savingProfile.set(true);
    try {
      const updatedUser = await firstValueFrom(this.profileApi.updateProfile(request));
      this.authStore.setAuthenticatedUser(updatedUser);

      if (
        isSupportedLanguage(updatedUser.preferredLanguage) &&
        updatedUser.preferredLanguage !== this.language.lang()
      ) {
        await this.language.switchLanguage(updatedUser.preferredLanguage);
      }

      this.toast.success(this.transloco.translate('account.profile.toastSaved'));
      return { ok: true };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      return { ok: false, error: appErr };
    } finally {
      this._savingProfile.set(false);
    }
  }

  async createAddress(request: AddressRequest): Promise<ProfileMutationResult<AddressDto>> {
    this._savingAddress.set(true);
    try {
      const created = await firstValueFrom(this.profileApi.createAddress(request));
      await this.loadAddresses();
      await this.authStore.loadMe(true);
      this.toast.success(this.transloco.translate('account.addresses.toastCreated'));
      return { ok: true, data: created };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      return { ok: false, error: appErr };
    } finally {
      this._savingAddress.set(false);
    }
  }

  async updateAddress(
    id: string,
    request: AddressRequest,
  ): Promise<ProfileMutationResult<AddressDto>> {
    this._savingAddress.set(true);
    try {
      const updated = await firstValueFrom(this.profileApi.updateAddress(id, request));
      await this.loadAddresses();
      this.toast.success(this.transloco.translate('account.addresses.toastUpdated'));
      return { ok: true, data: updated };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      return { ok: false, error: appErr };
    } finally {
      this._savingAddress.set(false);
    }
  }

  async setDefaultAddress(address: AddressDto): Promise<boolean> {
    if (address.isDefault) {
      return true;
    }

    this._settingDefaultId.set(address.id);
    try {
      await firstValueFrom(
        this.profileApi.updateAddress(address.id, {
          governorateId: address.governorateId,
          city: address.city,
          street: address.street,
          building: address.building,
          floor: address.floor,
          apartment: address.apartment,
          landmark: address.landmark,
          isDefault: true,
        }),
      );
      await this.loadAddresses();
      this.toast.success(this.transloco.translate('account.addresses.toastDefaultUpdated'));
      return true;
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      this.toast.error(appErr.message);
      return false;
    } finally {
      this._settingDefaultId.set(null);
    }
  }

  async deleteAddress(address: AddressDto): Promise<boolean> {
    const confirmed = await this.confirmDialog.confirm({
      eyebrow: this.transloco.translate('account.addresses.deleteConfirmEyebrow'),
      title: this.transloco.translate('account.addresses.deleteConfirmTitle'),
      message: this.transloco.translate('account.addresses.deleteConfirmMessage', {
        city: address.city,
        street: address.street,
      }),
      confirmLabel: this.transloco.translate('account.addresses.deleteConfirmAction'),
      cancelLabel: this.transloco.translate('ui.confirm.cancel'),
      variant: 'danger',
    });

    if (!confirmed) {
      return false;
    }

    this._deletingAddressId.set(address.id);
    try {
      await firstValueFrom(this.profileApi.deleteAddress(address.id));
      await this.loadAddresses();
      await this.authStore.loadMe(true);
      this.toast.success(this.transloco.translate('account.addresses.toastDeleted'));
      return true;
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      this.toast.error(appErr.message);
      return false;
    } finally {
      this._deletingAddressId.set(null);
    }
  }

  async signOutCurrentDevice(): Promise<void> {
    this._signingOut.set(true);
    try {
      this._addresses.set([]);
      await this.authSession.signOut(false);
    } finally {
      this._signingOut.set(false);
    }
  }

  async signOutAllDevices(): Promise<void> {
    const confirmed = await this.confirmDialog.confirm({
      eyebrow: this.transloco.translate('account.security.logoutAllConfirmEyebrow'),
      title: this.transloco.translate('account.security.logoutAllConfirmTitle'),
      message: this.transloco.translate('account.security.logoutAllConfirmMessage'),
      confirmLabel: this.transloco.translate('account.security.logoutAllConfirmAction'),
      cancelLabel: this.transloco.translate('ui.confirm.cancel'),
      variant: 'danger',
    });

    if (!confirmed) {
      return;
    }

    this._signingOut.set(true);
    try {
      this._addresses.set([]);
      await this.authSession.signOut(true);
    } finally {
      this._signingOut.set(false);
    }
  }

  private toAppError(err: unknown): AppHttpError {
    if (isAppHttpError(err)) {
      return err;
    }
    return {
      status: 0,
      code: 'INTERNAL_SERVER_ERROR',
      message: this.transloco.translate('common.errorGeneric'),
      fieldErrors: {},
      extensions: {},
    };
  }
}
