import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  LucideAngularModule,
  RotateCcw,
  XCircle,
} from 'lucide-angular';
import { OrderStatus, PaymentMethod, PaymentStatus } from '../../../../core/api';
import { type AppLanguage, LanguageService } from '../../../../core/i18n';
import { CairoDatePipe, MoneyPipe } from '../../../../shared/pipes';
import {
  UiBadgeComponent,
  UiButtonComponent,
  UiEmptyStateComponent,
  UiErrorStateComponent,
  UiFieldComponent,
  UiInputComponent,
  UiSkeletonComponent,
} from '../../../../shared/ui';
import {
  ORDER_TIMELINE_STEPS,
  cancelReasonKey,
  orderStatusKey,
  orderStatusVariant,
  orderTypeKey,
  paymentPurposeKey,
  paymentStatusKey,
  paymentStatusVariant,
  paymentTxStatusKey,
  paymentTxStatusVariant,
} from '../../../account/orders/data/orders.models';
import { AdminCancelOrderModalComponent } from '../../components/admin-cancel-order-modal/admin-cancel-order-modal.component';
import { AdminRefundModalComponent } from '../../components/admin-refund-modal/admin-refund-modal.component';
import {
  AdminOrdersStore,
  canAdminCancelOrder,
  canAdminRecordRefund,
  getNextOrderStatusStep,
} from '../../data';

@Component({
  selector: 'app-admin-order-detail-page',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoPipe,
    LucideAngularModule,
    CairoDatePipe,
    MoneyPipe,
    UiBadgeComponent,
    UiButtonComponent,
    UiEmptyStateComponent,
    UiErrorStateComponent,
    UiFieldComponent,
    UiInputComponent,
    UiSkeletonComponent,
    AdminCancelOrderModalComponent,
    AdminRefundModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-order-detail.page.html',
  styleUrl: './admin-order-detail.page.css',
})
export class AdminOrderDetailPageComponent {
  protected readonly store = inject(AdminOrdersStore);
  protected readonly language = inject(LanguageService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly OrderStatus = OrderStatus;
  protected readonly PaymentStatus = PaymentStatus;
  protected readonly PaymentMethod = PaymentMethod;
  protected readonly timelineSteps = ORDER_TIMELINE_STEPS;

  protected readonly BackIcon = ArrowLeft;
  protected readonly DownloadIcon = Download;
  protected readonly RefundIcon = RotateCcw;
  protected readonly CancelIcon = XCircle;
  protected readonly AlertIcon = AlertTriangle;
  protected readonly CheckIcon = CheckCircle2;

  protected readonly transitionNote = signal('');
  protected readonly cancelModalOpen = signal(false);
  protected readonly refundModalOpen = signal(false);

  protected readonly statusKey = orderStatusKey;
  protected readonly statusVariant = orderStatusVariant;
  protected readonly payKey = paymentStatusKey;
  protected readonly payVariant = paymentStatusVariant;
  protected readonly typeKey = orderTypeKey;
  protected readonly purposeKey = paymentPurposeKey;
  protected readonly txStatusKey = paymentTxStatusKey;
  protected readonly txStatusVariant = paymentTxStatusVariant;

  private activeId: string | null = null;

  protected readonly nextStep = computed(() => {
    const order = this.store.selectedOrder();
    return order ? getNextOrderStatusStep(order) : null;
  });

  protected readonly canCancel = computed(() => {
    const order = this.store.selectedOrder();
    return order ? canAdminCancelOrder(order.status) : false;
  });

  protected readonly canRecordRefund = computed(() => {
    const order = this.store.selectedOrder();
    return order ? canAdminRecordRefund(order) : false;
  });

  protected readonly cancelReasonLabelKey = computed(() => {
    const order = this.store.selectedOrder();
    return order ? cancelReasonKey(order.cancelReasonCode) : null;
  });

  constructor() {
    const sub = this.route.paramMap.subscribe((params) => {
      const id = params.get('id');
      this.activeId = id;
      this.transitionNote.set('');
      if (id) {
        void this.store.loadOrderDetail(id);
      }
    });

    this.destroyRef.onDestroy(() => {
      sub.unsubscribe();
      this.store.clearOrderDetail();
    });
  }

  protected reload(): void {
    if (this.activeId) {
      void this.store.loadOrderDetail(this.activeId);
    }
  }

  protected async advanceStatus(): Promise<void> {
    const order = this.store.selectedOrder();
    const step = this.nextStep();
    if (!order || !step || !step.enabled) {
      return;
    }

    const result = await this.store.advanceStatus(
      order.id,
      step.targetStatus,
      this.transitionNote(),
    );
    if (result.ok) {
      this.transitionNote.set('');
    }
  }

  protected downloadInvoice(lang: AppLanguage): void {
    const order = this.store.selectedOrder();
    if (!order) {
      return;
    }
    void this.store.downloadInvoice(order.id, order.orderNumber, lang);
  }
}
