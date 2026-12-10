import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  PLATFORM_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  CreditCard,
  Download,
  LucideAngularModule,
  MapPin,
  MessageSquare,
  Package,
  Palette,
  Star,
  XCircle,
} from 'lucide-angular';
import { OrderType, PaymentMethod } from '../../../../../core/api';
import { type AppLanguage, LanguageService } from '../../../../../core/i18n';
import { BdiDirective } from '../../../../../shared/directives';
import { CairoDatePipe, MoneyPipe } from '../../../../../shared/pipes';
import {
  ConfirmDialogService,
  UiBadgeComponent,
  UiButtonComponent,
  UiEmptyStateComponent,
  UiErrorStateComponent,
  UiSkeletonComponent,
} from '../../../../../shared/ui';
import { OrderTimelineComponent } from '../../components/order-timeline/order-timeline.component';
import {
  ReviewFormModalComponent,
  type ReviewSubmitPayload,
} from '../../components/review-form-modal/review-form-modal.component';
import {
  type CustomerReviewListItemDto,
  type OrderItemDto,
  OrdersStore,
  canCustomerCancelOrder,
  canPayCommissionBalance,
  canRetryOrderPayment,
  canReviewOrder,
  cancelReasonKey,
  orderStatusKey,
  orderStatusVariant,
  orderTypeKey,
  paymentPurposeKey,
  paymentStatusKey,
  paymentStatusVariant,
  paymentTxStatusKey,
  paymentTxStatusVariant,
} from '../../data';

function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Customer Order Detail Page (`/:lang/account/orders/:id`, RenderMode.Client).
 * Implements FR-ORD-01, FR-CHK-05, FR-COM-08, FR-INV-01, FR-INV-02, FR-REV-01, BR-43.
 */
@Component({
  selector: 'app-order-detail-page',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    TranslocoPipe,
    LucideAngularModule,
    BdiDirective,
    CairoDatePipe,
    MoneyPipe,
    UiBadgeComponent,
    UiButtonComponent,
    UiEmptyStateComponent,
    UiErrorStateComponent,
    UiSkeletonComponent,
    OrderTimelineComponent,
    ReviewFormModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './order-detail.page.html',
  styleUrl: './order-detail.page.css',
})
export class OrderDetailPageComponent {
  protected readonly store = inject(OrdersStore);
  protected readonly language = inject(LanguageService);
  private readonly route = inject(ActivatedRoute);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly transloco = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  protected readonly OrderType = OrderType;
  protected readonly PaymentMethod = PaymentMethod;

  protected readonly BackIcon = ArrowLeft;
  protected readonly DownloadIcon = Download;
  protected readonly CardIcon = CreditCard;
  protected readonly ClockIcon = Clock;
  protected readonly MapPinIcon = MapPin;
  protected readonly CancelIcon = XCircle;
  protected readonly AlertIcon = AlertTriangle;
  protected readonly StarIcon = Star;
  protected readonly PaletteIcon = Palette;
  protected readonly PackageIcon = Package;
  protected readonly NoteIcon = MessageSquare;

  protected readonly statusKey = orderStatusKey;
  protected readonly statusVariant = orderStatusVariant;
  protected readonly paymentKey = paymentStatusKey;
  protected readonly paymentVariant = paymentStatusVariant;
  protected readonly typeKey = orderTypeKey;
  protected readonly purposeKey = paymentPurposeKey;
  protected readonly txStatusKey = paymentTxStatusKey;
  protected readonly txStatusVariant = paymentTxStatusVariant;
  protected readonly cancelReason = cancelReasonKey;

  protected readonly nowMs = signal(Date.now());
  protected readonly cancelNote = signal('');
  protected readonly cancelNoteOpen = signal(false);

  // Verified review modal state
  protected readonly reviewModalOpen = signal(false);
  protected readonly activeReviewItem = signal<OrderItemDto | null>(null);
  protected readonly reviewServerError = signal<string | null>(null);

  protected readonly order = this.store.selectedOrder;

  protected readonly canCancel = computed(() => {
    const current = this.order();
    return current ? canCustomerCancelOrder(current.status) : false;
  });

  protected readonly canRetryPayment = computed(() => {
    const current = this.order();
    return current ? canRetryOrderPayment(current, this.nowMs()) : false;
  });

  protected readonly canPayBalance = computed(() => {
    const current = this.order();
    return current ? canPayCommissionBalance(current) : false;
  });

  protected readonly isReviewEligibleOrder = computed(() => {
    const current = this.order();
    return current ? canReviewOrder(current) : false;
  });

