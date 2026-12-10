import { Injectable, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { ReviewVisibility, UserStatus } from '../../../core/api';
import {
  type AppHttpError,
  ErrorTranslationService,
  isAppHttpError,
} from '../../../core/error-handling';
import { ToastService } from '../../../shared/ui';
import { SuperAdminApiService } from './super-admin-api.service';
import type {
  AddBlacklistEntryRequest,
  AdminReviewDto,
  AuditLogDto,
  AuditLogSearchParams,
  BanCustomerRequest,
  BlacklistEntryDto,
  BlacklistSearchParams,
  CodBlockRequest,
  CustomerDetailDto,
  CustomerSearchParams,
  CustomerSummaryDto,
  FlagCustomerRequest,
  InviteStoreAdminRequest,
  ReviewModerationSearchParams,
  StoreAdminSummaryDto,
  SuperMutationResult,
  SuperOverviewMetrics,
  UnbanCustomerRequest,
  UpdateStoreAdminRequest,
} from './super-admin.models';

function toAppError(err: unknown, translator: ErrorTranslationService): AppHttpError {
  if (isAppHttpError(err)) {
    return err;
  }
  return {
    status: 0,
    code: 'NETWORK_ERROR',
    message: translator.translate('NETWORK_ERROR'),
    fieldErrors: {},
    extensions: {},
  };
}

function resolveErrorMessage(err: unknown, translator: ErrorTranslationService): string {
  if (isAppHttpError(err)) {
    return translator.translate(err.code, err.rawDetail ?? err.message);
  }
  return translator.translate('INTERNAL_SERVER_ERROR');
}

// ============================ OVERVIEW STORE ============================

@Injectable({ providedIn: 'root' })
export class SuperOverviewStore {
  private readonly api = inject(SuperAdminApiService);
  private readonly errorTranslator = inject(ErrorTranslationService);

  private readonly _metrics = signal<SuperOverviewMetrics | null>(null);
  private readonly _recentAudit = signal<readonly AuditLogDto[]>([]);
  private readonly _loading = signal(false);
  private readonly _error = signal<AppHttpError | null>(null);

  readonly metrics = this._metrics.asReadonly();
  readonly recentAudit = this._recentAudit.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();

  async load(): Promise<void> {
    this._loading.set(true);
    this._error.set(null);

    try {
      const [
        staff,
        flaggedPage,
        codBlockedPage,
        blacklistPage,
        hiddenReviewsPage,
        recentAuditPage,
      ] = await Promise.all([
        firstValueFrom(this.api.listStoreAdmins()),
        firstValueFrom(this.api.listCustomers({ isFlagged: true, page: 1, pageSize: 1 })),
        firstValueFrom(this.api.listCustomers({ codBlocked: true, page: 1, pageSize: 1 })),
        firstValueFrom(this.api.listBlacklist({ includeRemoved: false, page: 1, pageSize: 1 })),
        firstValueFrom(
          this.api.listReviews({ visibility: ReviewVisibility.Hidden, page: 1, pageSize: 1 }),
        ),
        firstValueFrom(this.api.listAuditLogs({ page: 1, pageSize: 8 })),
      ]);

      const activeStoreAdmins = staff.filter(
        (s) => s.status === UserStatus.Active && s.totpEnabled && !s.hasPendingInvite,
      ).length;
      const pendingStoreAdminInvites = staff.filter((s) => s.hasPendingInvite).length;

      this._metrics.set({
        activeStoreAdmins,
        pendingStoreAdminInvites,
        flaggedCustomers: flaggedPage.totalCount,
        codBlockedCustomers: codBlockedPage.totalCount,
        activeBlacklistEntries: blacklistPage.totalCount,
        hiddenReviews: hiddenReviewsPage.totalCount,
      });
      this._recentAudit.set(recentAuditPage.items);
    } catch (err) {
      this._error.set(toAppError(err, this.errorTranslator));
    } finally {
      this._loading.set(false);
    }
  }
}

// ============================ STORE ADMINS STORE ============================

@Injectable({ providedIn: 'root' })
export class SuperStaffStore {
  private readonly api = inject(SuperAdminApiService);
  private readonly errorTranslator = inject(ErrorTranslationService);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);

  private readonly _items = signal<readonly StoreAdminSummaryDto[]>([]);
  private readonly _loading = signal(false);
  private readonly _submitting = signal(false);
  private readonly _busyId = signal<string | null>(null);
  private readonly _error = signal<AppHttpError | null>(null);

  readonly items = this._items.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly submitting = this._submitting.asReadonly();
  readonly busyId = this._busyId.asReadonly();
  readonly error = this._error.asReadonly();

  async load(): Promise<void> {
    this._loading.set(true);
    this._error.set(null);
    try {
      const list = await firstValueFrom(this.api.listStoreAdmins());
      this._items.set(list);
    } catch (err) {
      this._error.set(toAppError(err, this.errorTranslator));
    } finally {
      this._loading.set(false);
    }
  }

  async invite(
    request: InviteStoreAdminRequest,
  ): Promise<SuperMutationResult<StoreAdminSummaryDto>> {
    this._submitting.set(true);
    try {
      const created = await firstValueFrom(this.api.inviteStoreAdmin(request));
      this._items.update((list) => [created, ...list]);
      this.toast.success(this.transloco.translate('super.staff.toasts.invited'));
      return { ok: true, data: created };
    } catch (err) {
      const msg = this.resolveError(err);
      this.toast.error(msg);
      return { ok: false, errorMessage: msg };
    } finally {
      this._submitting.set(false);
    }
  }

  async update(
    id: string,
    request: UpdateStoreAdminRequest,
  ): Promise<SuperMutationResult<StoreAdminSummaryDto>> {
    this._submitting.set(true);
    try {
      const updated = await firstValueFrom(this.api.updateStoreAdmin(id, request));
      this.replaceStaff(updated);
      this.toast.success(this.transloco.translate('super.staff.toasts.updated'));
      return { ok: true, data: updated };
    } catch (err) {
      const msg = this.resolveError(err);
      this.toast.error(msg);
      return { ok: false, errorMessage: msg };
    } finally {
      this._submitting.set(false);
    }
  }

  async deactivate(
    id: string,
    reason?: string,
  ): Promise<SuperMutationResult<StoreAdminSummaryDto>> {
    this._busyId.set(id);
    try {
      const updated = await firstValueFrom(
        this.api.deactivateStoreAdmin(id, reason ? { reason } : {}),
      );
      this.replaceStaff(updated);
      this.toast.success(this.transloco.translate('super.staff.toasts.deactivated'));
      return { ok: true, data: updated };
    } catch (err) {
      const msg = this.resolveError(err);
      this.toast.error(msg);
      return { ok: false, errorMessage: msg };
    } finally {
      this._busyId.set(null);
    }
  }

  async activate(id: string, reason?: string): Promise<SuperMutationResult<StoreAdminSummaryDto>> {
    this._busyId.set(id);
    try {
      const updated = await firstValueFrom(
        this.api.activateStoreAdmin(id, reason ? { reason } : {}),
      );
      this.replaceStaff(updated);
      this.toast.success(this.transloco.translate('super.staff.toasts.activated'));
      return { ok: true, data: updated };
    } catch (err) {
      const msg = this.resolveError(err);
      this.toast.error(msg);
      return { ok: false, errorMessage: msg };
    } finally {
      this._busyId.set(null);
    }
  }

  async resetTwoFactor(
    id: string,
    reason?: string,
  ): Promise<SuperMutationResult<StoreAdminSummaryDto>> {
    this._busyId.set(id);
    try {
      const updated = await firstValueFrom(
        this.api.resetStoreAdminTwoFactor(id, reason ? { reason } : {}),
      );
      this.replaceStaff(updated);
      this.toast.success(this.transloco.translate('super.staff.toasts.twoFactorReset'));
      return { ok: true, data: updated };
    } catch (err) {
      const msg = this.resolveError(err);
      this.toast.error(msg);
      return { ok: false, errorMessage: msg };
    } finally {
      this._busyId.set(null);
    }
  }

  private replaceStaff(updated: StoreAdminSummaryDto): void {
    this._items.update((list) => list.map((item) => (item.id === updated.id ? updated : item)));
  }

  private resolveError(err: unknown): string {
    return resolveErrorMessage(err, this.errorTranslator);
  }
}

