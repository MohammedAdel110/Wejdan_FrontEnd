import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { OrderStatus } from '../../../../core/api';
import {
  type AppHttpError,
  ErrorTranslationService,
  isAppHttpError,
} from '../../../../core/error-handling';
import type { AppLanguage } from '../../../../core/i18n';
import { RealtimeService } from '../../../../core/signalr';
import { ToastService } from '../../../../shared/ui';
import { BROWSER_REDIRECT_FN } from '../../../checkout/data/checkout.store';
import { OrdersApiService } from './orders-api.service';
import {
  type CustomerReviewDto,
  type CustomerReviewListItemDto,
  type OrderDetailDto,
  type OrderFilterTab,
  type OrderSummaryDto,
  PENDING_PAYMENT_ORDER_STORAGE_KEY,
  canReviewOrder,
} from './orders.models';

export interface ReviewUpsertResult {
  readonly ok: boolean;
  readonly review?: CustomerReviewDto;
  readonly errorMessage?: string;
}

const DEFAULT_PAGE_SIZE = 12;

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
 * Signal-based store for Customer Orders (`/:lang/account/orders[/:id]`),
 * live SignalR synchronization, PDF invoices, online payment/balance initiation,
 * cancellations, and verified buyer reviews (`FR-ORD-01`, `FR-INV-01`, `FR-REV-01`).
 */
