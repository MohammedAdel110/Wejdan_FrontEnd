import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  InjectionToken,
  PLATFORM_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  LucideAngularModule,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  XCircle,
} from 'lucide-angular';
import { firstValueFrom, merge } from 'rxjs';
import { filter } from 'rxjs/operators';
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PaymentTransactionStatus,
} from '../../../../core/api';
import {
  AppHttpError,
  ErrorTranslationService,
  isAppHttpError,
} from '../../../../core/error-handling';
import { LanguageService } from '../../../../core/i18n';
import { RealtimeService } from '../../../../core/signalr';
import { BdiDirective } from '../../../../shared/directives';
import { CairoDatePipe, MoneyPipe } from '../../../../shared/pipes';
import {
  ToastService,
  UiBadgeComponent,
  UiButtonComponent,
  UiEmptyStateComponent,
  UiErrorStateComponent,
  UiSkeletonComponent,
} from '../../../../shared/ui';
import {
  BROWSER_REDIRECT_FN,
  CheckoutApiService,
  OrderDetailDto,
  OrderItemDto,
  PENDING_PAYMENT_ORDER_STORAGE_KEY,
} from '../../data';

export interface PaymentResultPollConfig {
  readonly fastIntervalMs: number;
  readonly slowIntervalMs: number;
  readonly fastTickCount: number;
  readonly maxElapsedMs: number;
  readonly countdownTickMs: number;
}

export const PAYMENT_RESULT_POLL_CONFIG = new InjectionToken<PaymentResultPollConfig>(
  'PAYMENT_RESULT_POLL_CONFIG',
  {
    providedIn: 'root',
    factory: () => ({
      fastIntervalMs: 2500,
      slowIntervalMs: 4000,
      fastTickCount: 6,
      maxElapsedMs: 45_000,
      countdownTickMs: 1000,
    }),
  },
);

export type PaymentResultViewState =
  | 'loading'
  | 'error'
  | 'not_found'
  | 'verifying'
  | 'confirmed'
  | 'awaiting_retry'
  | 'expired'
  | 'anomaly';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function extractFileNameFromDisposition(header: string | null, fallback: string): string {
  if (!header) {
    return fallback;
  }
  const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1]);
    } catch {
      return utf8Match[1];
    }
  }
  const basicMatch = /filename="?([^";]+)"?/i.exec(header);
  return basicMatch?.[1]?.trim() || fallback;
}

/**
 * Webhook-Verified Payment Result & Live Retry Page (`/:lang/payment/result`, RenderMode.Client).
 *
 * Security invariant (FR-CHK-04 / Section 15):
 * NEVER trusts browser redirect query parameters (`success`, `pending`, `error_occured`,
 * `txn_response_code`, `hmac`). Always verifies authoritative order & payment state via
 * `GET /api/v1/me/orders/{id}` + live `RealtimeService` SignalR events.
 */