// ============================ CUSTOMERS MODERATION STORE ============================

@Injectable({ providedIn: 'root' })
export class SuperCustomersStore {
  private readonly api = inject(SuperAdminApiService);
  private readonly errorTranslator = inject(ErrorTranslationService);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);

  private readonly _items = signal<readonly CustomerSummaryDto[]>([]);
  private readonly _totalCount = signal(0);
  private readonly _page = signal(1);
  private readonly _pageSize = signal(25);
  private readonly _loading = signal(false);
  private readonly _error = signal<AppHttpError | null>(null);

  private readonly _detail = signal<CustomerDetailDto | null>(null);
  private readonly _detailLoading = signal(false);
  private readonly _mutating = signal(false);

  readonly items = this._items.asReadonly();
  readonly totalCount = this._totalCount.asReadonly();
  readonly page = this._page.asReadonly();
  readonly pageSize = this._pageSize.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();
  readonly detail = this._detail.asReadonly();
  readonly detailLoading = this._detailLoading.asReadonly();
  readonly mutating = this._mutating.asReadonly();

  async load(params: CustomerSearchParams = {}): Promise<void> {
    this._loading.set(true);
    this._error.set(null);
    try {
      const res = await firstValueFrom(this.api.listCustomers(params));
      this._items.set(res.items);
      this._totalCount.set(res.totalCount);
      this._page.set(res.page);
      this._pageSize.set(res.pageSize);
    } catch (err) {
      this._error.set(toAppError(err, this.errorTranslator));
    } finally {
      this._loading.set(false);
    }
  }

  async loadDetail(id: string): Promise<CustomerDetailDto | null> {
    this._detailLoading.set(true);
    try {
      const detail = await firstValueFrom(this.api.getCustomer(id));
      this._detail.set(detail);
      return detail;
    } catch (err) {
      this.toast.error(this.resolveError(err));
      return null;
    } finally {
      this._detailLoading.set(false);
    }
  }

  clearDetail(): void {
    this._detail.set(null);
  }

  async flagCustomer(
    customerId: string,
    request: FlagCustomerRequest,
  ): Promise<SuperMutationResult> {
    this._mutating.set(true);
    try {
      await firstValueFrom(this.api.flagCustomer(customerId, request));
      this.toast.success(this.transloco.translate('super.customers.toasts.flagged'));
      if (this._detail()?.id === customerId) {
        await this.loadDetail(customerId);
      }
      this._items.update((list) =>
        list.map((c) =>
          c.id === customerId ? { ...c, isFlagged: true, openFlagsCount: c.openFlagsCount + 1 } : c,
        ),
      );
      return { ok: true };
    } catch (err) {
      const msg = this.resolveError(err);
      this.toast.error(msg);
      return { ok: false, errorMessage: msg };
    } finally {
      this._mutating.set(false);
    }
  }

  async resolveFlag(
    customerId: string,
    flagId: string,
    resolution: string,
  ): Promise<SuperMutationResult> {
    this._mutating.set(true);
    try {
      await firstValueFrom(this.api.resolveCustomerFlag(customerId, flagId, { resolution }));
      this.toast.success(this.transloco.translate('super.customers.toasts.flagResolved'));
      const refreshed = await this.loadDetail(customerId);
      if (refreshed) {
        this.syncSummaryFromDetail(refreshed);
      }
      return { ok: true };
    } catch (err) {
      const msg = this.resolveError(err);
      this.toast.error(msg);
      return { ok: false, errorMessage: msg };
    } finally {
      this._mutating.set(false);
    }
  }

  async setCodBlock(
    customerId: string,
    request: CodBlockRequest,
  ): Promise<SuperMutationResult<CustomerDetailDto>> {
    this._mutating.set(true);
    try {
      const updated = await firstValueFrom(this.api.setCustomerCodBlock(customerId, request));
      this._detail.set(updated);
      this.syncSummaryFromDetail(updated);
      this.toast.success(
        this.transloco.translate(
          request.codBlocked
            ? 'super.customers.toasts.codBlocked'
            : 'super.customers.toasts.codUnblocked',
        ),
      );
      return { ok: true, data: updated };
    } catch (err) {
      const msg = this.resolveError(err);
      this.toast.error(msg);
      return { ok: false, errorMessage: msg };
    } finally {
      this._mutating.set(false);
    }
  }

  async banCustomer(
    customerId: string,
    request: BanCustomerRequest,
  ): Promise<SuperMutationResult<CustomerDetailDto>> {
    this._mutating.set(true);
    try {
      const updated = await firstValueFrom(this.api.banCustomer(customerId, request));
      this._detail.set(updated);
      this.syncSummaryFromDetail(updated);
      this.toast.success(this.transloco.translate('super.customers.toasts.banned'));
      return { ok: true, data: updated };
    } catch (err) {
      const msg = this.resolveError(err);
      this.toast.error(msg);
      return { ok: false, errorMessage: msg };
    } finally {
      this._mutating.set(false);
    }
  }

  async unbanCustomer(
    customerId: string,
    request: UnbanCustomerRequest,
  ): Promise<SuperMutationResult<CustomerDetailDto>> {
    this._mutating.set(true);
    try {
      const updated = await firstValueFrom(this.api.unbanCustomer(customerId, request));
      this._detail.set(updated);
      this.syncSummaryFromDetail(updated);
      this.toast.success(this.transloco.translate('super.customers.toasts.unbanned'));
      return { ok: true, data: updated };
    } catch (err) {
      const msg = this.resolveError(err);
      this.toast.error(msg);
      return { ok: false, errorMessage: msg };
    } finally {
      this._mutating.set(false);
    }
  }

  private syncSummaryFromDetail(detail: CustomerDetailDto): void {
    const openFlagsCount = detail.flags.filter((f) => !f.resolvedAtUtc).length;
    this._items.update((list) =>
      list.map((c) =>
        c.id === detail.id
          ? {
              ...c,
              status: detail.status,
              isFlagged: detail.isFlagged,
              codBlocked: detail.codBlocked,
              openFlagsCount,
              totalOrdersCount: detail.totalOrdersCount,
              openOrdersCount: detail.openOrdersCount,
            }
          : c,
      ),
    );
  }

  private resolveError(err: unknown): string {
    return resolveErrorMessage(err, this.errorTranslator);
  }
}

