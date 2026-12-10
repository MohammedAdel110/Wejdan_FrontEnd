import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { debounceTime, firstValueFrom, merge } from 'rxjs';
import { PaymentAnomalyStatus, PaymentStatus } from '../../../core/api';
import {
  type AppHttpError,
  ErrorTranslationService,
  isAppHttpError,
} from '../../../core/error-handling';
import { RealtimeService } from '../../../core/signalr';
import { ToastService } from '../../../shared/ui';
import { AdminDashboardApiService } from './admin-dashboard-api.service';
import { AdminOrdersApiService } from './admin-orders-api.service';
import type { AdminDashboardDto, OrderSummaryDto, PaymentAnomalyDto } from './admin.models';

export interface AnomalyResolveResult {
  readonly ok: boolean;
  readonly errorMessage?: string;
}

/**
 * Signal-based store for Store Admin Live Dashboard (`/:lang/admin`, `FR-ADM-01`, `FR-NTF-02`).
 * Coordinates authoritative REST dashboard metrics, recent orders, refund-pending counter,
 * open payment anomalies, and debounced SignalR auto-refetching.
 */
@Injectable({ providedIn: 'root' })
export class AdminDashboardStore {
  private readonly dashboardApi = inject(AdminDashboardApiService);
  private readonly ordersApi = inject(AdminOrdersApiService);
  private readonly realtime = inject(RealtimeService);
  private readonly errorTranslator = inject(ErrorTranslationService);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly _metrics = signal<AdminDashboardDto | null>(null);
  private readonly _recentOrders = signal<readonly OrderSummaryDto[]>([]);
  private readonly _openAnomalies = signal<readonly PaymentAnomalyDto[]>([]);
  private readonly _openAnomaliesCount = signal(0);
  private readonly _refundPendingCount = signal(0);
  private readonly _loading = signal(false);
  private readonly _refreshing = signal(false);
  private readonly _error = signal<AppHttpError | null>(null);
  private readonly _initialized = signal(false);
  private readonly _resolvingAnomalyId = signal<string | null>(null);
  private readonly _mounted = signal(false);

  readonly metrics = this._metrics.asReadonly();
  readonly recentOrders = this._recentOrders.asReadonly();
  readonly openAnomalies = this._openAnomalies.asReadonly();
  readonly openAnomaliesCount = this._openAnomaliesCount.asReadonly();
  readonly refundPendingCount = this._refundPendingCount.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly refreshing = this._refreshing.asReadonly();
  readonly error = this._error.asReadonly();
  readonly initialized = this._initialized.asReadonly();
  readonly resolvingAnomalyId = this._resolvingAnomalyId.asReadonly();

  readonly totalAttentionCount = computed(
    () => this._openAnomaliesCount() + this._refundPendingCount(),
  );

  constructor() {
    const realtimeRefresh$ = merge(
      this.realtime.metricsInvalidated$,
      this.realtime.orderCreated$,
      this.realtime.commissionSubmitted$,
      this.realtime.paymentConfirmed$,
      this.realtime.paymentAnomaly$,
      this.realtime.orderStatusChanged$,
      this.realtime.reconnected$,
    ).pipe(debounceTime(350));

    const sub = realtimeRefresh$.subscribe(() => {
      if (this._mounted()) {
        void this.load({ silent: true });
      }
    });

    this.destroyRef.onDestroy(() => {
      sub.unsubscribe();
    });
  }

  setMounted(mounted: boolean): void {
    this._mounted.set(mounted);
  }

  async load(options?: { readonly silent?: boolean }): Promise<void> {
    const silent = options?.silent ?? false;

    if (silent) {
      this._refreshing.set(true);
    } else {
      this._loading.set(true);
      this._error.set(null);
    }

    try {
      const [metrics, recentPage, refundPendingPage, anomaliesPage] = await Promise.all([
        firstValueFrom(this.dashboardApi.getDashboard()),
        firstValueFrom(this.ordersApi.listOrders({ page: 1, pageSize: 6 })),
        firstValueFrom(
          this.ordersApi.listOrders({
            paymentStatus: PaymentStatus.RefundPending,
            page: 1,
            pageSize: 1,
          }),
        ),
        firstValueFrom(
          this.dashboardApi.listPaymentAnomalies({
            status: PaymentAnomalyStatus.Open,
            page: 1,
            pageSize: 5,
          }),
        ),
      ]);

      this._metrics.set(metrics);
      this._recentOrders.set(recentPage.items);
      this._refundPendingCount.set(refundPendingPage.totalCount);
      this._openAnomalies.set(anomaliesPage.items);
      this._openAnomaliesCount.set(anomaliesPage.totalCount);
      this._initialized.set(true);
      this._error.set(null);
    } catch (err: unknown) {
      if (!silent) {
        this._error.set(this.toAppError(err));
      }
    } finally {
      this._loading.set(false);
      this._refreshing.set(false);
    }
  }

  async resolveAnomaly(anomalyId: string, resolutionNote: string): Promise<AnomalyResolveResult> {
    if (this._resolvingAnomalyId()) {
      return { ok: false };
    }

    this._resolvingAnomalyId.set(anomalyId);
    try {
      await firstValueFrom(this.dashboardApi.resolvePaymentAnomaly(anomalyId, resolutionNote));
      this._openAnomalies.update((list) => list.filter((item) => item.id !== anomalyId));
      this._openAnomaliesCount.update((count) => Math.max(0, count - 1));
      this.toast.success(this.transloco.translate('admin.dashboard.anomalies.resolvedToast'));
      return { ok: true };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      return {
        ok: false,
        errorMessage: this.errorTranslator.translate(appErr.code, appErr.message),
      };
    } finally {
      this._resolvingAnomalyId.set(null);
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
