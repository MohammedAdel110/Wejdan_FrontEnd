import { isPlatformBrowser } from '@angular/common';
import { HttpEventType } from '@angular/common/http';
import { DestroyRef, Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom, lastValueFrom, tap } from 'rxjs';
import {
  type AppHttpError,
  ErrorTranslationService,
  isAppHttpError,
} from '../../../../core/error-handling';
import { RealtimeService } from '../../../../core/signalr';
import { ToastService } from '../../../../shared/ui';
import {
  type OrderDetailDto,
  PENDING_PAYMENT_ORDER_STORAGE_KEY,
} from '../../../checkout/data/checkout.models';
import { BROWSER_REDIRECT_FN } from '../../../checkout/data/checkout.store';
import { OrdersApiService } from '../../orders/data/orders-api.service';
import { CommissionsApiService } from './commissions-api.service';
import type {
  CustomRequestDetailDto,
  CustomRequestSummaryDto,
  SubmitCommissionPayload,
} from './commissions.models';

export type SubmitCommissionOutcome =
  | { readonly ok: true; readonly commission: CustomRequestDetailDto }
  | { readonly ok: false; readonly error: AppHttpError; readonly message: string };

export type ApproveQuoteOutcome =
  | { readonly kind: 'redirected'; readonly order: OrderDetailDto; readonly checkoutUrl: string }
  | { readonly kind: 'init_failed'; readonly order: OrderDetailDto }
  | { readonly kind: 'error'; readonly message: string };

const DEFAULT_PAGE_SIZE = 12;

/**
 * Signal-based store for Bespoke Commissions (`/:lang/commission/new` and
 * `/:lang/account/commissions[/:id]`). Handles multipart upload with real progress,
 * live SignalR quote updates, quote approval → deposit payment redirect, reject, and withdraw.
 */