// ============================ BLACKLIST STORE ============================

@Injectable({ providedIn: 'root' })
export class SuperBlacklistStore {
  private readonly api = inject(SuperAdminApiService);
  private readonly errorTranslator = inject(ErrorTranslationService);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);

  private readonly _items = signal<readonly BlacklistEntryDto[]>([]);
  private readonly _totalCount = signal(0);
  private readonly _page = signal(1);
  private readonly _pageSize = signal(25);
  private readonly _loading = signal(false);
  private readonly _submitting = signal(false);
  private readonly _busyId = signal<string | null>(null);
  private readonly _error = signal<AppHttpError | null>(null);

  readonly items = this._items.asReadonly();
  readonly totalCount = this._totalCount.asReadonly();
  readonly page = this._page.asReadonly();
  readonly pageSize = this._pageSize.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly submitting = this._submitting.asReadonly();
  readonly busyId = this._busyId.asReadonly();
  readonly error = this._error.asReadonly();

  async load(params: BlacklistSearchParams = {}): Promise<void> {
    this._loading.set(true);
    this._error.set(null);
    try {
      const res = await firstValueFrom(this.api.listBlacklist(params));
      this._items.set(res.items);
      this._totalCount.set(res.totalCount);
      this._page.set(res.page);
      this._pageSize.set(res.pageSize);
    } catch (err) {
      this._error.set(toAppError(err, this.errorTranslator));
    } finally {
      this._loading.set(false);
    }
  }

  async add(request: AddBlacklistEntryRequest): Promise<SuperMutationResult<BlacklistEntryDto>> {
    this._submitting.set(true);
    try {
      const created = await firstValueFrom(this.api.addBlacklistEntry(request));
      this._items.update((list) => [created, ...list]);
      this._totalCount.update((n) => n + 1);
      this.toast.success(this.transloco.translate('super.blacklist.toasts.added'));
      return { ok: true, data: created };
    } catch (err) {
      const msg = this.resolveError(err);
      this.toast.error(msg);
      return { ok: false, errorMessage: msg };
    } finally {
      this._submitting.set(false);
    }
  }

  async remove(
    id: string,
    includeRemoved: boolean,
    reason?: string,
  ): Promise<SuperMutationResult<BlacklistEntryDto>> {
    this._busyId.set(id);
    try {
      const updated = await firstValueFrom(this.api.removeBlacklistEntry(id, reason));
      if (includeRemoved) {
        this._items.update((list) => list.map((item) => (item.id === id ? updated : item)));
      } else {
        this._items.update((list) => list.filter((item) => item.id !== id));
        this._totalCount.update((n) => Math.max(0, n - 1));
      }
      this.toast.success(this.transloco.translate('super.blacklist.toasts.removed'));
      return { ok: true, data: updated };
    } catch (err) {
      const msg = this.resolveError(err);
      this.toast.error(msg);
      return { ok: false, errorMessage: msg };
    } finally {
      this._busyId.set(null);
    }
  }

  private resolveError(err: unknown): string {
    return resolveErrorMessage(err, this.errorTranslator);
  }
}