@Injectable({ providedIn: 'root' })
export class OrdersStore {
  private readonly api = inject(OrdersApiService);
  private readonly realtime = inject(RealtimeService);
  private readonly errorTranslator = inject(ErrorTranslationService);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);
  private readonly redirectFn = inject(BROWSER_REDIRECT_FN);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly destroyRef = inject(DestroyRef);

  // List state
  private readonly _orders = signal<readonly OrderSummaryDto[]>([]);
  private readonly _filterTab = signal<OrderFilterTab>('all');
  private readonly _page = signal(1);
  private readonly _pageSize = signal(DEFAULT_PAGE_SIZE);
  private readonly _totalCount = signal(0);
  private readonly _loadingList = signal(false);
  private readonly _listError = signal<AppHttpError | null>(null);
  private readonly _listInitialized = signal(false);

  // Detail state
  private readonly _selectedOrder = signal<OrderDetailDto | null>(null);
  private readonly _activeOrderId = signal<string | null>(null);
  private readonly _loadingDetail = signal(false);
  private readonly _detailError = signal<AppHttpError | null>(null);
  private readonly _detailNotFound = signal(false);

  // Mutation states
  private readonly _cancelling = signal(false);
  private readonly _initiatingPayment = signal(false);
  private readonly _downloadingInvoice = signal(false);

  // Customer verified reviews indexed by artworkId (BR-43: at most 1 review per customer+artwork)
  private readonly _reviewsByArtworkId = signal<
    Readonly<Record<string, CustomerReviewListItemDto>>
  >({});
  private readonly _savingReview = signal(false);
  private readonly _reviewsLoaded = signal(false);

  readonly orders = this._orders.asReadonly();
  readonly filterTab = this._filterTab.asReadonly();
  readonly page = this._page.asReadonly();
  readonly pageSize = this._pageSize.asReadonly();
  readonly totalCount = this._totalCount.asReadonly();
  readonly loadingList = this._loadingList.asReadonly();
  readonly listError = this._listError.asReadonly();
  readonly listInitialized = this._listInitialized.asReadonly();

  readonly selectedOrder = this._selectedOrder.asReadonly();
  readonly loadingDetail = this._loadingDetail.asReadonly();
  readonly detailError = this._detailError.asReadonly();
  readonly detailNotFound = this._detailNotFound.asReadonly();

  readonly cancelling = this._cancelling.asReadonly();
  readonly initiatingPayment = this._initiatingPayment.asReadonly();
  readonly downloadingInvoice = this._downloadingInvoice.asReadonly();

  readonly reviewsByArtworkId = this._reviewsByArtworkId.asReadonly();
  readonly savingReview = this._savingReview.asReadonly();

  readonly isListEmpty = computed(
    () =>
      this._listInitialized() &&
      !this._loadingList() &&
      !this._listError() &&
      this._orders().length === 0,
  );

  private activeOrdersCache: readonly OrderSummaryDto[] = [];

  constructor() {
    const statusSub = this.realtime.orderStatusChanged$.subscribe((event) => {
      void this.onRealtimeOrderEvent(event.orderId, true);
    });

    const paymentSub = this.realtime.paymentConfirmed$.subscribe((event) => {
      void this.onRealtimeOrderEvent(event.orderId, true);
    });

    const reconnectSub = this.realtime.reconnected$.subscribe(() => {
      if (this._listInitialized()) {
        void this.loadOrders(this._page(), { silent: true });
      }
      const currentId = this._activeOrderId();
      if (currentId) {
        void this.loadOrderDetail(currentId, { silent: true });
      }
    });

    this.destroyRef.onDestroy(() => {
      statusSub.unsubscribe();
      paymentSub.unsubscribe();
      reconnectSub.unsubscribe();
    });
  }

  setFilterTab(tab: OrderFilterTab): void {
    if (this._filterTab() === tab && this._listInitialized()) {
      return;
    }
    this._filterTab.set(tab);
    this._page.set(1);
    void this.loadOrders(1);
  }

  async loadOrders(page = this._page(), options?: { readonly silent?: boolean }): Promise<void> {
    const silent = options?.silent ?? false;
    const tab = this._filterTab();
    const size = this._pageSize();

    if (!silent) {
      this._loadingList.set(true);
      this._listError.set(null);
    }

    try {
      if (tab === 'active') {
        // Backend accepts a single OrderStatus filter; fetch up to 100 and slice active orders cleanly.
        const response = await firstValueFrom(this.api.listMyOrders({ page: 1, pageSize: 100 }));
        const activeOnly = response.items.filter(
          (item) => item.status !== OrderStatus.Delivered && item.status !== OrderStatus.Cancelled,
        );
        this.activeOrdersCache = activeOnly;
        const start = (Math.max(1, page) - 1) * size;
        this._orders.set(activeOnly.slice(start, start + size));
        this._page.set(Math.max(1, page));
        this._totalCount.set(activeOnly.length);
      } else {
        const statusParam =
          tab === 'completed'
            ? OrderStatus.Delivered
            : tab === 'cancelled'
              ? OrderStatus.Cancelled
              : null;

        const response = await firstValueFrom(
          this.api.listMyOrders({ status: statusParam, page, pageSize: size }),
        );
        this._orders.set(response.items);
        this._page.set(response.page);
        this._totalCount.set(response.totalCount);
      }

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

  goToPage(nextPage: number): void {
    if (this._filterTab() === 'active' && this.activeOrdersCache.length > 0) {
      const size = this._pageSize();
      const start = (Math.max(1, nextPage) - 1) * size;
      this._orders.set(this.activeOrdersCache.slice(start, start + size));
      this._page.set(Math.max(1, nextPage));
      return;
    }
    void this.loadOrders(nextPage);
  }

  async loadOrderDetail(
    orderId: string,
    options?: { readonly silent?: boolean; readonly toastOnStatusChange?: boolean },
  ): Promise<void> {
    const silent = options?.silent ?? false;
    const previousStatus =
      this._selectedOrder()?.id === orderId ? this._selectedOrder()?.status : null;

    this._activeOrderId.set(orderId);

    if (!silent) {
      this._loadingDetail.set(true);
      this._detailError.set(null);
      this._detailNotFound.set(false);
    }

    try {
      const detail = await firstValueFrom(this.api.getMyOrderById(orderId));
      if (this._activeOrderId() !== orderId) {
        return;
      }

      this._selectedOrder.set(detail);
      this._detailError.set(null);
      this._detailNotFound.set(false);

      if (
        options?.toastOnStatusChange &&
        previousStatus !== null &&
        previousStatus !== detail.status
      ) {
        this.toast.info(
          this.transloco.translate('orders.toast.statusUpdated', {
            orderNumber: detail.orderNumber,
          }),
        );
      }

      if (canReviewOrder(detail) && !this._reviewsLoaded()) {
        void this.loadMyReviews();
      }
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

  async loadMyReviews(): Promise<void> {
    try {
      const page = await firstValueFrom(this.api.listMyReviews(1, 100));
      const next: Record<string, CustomerReviewListItemDto> = {};
      for (const review of page.items) {
        next[review.artworkId] = review;
      }
      this._reviewsByArtworkId.set(next);
      this._reviewsLoaded.set(true);
    } catch {
      // Non-fatal: customer can still submit a review and server enforces BR-43
    }
  }

  reviewForArtwork(artworkId: string | null): CustomerReviewListItemDto | null {
    if (!artworkId) {
      return null;
    }
    return this._reviewsByArtworkId()[artworkId] ?? null;
  }

  async cancelOrder(orderId: string, note?: string | null): Promise<boolean> {
    if (this._cancelling()) {
      return false;
    }
    this._cancelling.set(true);
    try {
      const updated = await firstValueFrom(this.api.cancelMyOrder(orderId, note));
      this._selectedOrder.set(updated);
      this.syncSummaryFromDetail(updated);
      this.toast.success(
        this.transloco.translate('orders.toast.cancelled', {
          orderNumber: updated.orderNumber,
        }),
      );
      return true;
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      this.toast.error(this.errorTranslator.translate(appErr.code, appErr.message));
      return false;
    } finally {
      this._cancelling.set(false);
    }
  }

  async initiateOnlinePayment(orderId: string): Promise<boolean> {
    if (this._initiatingPayment()) {
      return false;
    }
    this._initiatingPayment.set(true);
    try {
      const initiation = await firstValueFrom(this.api.initiatePayment(orderId));
      if (this.isBrowser) {
        try {
          sessionStorage.setItem(PENDING_PAYMENT_ORDER_STORAGE_KEY, initiation.orderId);
        } catch {
          // Ignore storage quota / privacy mode errors
        }
        if (initiation.checkoutUrl) {
          this.redirectFn(initiation.checkoutUrl);
          return true;
        }
      }
      this.toast.error(this.transloco.translate('errors.PAYMENT_GATEWAY_UNAVAILABLE'));
      return false;
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      this.toast.error(this.errorTranslator.translate(appErr.code, appErr.message));
      return false;
    } finally {
      this._initiatingPayment.set(false);
    }
  }

  async downloadInvoice(orderId: string, orderNumber: string, lang: AppLanguage): Promise<boolean> {
    if (this._downloadingInvoice()) {
      return false;
    }
    this._downloadingInvoice.set(true);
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
      this._downloadingInvoice.set(false);
    }
  }

  async submitVerifiedReview(params: {
    readonly artworkId: string;
    readonly orderId: string;
    readonly titleEn: string;
    readonly titleAr: string;
    readonly rating: number;
    readonly text: string;
  }): Promise<ReviewUpsertResult> {
    this._savingReview.set(true);
    try {
      const created = await firstValueFrom(
        this.api.submitReview({
          artworkId: params.artworkId,
          orderId: params.orderId,
          rating: params.rating,
          text: params.text.trim(),
        }),
      );

      this.upsertLocalReview(created, params.titleEn, params.titleAr);
      this.toast.success(this.transloco.translate('orders.reviews.toastSubmitted'));
      return { ok: true, review: created };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      return { ok: false, errorMessage: message };
    } finally {
      this._savingReview.set(false);
    }
  }

  async editVerifiedReview(params: {
    readonly reviewId: string;
    readonly rating: number;
    readonly text: string;
  }): Promise<ReviewUpsertResult> {
    this._savingReview.set(true);
    try {
      const updated = await firstValueFrom(
        this.api.editReview(params.reviewId, {
          rating: params.rating,
          text: params.text.trim(),
        }),
      );

      const existing = this._reviewsByArtworkId()[updated.artworkId];
      this.upsertLocalReview(
        updated,
        existing?.artworkTitleEn ?? '',
        existing?.artworkTitleAr ?? '',
        existing?.artworkSlug ?? '',
      );
      this.toast.success(this.transloco.translate('orders.reviews.toastUpdated'));
      return { ok: true, review: updated };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      return { ok: false, errorMessage: message };
    } finally {
      this._savingReview.set(false);
    }
  }

  private upsertLocalReview(
    review: CustomerReviewDto,
    titleEn: string,
    titleAr: string,
    slug = '',
  ): void {
    const next: Record<string, CustomerReviewListItemDto> = {
      ...this._reviewsByArtworkId(),
      [review.artworkId]: {
        id: review.id,
        artworkId: review.artworkId,
        artworkSlug: slug,
        artworkTitleEn: titleEn,
        artworkTitleAr: titleAr,
        orderItemId: review.orderItemId,
        rating: review.rating,
        text: review.text,
        visibility: review.visibility,
        createdAtUtc: review.createdAtUtc,
        updatedAtUtc: review.updatedAtUtc,
      },
    };
    this._reviewsByArtworkId.set(next);
  }

  private async onRealtimeOrderEvent(orderId: string, toastOnChange: boolean): Promise<void> {
    if (this._listInitialized()) {
      void this.loadOrders(this._page(), { silent: true });
    }
    if (this._activeOrderId() === orderId) {
      await this.loadOrderDetail(orderId, { silent: true, toastOnStatusChange: toastOnChange });
    }
  }

  private syncSummaryFromDetail(detail: OrderDetailDto): void {
    const current = this._orders();
    if (!current.some((item) => item.id === detail.id)) {
      return;
    }
    this._orders.set(
      current.map((item) =>
        item.id === detail.id
          ? {
              ...item,
              status: detail.status,
              paymentStatus: detail.paymentStatus,
              amountPaid: detail.amountPaid,
              balanceDue: detail.balanceDue,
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
