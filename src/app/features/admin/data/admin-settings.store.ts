import { Injectable, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import {
  type AppHttpError,
  ErrorTranslationService,
  isAppHttpError,
} from '../../../core/error-handling';
import { ToastService } from '../../../shared/ui';
import type {
  CodSettingsDto,
  StoreProfileSettingsDto,
  UpdateCodSettingsRequest,
  UpdateStoreProfileSettingsRequest,
} from './admin-catalog.models';
import type { AdminMutationResult } from './admin-orders.store';
import { AdminSettingsApiService } from './admin-settings-api.service';

/**
 * Signal-based store for Store Admin Studio Settings (`GET/PUT /api/v1/admin/settings`)
 * and Global COD Policy (`GET/PUT /api/v1/admin/cod-settings` — `FR-SET-01`).
 */
@Injectable({ providedIn: 'root' })
export class AdminSettingsStore {
  private readonly api = inject(AdminSettingsApiService);
  private readonly errorTranslator = inject(ErrorTranslationService);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);

  private readonly _profile = signal<StoreProfileSettingsDto | null>(null);
  private readonly _codSettings = signal<CodSettingsDto | null>(null);
  private readonly _loading = signal(false);
  private readonly _error = signal<AppHttpError | null>(null);
  private readonly _saving = signal(false);

  readonly profile = this._profile.asReadonly();
  readonly codSettings = this._codSettings.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();
  readonly saving = this._saving.asReadonly();

  async load(): Promise<void> {
    this._loading.set(true);
    this._error.set(null);
    try {
      const [profile, cod] = await Promise.all([
        firstValueFrom(this.api.getProfileSettings()),
        firstValueFrom(this.api.getCodSettings()),
      ]);
      this._profile.set(profile);
      this._codSettings.set(cod);
      this._error.set(null);
    } catch (err: unknown) {
      this._error.set(this.toAppError(err));
    } finally {
      this._loading.set(false);
    }
  }

  async saveAll(
    profileRequest: UpdateStoreProfileSettingsRequest,
    codRequest: UpdateCodSettingsRequest,
  ): Promise<AdminMutationResult> {
    if (this._saving()) {
      return { ok: false };
    }
    this._saving.set(true);
    try {
      const [savedProfile, savedCod] = await Promise.all([
        firstValueFrom(this.api.updateProfileSettings(profileRequest)),
        firstValueFrom(this.api.updateCodSettings(codRequest)),
      ]);
      this._profile.set(savedProfile);
      this._codSettings.set(savedCod);
      this.toast.success(this.transloco.translate('admin.settings.savedToast'));
      return { ok: true };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      this.toast.error(message);
      return { ok: false, errorMessage: message };
    } finally {
      this._saving.set(false);
    }
  }

  private toAppError(err: unknown): AppHttpError {
    if (isAppHttpError(err)) {
      return err;
    }
    return {
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Unable to communicate with the gallery server.',
      fieldErrors: {},
      extensions: {},
    };
  }
}
