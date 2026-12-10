import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { debounceTime, firstValueFrom, merge } from 'rxjs';
import type { CustomRequestStatusValue } from '../../../core/api';
import {
  type AppHttpError,
  ErrorTranslationService,
  isAppHttpError,
} from '../../../core/error-handling';
import { RealtimeService } from '../../../core/signalr';
import { ToastService } from '../../../shared/ui';
import { findLatestQuote } from '../../account/commissions/data/commissions.models';
import { AdminCommissionsApiService } from './admin-commissions-api.service';
import type {
  AdminCustomRequestDetailDto,
  AdminCustomRequestSummaryDto,
  SendCommissionQuoteRequest,
} from './admin.models';
import type { AdminMutationResult } from './admin-orders.store';

const DEFAULT_PAGE_SIZE = 20;

/**
 * Signal-based store for Store Admin Commissions Queue & Quote Studio
 * (`FR-COM-02`, `FR-COM-04`, `FR-COM-06`, `FR-COM-07`).
 */
@Injectable({ providedIn: 'root' })
export class AdminCommissionsStore {
  private readonly api = inject(AdminCommissionsApiService);
  private readonly realtime = inject(RealtimeService);
  private readonly errorTranslator = inject(ErrorTranslationService);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);

  // List state
  private readonly _commissions = signal<readonly AdminCustomRequestSummaryDto[]>([]);
  private readonly _statusFilter = signal<CustomRequestStatusValue | null>(null);
  private readonly _page = signal(1);
  private readonly _pageSize = signal(DEFAULT_PAGE_SIZE);
  private readonly _totalCount = signal(0);
  private readonly _loadingList = signal(false);
  private readonly _listError = signal<AppHttpError | null>(null);
  private readonly _listInitialized = signal(false);
  private readonly _listMounted = signal(false);

  // Detail state
  private readonly _selectedCommission = signal<AdminCustomRequestDetailDto | null>(null);
  private readonly _activeCommissionId = signal<string | null>(null);
  private readonly _loadingDetail = signal(false);
  private readonly _detailError = signal<AppHttpError | null>(null);
  private readonly _detailNotFound = signal(false);

  // Mutation states
  private readonly _sendingQuote = signal(false);
  private readonly _declining = signal(false);

  readonly commissions = this._commissions.asReadonly();
  readonly statusFilter = this._statusFilter.asReadonly();
  readonly page = this._page.asReadonly();
  readonly pageSize = this._pageSize.asReadonly();
  readonly totalCount = this._totalCount.asReadonly();
  readonly loadingList = this._loadingList.asReadonly();
  readonly listError = this._listError.asReadonly();
  readonly listInitialized = this._listInitialized.asReadonly();

  readonly selectedCommission = this._selectedCommission.asReadonly();
  readonly loadingDetail = this._loadingDetail.asReadonly();
  readonly detailError = this._detailError.asReadonly();
  readonly detailNotFound = this._detailNotFound.asReadonly();

  readonly sendingQuote = this._sendingQuote.asReadonly();
  readonly declining = this._declining.asReadonly();

  readonly isListEmpty = computed(
    () =>
      this._listInitialized() &&
      !this._loadingList() &&
      !this._listError() &&
      this._commissions().length === 0,
  );

  constructor() {
    const refresh$ = merge(this.realtime.commissionSubmitted$, this.realtime.reconnected$).pipe(
      debounceTime(350),
    );

    const sub = refresh$.subscribe(() => {
      if (this._listMounted() && this._listInitialized()) {
        void this.loadCommissions(
          {
            status: this._statusFilter(),
            page: this._page(),
            pageSize: this._pageSize(),
          },
          { silent: true },
        );
      }
      const activeId = this._activeCommissionId();
      if (activeId) {
        void this.loadCommissionDetail(activeId, { silent: true });
      }
    });

    this.destroyRef.onDestroy(() => {
      sub.unsubscribe();
    });
  }

  setListMounted(mounted: boolean): void {
    this._listMounted.set(mounted);
  }

  async loadCommissions(
    params?: {
      readonly status?: CustomRequestStatusValue | null;
      readonly page?: number;
      readonly pageSize?: number;
    },
    options?: { readonly silent?: boolean },
  ): Promise<void> {
    const silent = options?.silent ?? false;
    const status = params?.status !== undefined ? params.status : this._statusFilter();
    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? this._pageSize();

    this._statusFilter.set(status);

    if (!silent) {
      this._loadingList.set(true);
      this._listError.set(null);
    }

    try {
      const response = await firstValueFrom(this.api.listCommissions({ status, page, pageSize }));
      this._commissions.set(response.items);
      this._page.set(response.page);
      this._pageSize.set(response.pageSize);
      this._totalCount.set(response.totalCount);
      this._listInitialized.set(true);
      this._listError.set(null);
    } catch (err: unknown) {
      if (!silent) {
        this._listError.set(this.toAppError(err));
      }
    } finally {
      if (!silent) {
        this._loadingList.set(false);
      }
    }
  }

  async loadCommissionDetail(
    requestId: string,
    options?: { readonly silent?: boolean },
  ): Promise<void> {
    const silent = options?.silent ?? false;
    this._activeCommissionId.set(requestId);

    if (!silent) {
      this._loadingDetail.set(true);
      this._detailError.set(null);
      this._detailNotFound.set(false);
    }

    try {
      const detail = await firstValueFrom(this.api.getCommissionById(requestId));
      if (this._activeCommissionId() !== requestId) {
        return;
      }
      this._selectedCommission.set(detail);
      this._detailError.set(null);
      this._detailNotFound.set(false);
    } catch (err: unknown) {
      if (this._activeCommissionId() !== requestId) {
        return;
      }
      const appErr = this.toAppError(err);
      if (!silent) {
        if (appErr.status === 404 || appErr.code === 'COMMISSION_NOT_FOUND') {
          this._detailNotFound.set(true);
          this._selectedCommission.set(null);
        } else {
          this._detailError.set(appErr);
        }
      }
    } finally {
      if (!silent) {
        this._loadingDetail.set(false);
      }
    }
  }

  clearCommissionDetail(): void {
    this._activeCommissionId.set(null);
    this._selectedCommission.set(null);
    this._detailError.set(null);
    this._detailNotFound.set(false);
  }

  async sendQuote(
    requestId: string,
    payload: SendCommissionQuoteRequest,
  ): Promise<AdminMutationResult> {
    if (this._sendingQuote()) {
      return { ok: false };
    }
    this._sendingQuote.set(true);
    try {
      const updated = await firstValueFrom(this.api.sendQuote(requestId, payload));
      this.applyUpdatedDetail(updated);
      const latest = findLatestQuote(updated.quotes);
      this.toast.success(
        this.transloco.translate('admin.commissions.detail.quoteSentToast', {
          version: latest?.version ?? 1,
        }),
      );
      return { ok: true };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      return { ok: false, errorMessage: message };
    } finally {
      this._sendingQuote.set(false);
    }
  }

  async declineCommission(requestId: string, reason?: string | null): Promise<AdminMutationResult> {
    if (this._declining()) {
      return { ok: false };
    }
    this._declining.set(true);
    try {
      const updated = await firstValueFrom(this.api.declineCommission(requestId, reason));
      this.applyUpdatedDetail(updated);
      this.toast.success(this.transloco.translate('admin.commissions.detail.declinedToast'));
      return { ok: true };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      return { ok: false, errorMessage: message };
    } finally {
      this._declining.set(false);
    }
  }

  private applyUpdatedDetail(updated: AdminCustomRequestDetailDto): void {
    this._selectedCommission.set(updated);
    const latestQuote = findLatestQuote(updated.quotes);
    this._commissions.update((list) =>
      list.map((item) =>
        item.id === updated.id
          ? {
              ...item,
              status: updated.status,
              orderId: updated.orderId,
              latestQuote,
              updatedAtUtc: updated.updatedAtUtc,
            }
          : item,
      ),
    );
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