@Component({
  selector: 'app-payment-result-page',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoPipe,
    LucideAngularModule,
    BdiDirective,
    MoneyPipe,
    CairoDatePipe,
    UiBadgeComponent,
    UiButtonComponent,
    UiEmptyStateComponent,
    UiErrorStateComponent,
    UiSkeletonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './payment-result.page.html',
  styleUrl: './payment-result.page.css',
})
export class PaymentResultPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly checkoutApi = inject(CheckoutApiService);
  private readonly realtime = inject(RealtimeService);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);
  private readonly errorTranslator = inject(ErrorTranslationService);
  private readonly redirectFn = inject(BROWSER_REDIRECT_FN);
  private readonly pollConfig = inject(PAYMENT_RESULT_POLL_CONFIG);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  protected readonly language = inject(LanguageService);

  protected readonly PaymentMethod = PaymentMethod;
  protected readonly PaymentStatus = PaymentStatus;

  protected readonly CheckIcon = CheckCircle2;
  protected readonly ClockIcon = Clock;
  protected readonly CardIcon = CreditCard;
  protected readonly RefreshIcon = RefreshCw;
  protected readonly DownloadIcon = Download;
  protected readonly ShieldCheckIcon = ShieldCheck;
  protected readonly ShieldAlertIcon = ShieldAlert;
  protected readonly AlertIcon = AlertTriangle;
  protected readonly ExpiredIcon = XCircle;
  protected readonly BagIcon = ShoppingBag;
  protected readonly ArrowIcon = ArrowRight;

  protected readonly loading = signal(true);
  protected readonly refreshing = signal(false);
  protected readonly retryingPayment = signal(false);
  protected readonly downloadingInvoice = signal(false);
  protected readonly loadError = signal<AppHttpError | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly order = signal<OrderDetailDto | null>(null);
  protected readonly resolvedOrderId = signal<string | null>(null);
  protected readonly pollingActive = signal(false);
  protected readonly nowMs = signal(Date.now());
  protected readonly initFailedHint = signal(false);
  protected readonly liveAnnouncement = signal('');

  private pollTimerId: ReturnType<typeof setTimeout> | null = null;
  private countdownIntervalId: ReturnType<typeof setInterval> | null = null;
  private pollStartedAtMs = 0;
  private pollAttemptCount = 0;
  private destroyed = false;

  protected readonly remainingSeconds = computed(() => {
    const expiresUtc = this.order()?.reservationExpiresAtUtc;
    if (!expiresUtc) {
      return null;
    }
    const expiresMs = Date.parse(expiresUtc);
    if (Number.isNaN(expiresMs)) {
      return null;
    }
    return Math.max(0, Math.floor((expiresMs - this.nowMs()) / 1000));
  });

  protected readonly formattedCountdown = computed(() => {
    const secs = this.remainingSeconds();
    if (secs === null) {
      return null;
    }
    const minutes = Math.floor(secs / 60);
    const seconds = secs % 60;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  });

  protected readonly isReservationExpired = computed(() => {
    const o = this.order();
    if (!o) {
      return false;
    }
    if (o.paymentStatus === PaymentStatus.Expired || o.status === OrderStatus.Cancelled) {
      return true;
    }
    const remaining = this.remainingSeconds();
    return (
      o.paymentStatus === PaymentStatus.AwaitingPayment && remaining !== null && remaining <= 0
    );
  });

  protected readonly latestFailedAttempt = computed(() => {
    const payments = this.order()?.payments;
    if (!payments || payments.length === 0) {
      return null;
    }
    return (
      [...payments]
        .filter((p) => p.status === PaymentTransactionStatus.Failed)
        .sort((a, b) => Date.parse(b.createdAtUtc) - Date.parse(a.createdAtUtc))[0] ?? null
    );
  });

  /**
   * Authoritative UI state strictly derived from `GET /api/v1/me/orders/{id}` — NEVER from URL params.
   */
  protected readonly viewState = computed<PaymentResultViewState>(() => {
    if (this.loading()) {
      return 'loading';
    }
    if (this.loadError()) {
      return 'error';
    }
    const o = this.order();
    if (!o) {
      return 'not_found';
    }

    if (
      o.paymentStatus === PaymentStatus.RefundPending ||
      o.paymentStatus === PaymentStatus.Refunded
    ) {
      return 'anomaly';
    }

    if (o.paymentStatus === PaymentStatus.Paid || o.paymentStatus === PaymentStatus.PartiallyPaid) {
      return 'confirmed';
    }

    if (o.paymentMethod === PaymentMethod.Cod && o.status !== OrderStatus.Cancelled) {
      return 'confirmed';
    }

    if (this.isReservationExpired()) {
      return 'expired';
    }

    if (o.paymentStatus === PaymentStatus.AwaitingPayment) {
      if (this.initFailedHint() || !this.pollingActive()) {
        return 'awaiting_retry';
      }
      return 'verifying';
    }

    return 'expired';
  });

  protected readonly canDownloadInvoice = computed(() => {
    const state = this.viewState();
    return state === 'confirmed' && this.order() !== null;
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.stopPolling();
      this.stopCountdown();
    });

    if (this.isBrowser) {
      this.subscribeToRealtimeEvents();
      void this.initializeVerification();
    }
  }

  protected getItemTitle(item: OrderItemDto): string {
    return this.language.isRtl() ? item.titleAr || item.titleEn : item.titleEn || item.titleAr;
  }

  protected getGovernorateName(order: OrderDetailDto): string {
    return this.language.isRtl()
      ? order.governorateNameAr || order.governorateNameEn
      : order.governorateNameEn || order.governorateNameAr;
  }

  protected async checkStatusNow(): Promise<void> {
    const id = this.resolvedOrderId();
    if (!id || this.refreshing()) {
      return;
    }
    this.actionError.set(null);
    this.refreshing.set(true);
    try {
      await this.fetchAuthoritativeOrder(id, false);
    } finally {
      this.refreshing.set(false);
    }
  }

  /**
   * FR-CHK-05: Initiates a fresh Paymob intention for an `AwaitingPayment` order
   * while its 30-minute reservation is still active (`POST /api/v1/me/orders/{id}/payments`).
   */
  protected async retryOnlinePayment(): Promise<void> {
    const currentOrder = this.order();
    if (!currentOrder || this.retryingPayment() || this.isReservationExpired()) {
      return;
    }

    this.actionError.set(null);
    this.retryingPayment.set(true);

    try {
      const initiation = await firstValueFrom(this.checkoutApi.retryOrderPayment(currentOrder.id));
      this.storePendingPaymentOrderId(currentOrder.id);
      this.redirectFn(initiation.checkoutUrl);
    } catch (err: unknown) {
      if (isAppHttpError(err)) {
        this.actionError.set(err.message);
        if (
          err.code === 'RESERVATION_EXPIRED' ||
          err.code === 'PAYMENT_ALREADY_SUCCEEDED' ||
          err.code === 'ORDER_NOT_PAYABLE'
        ) {
          await this.fetchAuthoritativeOrder(currentOrder.id, false);
        }
      } else {
        this.actionError.set(this.errorTranslator.translate('PAYMENT_GATEWAY_UNAVAILABLE'));
      }
      this.retryingPayment.set(false);
    }
  }

  protected async downloadInvoice(): Promise<void> {
    const currentOrder = this.order();
    if (!currentOrder || this.downloadingInvoice()) {
      return;
    }

    this.downloadingInvoice.set(true);
    this.actionError.set(null);

    try {
      const lang = this.language.lang();
      const response = await firstValueFrom(
        this.checkoutApi.downloadInvoice(currentOrder.id, lang),
      );
      const blob = response.body;
      if (!blob) {
        throw new Error('Empty invoice response');
      }

      const fallbackName = `wejdan-invoice-${currentOrder.orderNumber}.pdf`;
      const fileName = extractFileNameFromDisposition(
        response.headers.get('Content-Disposition'),
        fallbackName,
      );

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      anchor.rel = 'noopener';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err: unknown) {
      const message = isAppHttpError(err)
        ? err.message
        : this.errorTranslator.translate('INTERNAL_SERVER_ERROR');
      this.toast.error(message);
    } finally {
      this.downloadingInvoice.set(false);
    }
  }

  protected retryInitialLoad(): void {
    void this.initializeVerification();
  }

  private async initializeVerification(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    this.actionError.set(null);
    this.stopPolling();
    this.stopCountdown();

    const params = this.route.snapshot.queryParamMap;
    // Note: Intentionally ignoring Paymob redirect status params (`success`, `pending`,
    // `error_occured`, `txn_response_code`, `hmac`) — server truth only (FR-CHK-04).
    this.initFailedHint.set(params.get('initFailed') === '1');

    const orderId = await this.resolveOrderIdFromContext(
      params.get('orderId'),
      params.get('merchant_order_id') ?? params.get('special_reference'),
    );

    if (this.destroyed) {
      return;
    }

    if (!orderId) {
      this.resolvedOrderId.set(null);
      this.order.set(null);
      this.loading.set(false);
      return;
    }

    this.resolvedOrderId.set(orderId);
    await this.fetchAuthoritativeOrder(orderId, true);
  }

  private async resolveOrderIdFromContext(
    queryOrderId: string | null,
    merchantOrderId: string | null,
  ): Promise<string | null> {
    const trimmedQueryId = queryOrderId?.trim();
    if (trimmedQueryId && UUID_PATTERN.test(trimmedQueryId)) {
      return trimmedQueryId;
    }

    const storedId = this.readPendingPaymentOrderId();
    if (storedId && UUID_PATTERN.test(storedId)) {
      return storedId;
    }

    const merchantRef = merchantOrderId?.trim();
    if (merchantRef) {
      try {
        const page = await firstValueFrom(this.checkoutApi.listMyOrders(1, 25));
        const matched = page.items.find(
          (summary) =>
            merchantRef === summary.orderNumber ||
            merchantRef.startsWith(`${summary.orderNumber}-`),
        );
        if (matched) {
          return matched.id;
        }
      } catch {
        // Fall through cleanly if order list lookup fails
      }
    }

    return null;
  }

  private async fetchAuthoritativeOrder(orderId: string, isInitial: boolean): Promise<void> {
    try {
      const detail = await firstValueFrom(this.checkoutApi.getMyOrderById(orderId));
      if (this.destroyed) {
        return;
      }

      this.order.set(detail);
      this.loadError.set(null);
      this.nowMs.set(Date.now());

      if (isInitial) {
        this.loading.set(false);
      }

      this.syncPostFetchLifecycle(detail, isInitial);
    } catch (err: unknown) {
      if (this.destroyed) {
        return;
      }
      if (isInitial) {
        this.loading.set(false);
        if (isAppHttpError(err)) {
          if (err.status === 404 || err.code === 'ORDER_NOT_FOUND') {
            this.order.set(null);
            this.clearPendingPaymentOrderId();
          } else {
            this.loadError.set(err);
          }
        } else {
          this.loadError.set({
            status: 0,
            code: 'NETWORK_ERROR',
            message: this.errorTranslator.translate('NETWORK_ERROR'),
            fieldErrors: {},
            extensions: {},
          });
        }
      }
    }
  }

  private syncPostFetchLifecycle(detail: OrderDetailDto, isInitial: boolean): void {
    const isTerminal =
      detail.paymentStatus === PaymentStatus.Paid ||
      detail.paymentStatus === PaymentStatus.PartiallyPaid ||
      detail.paymentStatus === PaymentStatus.Expired ||
      detail.paymentStatus === PaymentStatus.RefundPending ||
      detail.paymentStatus === PaymentStatus.Refunded ||
      detail.status === OrderStatus.Cancelled ||
      detail.paymentMethod === PaymentMethod.Cod;

    if (isTerminal) {
      this.stopPolling();
      this.stopCountdown();
      this.clearPendingPaymentOrderId();

      if (
        detail.paymentStatus === PaymentStatus.Paid ||
        detail.paymentStatus === PaymentStatus.PartiallyPaid ||
        (detail.paymentMethod === PaymentMethod.Cod && detail.status !== OrderStatus.Cancelled)
      ) {
        this.liveAnnouncement.set(
          this.transloco.translate('paymentResult.a11y.confirmed', {
            orderNumber: detail.orderNumber,
          }),
        );
      }
      return;
    }

    // Order is still AwaitingPayment — maintain countdown & bounded polling
    this.startCountdown(detail.id);

    if (isInitial && !this.initFailedHint() && !this.isReservationExpired()) {
      this.startBoundedPolling(detail.id);
    }
  }

  private subscribeToRealtimeEvents(): void {
    const sub = merge(
      this.realtime.paymentConfirmed$.pipe(filter((evt) => evt.orderId === this.resolvedOrderId())),
      this.realtime.orderStatusChanged$.pipe(
        filter((evt) => evt.orderId === this.resolvedOrderId()),
      ),
      this.realtime.paymentAnomaly$.pipe(
        filter((evt) => !evt.orderId || evt.orderId === this.resolvedOrderId()),
      ),
      this.realtime.reconnected$.pipe(filter(() => Boolean(this.resolvedOrderId()))),
    ).subscribe(() => {
      const id = this.resolvedOrderId();
      if (id && !this.destroyed) {
        void this.fetchAuthoritativeOrder(id, false);
      }
    });

    this.destroyRef.onDestroy(() => sub.unsubscribe());
  }

  private startBoundedPolling(orderId: string): void {
    this.stopPolling();
    this.pollingActive.set(true);
    this.pollStartedAtMs = Date.now();
    this.pollAttemptCount = 0;
    this.scheduleNextPoll(orderId);
  }

  private scheduleNextPoll(orderId: string): void {
    if (this.destroyed || !this.pollingActive()) {
      return;
    }

    const elapsed = Date.now() - this.pollStartedAtMs;
    if (elapsed >= this.pollConfig.maxElapsedMs) {
      this.stopPolling();
      return;
    }

    const delayMs =
      this.pollAttemptCount < this.pollConfig.fastTickCount
        ? this.pollConfig.fastIntervalMs
        : this.pollConfig.slowIntervalMs;

    this.pollTimerId = setTimeout(() => {
      this.pollAttemptCount += 1;
      void this.fetchAuthoritativeOrder(orderId, false).then(() => {
        if (
          !this.destroyed &&
          this.pollingActive() &&
          this.order()?.paymentStatus === PaymentStatus.AwaitingPayment &&
          !this.isReservationExpired()
        ) {
          this.scheduleNextPoll(orderId);
        }
      });
    }, delayMs);
  }

  private stopPolling(): void {
    if (this.pollTimerId !== null) {
      clearTimeout(this.pollTimerId);
      this.pollTimerId = null;
    }
    this.pollingActive.set(false);
  }

  private startCountdown(orderId: string): void {
    if (this.countdownIntervalId !== null) {
      return;
    }
    this.countdownIntervalId = setInterval(() => {
      this.nowMs.set(Date.now());
      const remaining = this.remainingSeconds();
      if (remaining !== null && remaining <= 0) {
        this.stopCountdown();
        this.stopPolling();
        void this.fetchAuthoritativeOrder(orderId, false);
      }
    }, this.pollConfig.countdownTickMs);
  }

  private stopCountdown(): void {
    if (this.countdownIntervalId !== null) {
      clearInterval(this.countdownIntervalId);
      this.countdownIntervalId = null;
    }
  }

  private storePendingPaymentOrderId(orderId: string): void {
    if (!this.isBrowser) {
      return;
    }
    try {
      sessionStorage.setItem(PENDING_PAYMENT_ORDER_STORAGE_KEY, orderId);
    } catch {
      // Ignore storage errors
    }
  }

  private readPendingPaymentOrderId(): string | null {
    if (!this.isBrowser) {
      return null;
    }
    try {
      return sessionStorage.getItem(PENDING_PAYMENT_ORDER_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  private clearPendingPaymentOrderId(): void {
    if (!this.isBrowser) {
      return;
    }
    try {
      sessionStorage.removeItem(PENDING_PAYMENT_ORDER_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
}
