import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { debounceTime, firstValueFrom, merge } from 'rxjs';
import type { OrderStatusValue } from '../../../core/api';
import {
  type AppHttpError,
  ErrorTranslationService,
  isAppHttpError,
} from '../../../core/error-handling';
import type { AppLanguage } from '../../../core/i18n';
import { RealtimeService } from '../../../core/signalr';
import { ToastService } from '../../../shared/ui';
import type { GovernorateDto } from '../../account/data/profile-api.models';
import { orderStatusKey } from '../../account/orders/data/orders.models';
import { AdminOrdersApiService } from './admin-orders-api.service';
import type {
  AdminOrderFilterParams,
  CancelAdminOrderRequest,
  OrderDetailDto,
  OrderSummaryDto,
  RecordOrderRefundRequest,
} from './admin.models';

export interface AdminMutationResult {
  readonly ok: boolean;
  readonly errorMessage?: string;
}

const DEFAULT_PAGE_SIZE = 20;

function extractFileName(disposition: string | null, fallback: string): string {
  if (!disposition) {
    return fallback;
  }
  const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1]);
    } catch {
      return utf8Match[1];
    }
  }
  const basicMatch = /filename="?([^";]+)"?/i.exec(disposition);
  return basicMatch?.[1]?.trim() || fallback;
}

/**
 * Signal-based store for Store Admin Orders Queue & Fulfilment Detail (`FR-ORD-02`, `FR-ORD-03`,
 * `Section 4.1`, `Section 4.2`, `BR-34`, `BR-41`).
 */
@Injectable({ providedIn: 'root' })
export class AdminOrdersStore {
  private readonly api = inject(AdminOrdersApiService);
  private readonly realtime = inject(RealtimeService);
  private readonly errorTranslator = inject(ErrorTranslationService);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly destroyRef = inject(DestroyRef);

  // List state
  private readonly _orders = signal<readonly OrderSummaryDto[]>([]);
  private readonly _filter = signal<AdminOrderFilterParams>({
    page: 1,
    pageSize: DEFAULT_PAGE_SIZE,
  });
  private readonly _page = signal(1);
  private readonly _pageSize = signal(DEFAULT_PAGE_SIZE);
  private readonly _totalCount = signal(0);
  private readonly _loadingList = signal(false);
  private readonly _listError = signal<AppHttpError | null>(null);
  private readonly _listInitialized = signal(false);
  private readonly _listMounted = signal(false);

  // Governorates cache
  private readonly _governorates = signal<readonly GovernorateDto[]>([]);
  private readonly _governoratesLoaded = signal(false);

  // Detail state
  private readonly _selectedOrder = signal<OrderDetailDto | null>(null);
  private readonly _activeOrderId = signal<string | null>(null);
  private readonly _loadingDetail = signal(false);
  private readonly _detailError = signal<AppHttpError | null>(null);
  private readonly _detailNotFound = signal(false);

  // Mutation states
  private readonly _advancing = signal(false);
  private readonly _cancelling = signal(false);
  private readonly _recordingRefund = signal(false);
  private readonly _downloadingInvoiceLang = signal<AppLanguage | null>(null);

  readonly orders = this._orders.asReadonly();
  readonly filter = this._filter.asReadonly();
  readonly page = this._page.asReadonly();
  readonly pageSize = this._pageSize.asReadonly();
  readonly totalCount = this._totalCount.asReadonly();
  readonly loadingList = this._loadingList.asReadonly();
  readonly listError = this._listError.asReadonly();
  readonly listInitialized = this._listInitialized.asReadonly();
  readonly governorates = this._governorates.asReadonly();

  readonly selectedOrder = this._selectedOrder.asReadonly();
  readonly loadingDetail = this._loadingDetail.asReadonly();
  readonly detailError = this._detailError.asReadonly();
  readonly detailNotFound = this._detailNotFound.asReadonly();