  protected readonly reservationCountdown = computed(() => {
    const expires = this.order()?.reservationExpiresAtUtc;
    if (!expires || !this.canRetryPayment()) {
      return null;
    }
    const diff = Date.parse(expires) - this.nowMs();
    return diff > 0 ? formatCountdown(diff) : null;
  });

  protected readonly alternateLang = computed<AppLanguage>(() =>
    this.language.lang() === 'en' ? 'ar' : 'en',
  );

  protected readonly activeExistingReview = computed<CustomerReviewListItemDto | null>(() => {
    const item = this.activeReviewItem();
    return item ? this.store.reviewForArtwork(item.artworkId) : null;
  });

  protected readonly activeReviewArtworkTitle = computed(() => {
    const item = this.activeReviewItem();
    if (!item) {
      return '';
    }
    return this.language.isRtl() ? item.titleAr : item.titleEn;
  });

  private currentOrderId: string | null = null;

  constructor() {
    const paramSub = this.route.paramMap.subscribe((params) => {
      const id = params.get('id');
      this.currentOrderId = id;
      if (id && this.isBrowser) {
        void this.store.loadOrderDetail(id);
      }
    });

    let timerId: ReturnType<typeof setInterval> | null = null;
    if (this.isBrowser) {
      timerId = setInterval(() => {
        if (this.order()?.reservationExpiresAtUtc) {
          this.nowMs.set(Date.now());
        }
      }, 1000);
    }

    this.destroyRef.onDestroy(() => {
      paramSub.unsubscribe();
      if (timerId !== null) {
        clearInterval(timerId);
      }
      this.store.clearOrderDetail();
    });
  }

  protected retryLoad(): void {
    if (this.currentOrderId) {
      void this.store.loadOrderDetail(this.currentOrderId);
    }
  }

  protected async onInitiatePayment(): Promise<void> {
    const current = this.order();
    if (!current) {
      return;
    }
    await this.store.initiateOnlinePayment(current.id);
  }

  protected async onDownloadInvoice(lang: AppLanguage): Promise<void> {
    const current = this.order();
    if (!current) {
      return;
    }
    await this.store.downloadInvoice(current.id, current.orderNumber, lang);
  }

  protected async onCancelOrder(): Promise<void> {
    const current = this.order();
    if (!current || !this.canCancel()) {
      return;
    }

    const isPaid = current.amountPaid > 0;
    const confirmed = await this.confirmDialog.confirm({
      eyebrow: this.transloco.translate('orders.cancel.eyebrow'),
      title: this.transloco.translate('orders.cancel.confirmTitle', {
        orderNumber: current.orderNumber,
      }),
      message: this.transloco.translate(
        isPaid ? 'orders.cancel.confirmMessagePaid' : 'orders.cancel.confirmMessageUnpaid',
      ),
      confirmLabel: this.transloco.translate('orders.cancel.confirmCta'),
      cancelLabel: this.transloco.translate('common.cancel'),
      variant: 'danger',
    });

    if (!confirmed) {
      return;
    }

    const ok = await this.store.cancelOrder(current.id, this.cancelNote().trim() || null);
    if (ok) {
      this.cancelNote.set('');
      this.cancelNoteOpen.set(false);
    }
  }

  protected existingReviewForItem(item: OrderItemDto): CustomerReviewListItemDto | null {
    return this.store.reviewForArtwork(item.artworkId);
  }

  protected openReviewModal(item: OrderItemDto): void {
    if (!item.artworkId || !this.isReviewEligibleOrder()) {
      return;
    }
    this.activeReviewItem.set(item);
    this.reviewServerError.set(null);
    this.reviewModalOpen.set(true);
  }

  protected async onReviewSubmitted(payload: ReviewSubmitPayload): Promise<void> {
    const currentOrder = this.order();
    const item = this.activeReviewItem();
    if (!currentOrder || !item?.artworkId) {
      return;
    }

    this.reviewServerError.set(null);
    const existing = this.activeExistingReview();

    const result = existing
      ? await this.store.editVerifiedReview({
          reviewId: existing.id,
          rating: payload.rating,
          text: payload.text,
        })
      : await this.store.submitVerifiedReview({
          artworkId: item.artworkId,
          orderId: currentOrder.id,
          titleEn: item.titleEn,
          titleAr: item.titleAr,
          rating: payload.rating,
          text: payload.text,
        });

    if (result.ok) {
      this.reviewModalOpen.set(false);
      this.activeReviewItem.set(null);
    } else if (result.errorMessage) {
      this.reviewServerError.set(result.errorMessage);
    }
  }
}