@Injectable({ providedIn: 'root' })
export class CommissionsStore {
  private readonly api = inject(CommissionsApiService);
  private readonly ordersApi = inject(OrdersApiService);
  private readonly realtime = inject(RealtimeService);
  private readonly errorTranslator = inject(ErrorTranslationService);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);
  private readonly redirectFn = inject(BROWSER_REDIRECT_FN);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly destroyRef = inject(DestroyRef);

  // List state
  private readonly _commissions = signal<readonly CustomRequestSummaryDto[]>([]);
  private readonly _page = signal(1);
  private readonly _pageSize = signal(DEFAULT_PAGE_SIZE);
  private readonly _totalCount = signal(0);
  private readonly _loadingList = signal(false);
  private readonly _listError = signal<AppHttpError | null>(null);
  private readonly _listInitialized = signal(false);

  // Detail state
  private readonly _selectedCommission = signal<CustomRequestDetailDto | null>(null);
  private readonly _activeCommissionId = signal<string | null>(null);
  private readonly _loadingDetail = signal(false);
  private readonly _detailError = signal<AppHttpError | null>(null);
  private readonly _detailNotFound = signal(false);

  // Upload & mutation state
  private readonly _submitting = signal(false);
  private readonly _uploadProgress = signal(0);
  private readonly _approving = signal(false);
  private readonly _rejecting = signal(false);
  private readonly _withdrawing = signal(false);
  private readonly _retryingDeposit = signal(false);

  readonly commissions = this._commissions.asReadonly();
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

  readonly submitting = this._submitting.asReadonly();
  readonly uploadProgress = this._uploadProgress.asReadonly();
  readonly approving = this._approving.asReadonly();
  readonly rejecting = this._rejecting.asReadonly();
  readonly withdrawing = this._withdrawing.asReadonly();
  readonly retryingDeposit = this._retryingDeposit.asReadonly();

  readonly isListEmpty = computed(
    () =>
      this._listInitialized() &&
      !this._loadingList() &&
      !this._listError() &&
      this._commissions().length === 0,
  );

  constructor() {
    const quoteSub = this.realtime.quoteReceived$.subscribe((event) => {
      if (this._listInitialized()) {
        void this.loadCommissions(this._page(), { silent: true });
      }
      if (this._activeCommissionId() === event.requestId) {
        void this.loadCommissionDetail(event.requestId, { silent: true });
        this.toast.info(this.transloco.translate('commissions.toast.quoteReceived'));
      }
    });

    const reconnectSub = this.realtime.reconnected$.subscribe(() => {
      if (this._listInitialized()) {
        void this.loadCommissions(this._page(), { silent: true });
      }
      const currentId = this._activeCommissionId();
      if (currentId) {
        void this.loadCommissionDetail(currentId, { silent: true });
      }
    });

    this.destroyRef.onDestroy(() => {
      quoteSub.unsubscribe();
      reconnectSub.unsubscribe();
    });
  }

  async loadCommissions(
    page = this._page(),
    options?: { readonly silent?: boolean },
  ): Promise<void> {
    const silent = options?.silent ?? false;
    if (!silent) {
      this._loadingList.set(true);
      this._listError.set(null);
    }

    try {
      const response = await firstValueFrom(
        this.api.listMyCommissions({ page, pageSize: this._pageSize() }),
      );
      this._commissions.set(response.items);
      this._page.set(response.page);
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
      const detail = await firstValueFrom(this.api.getMyCommissionById(requestId));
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

  async submitCommission(payload: SubmitCommissionPayload): Promise<SubmitCommissionOutcome> {
    if (this._submitting()) {
      return {
        ok: false,
        error: this.toAppError(null),
        message: this.transloco.translate('common.errorGeneric'),
      };
    }

    this._submitting.set(true);
    this._uploadProgress.set(0);

    try {
      let created: CustomRequestDetailDto | null = null;
      await lastValueFrom(
        this.api.submitCommission(payload).pipe(
          tap((event) => {
            if (event.type === HttpEventType.UploadProgress) {
              const total = event.total ?? payload.file.size;
              if (total > 0) {
                const pct = Math.min(100, Math.round((event.loaded / total) * 100));
                this._uploadProgress.set(pct);
              }
            } else if (event.type === HttpEventType.Response && event.body) {
              this._uploadProgress.set(100);
              created = event.body;
            }
          }),
        ),
      );

      if (!created) {
        const err = this.toAppError(null);
        return {
          ok: false,
          error: err,
          message: this.errorTranslator.translate(err.code, err.message),
        };
      }

      this._selectedCommission.set(created);
      this.toast.success(this.transloco.translate('commissions.toast.submitted'));
      return { ok: true, commission: created };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      return {
        ok: false,
        error: appErr,
        message: this.errorTranslator.translate(appErr.code, appErr.message),
      };
    } finally {
      this._submitting.set(false);
    }
  }

  async approveQuoteAndPayDeposit(
    requestId: string,
    addressId: string,
    quoteVersion: number | null,
  ): Promise<ApproveQuoteOutcome> {
    if (this._approving()) {
      return { kind: 'error', message: this.transloco.translate('common.errorGeneric') };
    }

    this._approving.set(true);
    try {
      const order = await firstValueFrom(
        this.api.approveQuote(requestId, {
          addressId,
          quoteVersion,
        }),
      );

      this.persistPendingOrderId(order.id);

      if (order.checkoutUrl) {
        if (this.isBrowser) {
          this.redirectFn(order.checkoutUrl);
        }
        return { kind: 'redirected', order, checkoutUrl: order.checkoutUrl };
      }

      // Order was committed atomically but post-commit Paymob intention failed; user can retry safely
      await this.loadCommissionDetail(requestId, { silent: true });
      return { kind: 'init_failed', order };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      this.toast.error(message);
      return { kind: 'error', message };
    } finally {
      this._approving.set(false);
    }
  }

  async retryDepositPayment(orderId: string): Promise<boolean> {
    if (this._retryingDeposit()) {
      return false;
    }

    this._retryingDeposit.set(true);
    try {
      const initiation = await firstValueFrom(this.ordersApi.initiatePayment(orderId));
      this.persistPendingOrderId(initiation.orderId);
      if (initiation.checkoutUrl && this.isBrowser) {
        this.redirectFn(initiation.checkoutUrl);
        return true;
      }
      this.toast.error(this.transloco.translate('errors.PAYMENT_GATEWAY_UNAVAILABLE'));
      return false;
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      this.toast.error(this.errorTranslator.translate(appErr.code, appErr.message));
      return false;
    } finally {
      this._retryingDeposit.set(false);
    }
  }

  async rejectQuote(requestId: string): Promise<boolean> {
    if (this._rejecting()) {
      return false;
    }
    this._rejecting.set(true);
    try {
      const updated = await firstValueFrom(this.api.rejectQuote(requestId));
      this._selectedCommission.set(updated);
      this.syncSummaryStatus(updated);
      this.toast.success(this.transloco.translate('commissions.toast.rejected'));
      return true;
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      this.toast.error(this.errorTranslator.translate(appErr.code, appErr.message));
      return false;
    } finally {
      this._rejecting.set(false);
    }
  }

  async withdrawCommission(requestId: string): Promise<boolean> {
    if (this._withdrawing()) {
      return false;
    }
    this._withdrawing.set(true);
    try {
      const updated = await firstValueFrom(this.api.withdrawCommission(requestId));
      this._selectedCommission.set(updated);
      this.syncSummaryStatus(updated);
      this.toast.success(this.transloco.translate('commissions.toast.withdrawn'));
      return true;
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      this.toast.error(this.errorTranslator.translate(appErr.code, appErr.message));
      return false;
    } finally {
      this._withdrawing.set(false);
    }
  }

  private persistPendingOrderId(orderId: string): void {
    if (!this.isBrowser) {
      return;
    }
    try {
      sessionStorage.setItem(PENDING_PAYMENT_ORDER_STORAGE_KEY, orderId);
    } catch {
      // Ignore private browsing storage restrictions
    }
  }

  private syncSummaryStatus(detail: CustomRequestDetailDto): void {
    const current = this._commissions();
    if (!current.some((item) => item.id === detail.id)) {
      return;
    }
    this._commissions.set(
      current.map((item) =>
        item.id === detail.id
          ? {
              ...item,
              status: detail.status,
              orderId: detail.orderId,
              updatedAtUtc: detail.updatedAtUtc,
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