  readonly advancing = this._advancing.asReadonly();
  readonly cancelling = this._cancelling.asReadonly();
  readonly recordingRefund = this._recordingRefund.asReadonly();
  readonly downloadingInvoiceLang = this._downloadingInvoiceLang.asReadonly();

  readonly isListEmpty = computed(
    () =>
      this._listInitialized() &&
      !this._loadingList() &&
      !this._listError() &&
      this._orders().length === 0,
  );

  constructor() {
    const listRefresh$ = merge(
      this.realtime.orderCreated$,
      this.realtime.orderStatusChanged$,
      this.realtime.paymentConfirmed$,
      this.realtime.paymentAnomaly$,
      this.realtime.reconnected$,
    ).pipe(debounceTime(350));

    const listSub = listRefresh$.subscribe(() => {
      if (this._listMounted() && this._listInitialized()) {
        void this.loadOrders(this._filter(), { silent: true });
      }
    });

    const detailOrderSub = merge(
      this.realtime.orderStatusChanged$,
      this.realtime.paymentConfirmed$,
    ).subscribe((event) => {
      if (this._activeOrderId() === event.orderId) {
        void this.loadOrderDetail(event.orderId, { silent: true });
      }
    });

    const anomalySub = this.realtime.paymentAnomaly$.subscribe((event) => {
      if (event.orderId && this._activeOrderId() === event.orderId) {
        void this.loadOrderDetail(event.orderId, { silent: true });
      }
    });

    const reconnectDetailSub = this.realtime.reconnected$.subscribe(() => {
      const activeId = this._activeOrderId();
      if (activeId) {
        void this.loadOrderDetail(activeId, { silent: true });
      }
    });

    this.destroyRef.onDestroy(() => {
      listSub.unsubscribe();
      detailOrderSub.unsubscribe();
      anomalySub.unsubscribe();
      reconnectDetailSub.unsubscribe();
    });
  }

  setListMounted(mounted: boolean): void {
    this._listMounted.set(mounted);
  }

  async ensureGovernoratesLoaded(): Promise<void> {
    if (this._governoratesLoaded()) {
      return;
    }
    try {
      const list = await firstValueFrom(this.api.listGovernorates());
      this._governorates.set(list);
      this._governoratesLoaded.set(true);
    } catch {
      // Non-fatal: orders list still works without governorate filter options
    }
  }

