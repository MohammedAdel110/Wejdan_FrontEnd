import { Injectable, computed, inject, signal } from '@angular/core';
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
  GovernorateDto,
  UpdateShippingRateRequest,
} from './admin-catalog.models';
import type { AdminMutationResult } from './admin-orders.store';
import { AdminShippingApiService } from './admin-shipping-api.service';

export interface ShippingRowDraft {
  readonly fee: number;
  readonly estimatedDays: number;
  readonly isDeliveryEnabled: boolean;
  readonly isCodEnabled: boolean;
}

/**
 * Signal-based store for the 27 Egyptian Governorates Shipping & COD Matrix (`FR-SHP-01`).
 */
@Injectable({ providedIn: 'root' })
export class AdminShippingStore {
  private readonly api = inject(AdminShippingApiService);
  private readonly errorTranslator = inject(ErrorTranslationService);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);

  private readonly _rates = signal<readonly GovernorateDto[]>([]);
  private readonly _codSettings = signal<CodSettingsDto>({
    isCodGloballyEnabled: true,
    codCeilingEgp: 15000,
  });
  private readonly _drafts = signal<Readonly<Record<string, ShippingRowDraft>>>({});
  private readonly _loading = signal(false);
  private readonly _error = signal<AppHttpError | null>(null);
  private readonly _initialized = signal(false);
  private readonly _savingIds = signal<readonly string[]>([]);
  private readonly _savingAll = signal(false);

  readonly rates = this._rates.asReadonly();
  readonly codSettings = this._codSettings.asReadonly();
  readonly drafts = this._drafts.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();
  readonly initialized = this._initialized.asReadonly();
  readonly savingIds = this._savingIds.asReadonly();
  readonly savingAll = this._savingAll.asReadonly();

  readonly dirtyIds = computed<readonly string[]>(() => {
    const currentDrafts = this._drafts();
    return this._rates()
      .filter((gov) => {
        const draft = currentDrafts[gov.id];
        if (!draft) {
          return false;
        }
        return (
          draft.fee !== gov.shippingFee ||
          draft.estimatedDays !== gov.estimatedDays ||
          draft.isDeliveryEnabled !== gov.isDeliveryEnabled ||
          draft.isCodEnabled !== gov.isCodEnabled
        );
      })
      .map((g) => g.id);
  });

  readonly dirtyCount = computed(() => this.dirtyIds().length);

  async load(): Promise<void> {
    this._loading.set(true);
    this._error.set(null);
    try {
      const config = await firstValueFrom(this.api.getShippingConfig());
      this._codSettings.set(config.codSettings);
      this._rates.set(config.rates);
      const nextDrafts: Record<string, ShippingRowDraft> = {};
      for (const gov of config.rates) {
        nextDrafts[gov.id] = {
          fee: gov.shippingFee,
          estimatedDays: gov.estimatedDays,
          isDeliveryEnabled: gov.isDeliveryEnabled,
          isCodEnabled: gov.isCodEnabled,
        };
      }
      this._drafts.set(nextDrafts);
      this._initialized.set(true);
      this._error.set(null);
    } catch (err: unknown) {
      this._error.set(this.toAppError(err));
    } finally {
      this._loading.set(false);
    }
  }

  updateDraft(governorateId: string, patch: Partial<ShippingRowDraft>): void {
    this._drafts.update((map) => {
      const existing = map[governorateId];
      if (!existing) {
        return map;
      }
      return {
        ...map,
        [governorateId]: { ...existing, ...patch },
      };
    });
  }

  resetDraft(governorateId: string): void {
    const gov = this._rates().find((r) => r.id === governorateId);
    if (!gov) {
      return;
    }
    this._drafts.update((map) => ({
      ...map,
      [governorateId]: {
        fee: gov.shippingFee,
        estimatedDays: gov.estimatedDays,
        isDeliveryEnabled: gov.isDeliveryEnabled,
        isCodEnabled: gov.isCodEnabled,
      },
    }));
  }

  resetAllDrafts(): void {
    const nextDrafts: Record<string, ShippingRowDraft> = {};
    for (const gov of this._rates()) {
      nextDrafts[gov.id] = {
        fee: gov.shippingFee,
        estimatedDays: gov.estimatedDays,
        isDeliveryEnabled: gov.isDeliveryEnabled,
        isCodEnabled: gov.isCodEnabled,
      };
    }
    this._drafts.set(nextDrafts);
  }

  isDraftValid(governorateId: string): boolean {
    const draft = this._drafts()[governorateId];
    if (!draft) {
      return false;
    }
    return (
      Number.isFinite(draft.fee) &&
      draft.fee >= 0 &&
      draft.fee <= 100000 &&
      Number.isInteger(draft.estimatedDays) &&
      draft.estimatedDays >= 1 &&
      draft.estimatedDays <= 60
    );
  }

  async saveRow(
    governorateId: string,
    options?: { readonly silentToast?: boolean },
  ): Promise<AdminMutationResult> {
    const draft = this._drafts()[governorateId];
    if (!draft || !this.isDraftValid(governorateId)) {
      const msg = this.transloco.translate('admin.shipping.invalidRowError');
      if (!options?.silentToast) {
        this.toast.error(msg);
      }
      return { ok: false, errorMessage: msg };
    }

    if (this._savingIds().includes(governorateId)) {
      return { ok: false };
    }

    this._savingIds.update((ids) => [...ids, governorateId]);
    try {
      const payload: UpdateShippingRateRequest = {
        fee: draft.fee,
        estimatedDays: draft.estimatedDays,
        isDeliveryEnabled: draft.isDeliveryEnabled,
        isCodEnabled: draft.isCodEnabled,
      };
      const updated = await firstValueFrom(this.api.updateShippingRate(governorateId, payload));
      this._rates.update((list) => list.map((g) => (g.id === updated.id ? updated : g)));
      this._drafts.update((map) => ({
        ...map,
        [updated.id]: {
          fee: updated.shippingFee,
          estimatedDays: updated.estimatedDays,
          isDeliveryEnabled: updated.isDeliveryEnabled,
          isCodEnabled: updated.isCodEnabled,
        },
      }));
      if (!options?.silentToast) {
        this.toast.success(this.transloco.translate('admin.shipping.rowSavedToast'));
      }
      return { ok: true };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      if (!options?.silentToast) {
        this.toast.error(message);
      }
      return { ok: false, errorMessage: message };
    } finally {
      this._savingIds.update((ids) => ids.filter((id) => id !== governorateId));
    }
  }

  async saveAllDirty(): Promise<AdminMutationResult> {
    const ids = [...this.dirtyIds()];
    if (ids.length === 0 || this._savingAll()) {
      return { ok: true };
    }

    const invalid = ids.find((id) => !this.isDraftValid(id));
    if (invalid) {
      const msg = this.transloco.translate('admin.shipping.invalidRowError');
      this.toast.error(msg);
      return { ok: false, errorMessage: msg };
    }

    this._savingAll.set(true);
    let savedCount = 0;
    let firstError: string | undefined;

    try {
      for (const id of ids) {
        const res = await this.saveRow(id, { silentToast: true });
        if (res.ok) {
          savedCount++;
        } else if (!firstError) {
          firstError = res.errorMessage;
        }
      }

      if (firstError) {
        this.toast.error(firstError);
        return { ok: false, errorMessage: firstError };
      }

      this.toast.success(
        this.transloco.translate('admin.shipping.bulkSavedToast', { count: savedCount }),
      );
      return { ok: true };
    } finally {
      this._savingAll.set(false);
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
