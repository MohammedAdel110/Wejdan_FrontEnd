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
  AdminPromoCodeDto,
  AdminPromoFilterParams,
  PromoCodeUsageReportDto,
  SavePromoCodeRequest,
} from './admin-catalog.models';
import type { AdminMutationResult } from './admin-orders.store';
import { AdminPromosApiService } from './admin-promos-api.service';

const DEFAULT_PAGE_SIZE = 25;

/**
 * Signal-based store for Store Admin Promo Codes Manager (`FR-PRM-01`).
 */
@Injectable({ providedIn: 'root' })
export class AdminPromosStore {
  private readonly api = inject(AdminPromosApiService);
  private readonly errorTranslator = inject(ErrorTranslationService);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);

  private readonly _promos = signal<readonly AdminPromoCodeDto[]>([]);
  private readonly _filter = signal<AdminPromoFilterParams>({
    page: 1,
    pageSize: DEFAULT_PAGE_SIZE,
  });
  private readonly _page = signal(1);
  private readonly _pageSize = signal(DEFAULT_PAGE_SIZE);
  private readonly _totalCount = signal(0);
  private readonly _loading = signal(false);
  private readonly _error = signal<AppHttpError | null>(null);
  private readonly _initialized = signal(false);

  private readonly _saving = signal(false);
  private readonly _mutatingId = signal<string | null>(null);
  private readonly _usageReport = signal<PromoCodeUsageReportDto | null>(null);
  private readonly _loadingUsage = signal(false);

  readonly promos = this._promos.asReadonly();
  readonly filter = this._filter.asReadonly();
  readonly page = this._page.asReadonly();
  readonly pageSize = this._pageSize.asReadonly();
  readonly totalCount = this._totalCount.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();
  readonly initialized = this._initialized.asReadonly();

  readonly saving = this._saving.asReadonly();
  readonly mutatingId = this._mutatingId.asReadonly();
  readonly usageReport = this._usageReport.asReadonly();
  readonly loadingUsage = this._loadingUsage.asReadonly();

  readonly isEmpty = computed(
    () => this._initialized() && !this._loading() && !this._error() && this._promos().length === 0,
  );

  async load(
    filter: AdminPromoFilterParams = this._filter(),
    options?: { readonly silent?: boolean },
  ): Promise<void> {
    const silent = options?.silent ?? false;
    const normalizedFilter: AdminPromoFilterParams = {
      ...filter,
      page: filter.page ?? 1,
      pageSize: filter.pageSize ?? this._pageSize(),
    };
    this._filter.set(normalizedFilter);

    if (!silent) {
      this._loading.set(true);
      this._error.set(null);
    }

    try {
      const response = await firstValueFrom(this.api.list(normalizedFilter));
      this._promos.set(response.items);
      this._page.set(response.page);
      this._pageSize.set(response.pageSize);
      this._totalCount.set(response.totalCount);
      this._initialized.set(true);
      this._error.set(null);
    } catch (err: unknown) {
      if (!silent) {
        this._error.set(this.toAppError(err));
      }
    } finally {
      if (!silent) {
        this._loading.set(false);
      }
    }
  }

  async create(request: SavePromoCodeRequest): Promise<AdminMutationResult> {
    if (this._saving()) {
      return { ok: false };
    }
    this._saving.set(true);
    try {
      const created = await firstValueFrom(this.api.create(request));
      this._promos.update((list) => [created, ...list]);
      this._totalCount.update((c) => c + 1);
      this._initialized.set(true);
      this.toast.success(
        this.transloco.translate('admin.promos.createdToast', { code: created.code }),
      );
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

  async update(id: string, request: SavePromoCodeRequest): Promise<AdminMutationResult> {
    if (this._saving()) {
      return { ok: false };
    }
    this._saving.set(true);
    try {
      const updated = await firstValueFrom(this.api.update(id, request));
      this._promos.update((list) => list.map((p) => (p.id === updated.id ? updated : p)));
      this.toast.success(
        this.transloco.translate('admin.promos.updatedToast', { code: updated.code }),
      );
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

  async toggleField(
    promo: AdminPromoCodeDto,
    field: 'isActive' | 'showOnLanding',
  ): Promise<AdminMutationResult> {
    if (this._mutatingId() !== null) {
      return { ok: false };
    }
    this._mutatingId.set(promo.id);
    try {
      const nextIsActive = field === 'isActive' ? !promo.isActive : promo.isActive;
      const nextShowOnLanding =
        field === 'showOnLanding' ? !promo.showOnLanding : promo.showOnLanding;

      const updated =
        field === 'isActive' && !nextIsActive
          ? await firstValueFrom(this.api.deactivate(promo.id))
          : await firstValueFrom(
              this.api.update(promo.id, {
                code: promo.code,
                scope: promo.scope,
                artworkId: promo.artworkId,
                categoryIds: promo.categoryIds.length > 0 ? promo.categoryIds : null,
                discountType: promo.discountType,
                value: promo.value,
                startsAtUtc: promo.startsAtUtc,
                endsAtUtc: promo.endsAtUtc,
                maxTotalUses: promo.maxTotalUses,
                maxUsesPerCustomer: promo.maxUsesPerCustomer,
                minOrderValue: promo.minOrderValue,
                showOnLanding: nextShowOnLanding,
                isActive: nextIsActive,
              }),
            );

      this._promos.update((list) => list.map((p) => (p.id === updated.id ? updated : p)));
      this.toast.success(
        this.transloco.translate('admin.promos.updatedToast', { code: updated.code }),
      );
      return { ok: true };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      this.toast.error(message);
      return { ok: false, errorMessage: message };
    } finally {
      this._mutatingId.set(null);
    }
  }

  async delete(id: string): Promise<AdminMutationResult> {
    if (this._mutatingId() !== null) {
      return { ok: false };
    }
    this._mutatingId.set(id);
    try {
      await firstValueFrom(this.api.delete(id));
      this._promos.update((list) => list.filter((p) => p.id !== id));
      this._totalCount.update((c) => Math.max(0, c - 1));
      this.toast.success(this.transloco.translate('admin.promos.deletedToast'));
      return { ok: true };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      this.toast.error(message);
      return { ok: false, errorMessage: message };
    } finally {
      this._mutatingId.set(null);
    }
  }

  async loadUsageReport(id: string): Promise<void> {
    this._loadingUsage.set(true);
    this._usageReport.set(null);
    try {
      const report = await firstValueFrom(this.api.getUsageReport(id));
      this._usageReport.set(report);
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      this.toast.error(this.errorTranslator.translate(appErr.code, appErr.message));
    } finally {
      this._loadingUsage.set(false);
    }
  }

  clearUsageReport(): void {
    this._usageReport.set(null);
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