  async loadOrders(
    filter: AdminOrderFilterParams = this._filter(),
    options?: { readonly silent?: boolean },
  ): Promise<void> {
    const silent = options?.silent ?? false;
    const normalizedFilter: AdminOrderFilterParams = {
      ...filter,
      page: filter.page ?? 1,
      pageSize: filter.pageSize ?? this._pageSize(),
    };
    this._filter.set(normalizedFilter);

    if (!silent) {
      this._loadingList.set(true);
      this._listError.set(null);
    }

    try {
      const response = await firstValueFrom(this.api.listOrders(normalizedFilter));
      this._orders.set(response.items);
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

  async loadOrderDetail(orderId: string, options?: { readonly silent?: boolean }): Promise<void> {
    const silent = options?.silent ?? false;
    this._activeOrderId.set(orderId);

    if (!silent) {
      this._loadingDetail.set(true);
      this._detailError.set(null);
      this._detailNotFound.set(false);
    }

    try {
      const detail = await firstValueFrom(this.api.getOrderById(orderId));
      if (this._activeOrderId() !== orderId) {
        return;
      }
      this._selectedOrder.set(detail);
      this._detailError.set(null);
      this._detailNotFound.set(false);
    } catch (err: unknown) {
      if (this._activeOrderId() !== orderId) {
        return;
      }
      const appErr = this.toAppError(err);
      if (!silent) {
        if (appErr.status === 404 || appErr.code === 'ORDER_NOT_FOUND') {
          this._detailNotFound.set(true);
          this._selectedOrder.set(null);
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

  clearOrderDetail(): void {
    this._activeOrderId.set(null);
    this._selectedOrder.set(null);
    this._detailError.set(null);
    this._detailNotFound.set(false);
  }

  async advanceStatus(
    orderId: string,
    targetStatus: OrderStatusValue,
    note?: string | null,
  ): Promise<AdminMutationResult> {
    if (this._advancing()) {
      return { ok: false };
    }
    this._advancing.set(true);
    try {
      const updated = await firstValueFrom(this.api.advanceStatus(orderId, { targetStatus, note }));
      this.applyUpdatedDetail(updated);
      this.toast.success(
        this.transloco.translate('admin.orders.detail.statusAdvancedToast', {
          orderNumber: updated.orderNumber,
          status: this.transloco.translate(orderStatusKey(updated.status)),
        }),
      );
      return { ok: true };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      this.toast.error(message);
      return { ok: false, errorMessage: message };
    } finally {
      this._advancing.set(false);
    }
  }

  async cancelOrder(
    orderId: string,
    request: CancelAdminOrderRequest,
  ): Promise<AdminMutationResult> {
    if (this._cancelling()) {
      return { ok: false };
    }
    this._cancelling.set(true);
    try {
      const updated = await firstValueFrom(this.api.cancelOrder(orderId, request));
      this.applyUpdatedDetail(updated);
      this.toast.success(
        this.transloco.translate('admin.orders.detail.cancelledToast', {
          orderNumber: updated.orderNumber,
        }),
      );
      return { ok: true };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      return { ok: false, errorMessage: message };
    } finally {
      this._cancelling.set(false);
    }
  }

  async recordRefund(
    orderId: string,
    request: RecordOrderRefundRequest,
  ): Promise<AdminMutationResult> {
    if (this._recordingRefund()) {
      return { ok: false };
    }
    this._recordingRefund.set(true);
    try {
      const updated = await firstValueFrom(this.api.recordRefund(orderId, request));
      this.applyUpdatedDetail(updated);
      this.toast.success(
        this.transloco.translate('admin.orders.detail.refundRecordedToast', {
          orderNumber: updated.orderNumber,
        }),
      );
      return { ok: true };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      return { ok: false, errorMessage: message };
    } finally {
      this._recordingRefund.set(false);
    }
  }

  async downloadInvoice(orderId: string, orderNumber: string, lang: AppLanguage): Promise<boolean> {
    if (this._downloadingInvoiceLang() !== null) {
      return false;
    }
    this._downloadingInvoiceLang.set(lang);
    try {
      const response = await firstValueFrom(this.api.downloadInvoice(orderId, lang));
      const blob = response.body;
      if (!blob) {
        this.toast.error(this.transloco.translate('common.errorGeneric'));
        return false;
      }

      const fallbackName = `Invoice-${orderNumber}-${lang}.pdf`;
      const filename = extractFileName(response.headers.get('Content-Disposition'), fallbackName);

      if (this.isBrowser) {
        const objectUrl = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = objectUrl;
        anchor.download = filename;
        anchor.rel = 'noopener';
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      }
      return true;
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      this.toast.error(this.errorTranslator.translate(appErr.code, appErr.message));
      return false;
    } finally {
      this._downloadingInvoiceLang.set(null);
    }
  }

  private applyUpdatedDetail(updated: OrderDetailDto): void {
    const existingPayments = this._selectedOrder()?.payments;
    const merged: OrderDetailDto =
      updated.payments !== null && updated.payments !== undefined
        ? updated
        : { ...updated, payments: existingPayments ?? [] };
    this._selectedOrder.set(merged);

    this._orders.update((list) =>
      list.map((item) =>
        item.id === updated.id
          ? {
              ...item,
              status: updated.status,
              paymentStatus: updated.paymentStatus,
              amountPaid: updated.amountPaid,
              balanceDue: updated.balanceDue,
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