// ============================ REVIEWS MODERATION STORE ============================

@Injectable({ providedIn: 'root' })
export class SuperReviewsStore {
  private readonly api = inject(SuperAdminApiService);
  private readonly errorTranslator = inject(ErrorTranslationService);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);

  private readonly _items = signal<readonly AdminReviewDto[]>([]);
  private readonly _totalCount = signal(0);
  private readonly _page = signal(1);
  private readonly _pageSize = signal(25);
  private readonly _loading = signal(false);
  private readonly _busyId = signal<string | null>(null);
  private readonly _error = signal<AppHttpError | null>(null);

  readonly items = this._items.asReadonly();
  readonly totalCount = this._totalCount.asReadonly();
  readonly page = this._page.asReadonly();
  readonly pageSize = this._pageSize.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly busyId = this._busyId.asReadonly();
  readonly error = this._error.asReadonly();

  async load(params: ReviewModerationSearchParams = {}): Promise<void> {
    this._loading.set(true);
    this._error.set(null);
    try {
      const res = await firstValueFrom(this.api.listReviews(params));
      this._items.set(res.items);
      this._totalCount.set(res.totalCount);
      this._page.set(res.page);
      this._pageSize.set(res.pageSize);
    } catch (err) {
      this._error.set(toAppError(err, this.errorTranslator));
    } finally {
      this._loading.set(false);
    }
  }

  async hide(id: string, reason: string): Promise<SuperMutationResult<AdminReviewDto>> {
    this._busyId.set(id);
    try {
      const updated = await firstValueFrom(this.api.hideReview(id, reason));
      this.replaceReview(updated);
      this.toast.success(this.transloco.translate('super.reviews.toasts.hidden'));
      return { ok: true, data: updated };
    } catch (err) {
      const msg = this.resolveError(err);
      this.toast.error(msg);
      return { ok: false, errorMessage: msg };
    } finally {
      this._busyId.set(null);
    }
  }

  async restore(id: string, reason?: string): Promise<SuperMutationResult<AdminReviewDto>> {
    this._busyId.set(id);
    try {
      const updated = await firstValueFrom(this.api.restoreReview(id, reason));
      this.replaceReview(updated);
      this.toast.success(this.transloco.translate('super.reviews.toasts.restored'));
      return { ok: true, data: updated };
    } catch (err) {
      const msg = this.resolveError(err);
      this.toast.error(msg);
      return { ok: false, errorMessage: msg };
    } finally {
      this._busyId.set(null);
    }
  }

  async softDelete(id: string, reason: string): Promise<SuperMutationResult<AdminReviewDto>> {
    this._busyId.set(id);
    try {
      const updated = await firstValueFrom(this.api.softDeleteReview(id, reason));
      this.replaceReview(updated);
      this.toast.success(this.transloco.translate('super.reviews.toasts.deleted'));
      return { ok: true, data: updated };
    } catch (err) {
      const msg = this.resolveError(err);
      this.toast.error(msg);
      return { ok: false, errorMessage: msg };
    } finally {
      this._busyId.set(null);
    }
  }

  private replaceReview(updated: AdminReviewDto): void {
    this._items.update((list) => list.map((item) => (item.id === updated.id ? updated : item)));
  }

  private resolveError(err: unknown): string {
    return resolveErrorMessage(err, this.errorTranslator);
  }
}

// ============================ IMMUTABLE AUDIT LOG STORE ============================

@Injectable({ providedIn: 'root' })
export class SuperAuditStore {
  private readonly api = inject(SuperAdminApiService);
  private readonly errorTranslator = inject(ErrorTranslationService);

  private readonly _items = signal<readonly AuditLogDto[]>([]);
  private readonly _totalCount = signal(0);
  private readonly _page = signal(1);
  private readonly _pageSize = signal(25);
  private readonly _loading = signal(false);
  private readonly _error = signal<AppHttpError | null>(null);

  readonly items = this._items.asReadonly();
  readonly totalCount = this._totalCount.asReadonly();
  readonly page = this._page.asReadonly();
  readonly pageSize = this._pageSize.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();

  async load(params: AuditLogSearchParams = {}): Promise<void> {
    this._loading.set(true);
    this._error.set(null);
    try {
      const res = await firstValueFrom(this.api.listAuditLogs(params));
      this._items.set(res.items);
      this._totalCount.set(res.totalCount);
      this._page.set(res.page);
      this._pageSize.set(res.pageSize);
    } catch (err) {
      this._error.set(toAppError(err, this.errorTranslator));
    } finally {
      this._loading.set(false);
    }
  }
}
