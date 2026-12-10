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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  ImageOff,
  Lock,
  LucideAngularModule,
  Palette,
  RefreshCw,
  Trash2,
} from 'lucide-angular';
import { CustomRequestStatus } from '../../../../../core/api';
import { LanguageService } from '../../../../../core/i18n';
import { BdiDirective } from '../../../../../shared/directives';
import { CairoDatePipe } from '../../../../../shared/pipes';
import {
  ConfirmDialogService,
  UiBadgeComponent,
  UiButtonComponent,
  UiEmptyStateComponent,
  UiErrorStateComponent,
  UiSkeletonComponent,
} from '../../../../../shared/ui';
import { ApproveQuoteModalComponent } from '../../components/approve-quote-modal/approve-quote-modal.component';
import { CommissionQuoteCardComponent } from '../../components/commission-quote-card/commission-quote-card.component';
import {
  CommissionsStore,
  type CustomQuoteDto,
  commissionStatusKey,
  commissionStatusVariant,
  findPayableActiveQuote,
} from '../../data';

/**
 * Customer Commission Detail & Quote Decision Page (`/:lang/account/commissions/:id`).
 * Implements FR-COM-02, FR-COM-05, FR-COM-06, FR-COM-07, FR-COM-08.
 */
@Component({
  selector: 'app-commission-detail-page',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoPipe,
    LucideAngularModule,
    BdiDirective,
    CairoDatePipe,
    UiBadgeComponent,
    UiButtonComponent,
    UiEmptyStateComponent,
    UiErrorStateComponent,
    UiSkeletonComponent,
    CommissionQuoteCardComponent,
    ApproveQuoteModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './commission-detail.page.html',
  styleUrl: './commission-detail.page.css',
})
export class CommissionDetailPageComponent {
  protected readonly store = inject(CommissionsStore);
  protected readonly language = inject(LanguageService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly transloco = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  protected readonly CustomRequestStatus = CustomRequestStatus;

  protected readonly BackIcon = ArrowLeft;
  protected readonly ArrowIcon = ArrowRight;
  protected readonly PaletteIcon = Palette;
  protected readonly LockIcon = Lock;
  protected readonly RefreshIcon = RefreshCw;
  protected readonly ImageOffIcon = ImageOff;
  protected readonly CheckIcon = CheckCircle2;
  protected readonly AlertIcon = AlertTriangle;
  protected readonly CardIcon = CreditCard;
  protected readonly WithdrawIcon = Trash2;

  protected readonly statusKey = commissionStatusKey;
  protected readonly statusVariant = commissionStatusVariant;

  protected readonly nowMs = signal(Date.now());
  protected readonly imageLoadFailed = signal(false);
  protected readonly approveModalOpen = signal(false);
  protected readonly quoteToApprove = signal<CustomQuoteDto | null>(null);

  protected readonly commission = this.store.selectedCommission;

  protected readonly payableQuote = computed(() => {
    const current = this.commission();
    return current ? findPayableActiveQuote(current, this.nowMs()) : null;
  });

  protected readonly canWithdraw = computed(
    () => this.commission()?.status === CustomRequestStatus.Submitted,
  );

  protected readonly isAwaitingDeposit = computed(() => {
    const current = this.commission();
    return current?.status === CustomRequestStatus.AwaitingDeposit && !!current.orderId;
  });

  protected readonly isConverted = computed(() => {
    const current = this.commission();
    return current?.status === CustomRequestStatus.Converted && !!current.orderId;
  });

  protected readonly isDeclined = computed(
    () => this.commission()?.status === CustomRequestStatus.Declined,
  );

  private currentRequestId: string | null = null;

  constructor() {
    const paramSub = this.route.paramMap.subscribe((params) => {
      const id = params.get('id');
      this.currentRequestId = id;
      this.imageLoadFailed.set(false);
      if (id && this.isBrowser) {
        void this.store.loadCommissionDetail(id);
      }
    });

    let timerId: ReturnType<typeof setInterval> | null = null;
    if (this.isBrowser) {
      timerId = setInterval(() => {
        if (this.commission()?.status === CustomRequestStatus.Quoted) {
          this.nowMs.set(Date.now());
        }
      }, 1000);
    }

    this.destroyRef.onDestroy(() => {
      paramSub.unsubscribe();
      if (timerId !== null) {
        clearInterval(timerId);
      }
      this.store.clearCommissionDetail();
    });
  }

  protected retryLoad(): void {
    if (this.currentRequestId) {
      this.imageLoadFailed.set(false);
      void this.store.loadCommissionDetail(this.currentRequestId);
    }
  }

  protected onReferenceImageError(): void {
    this.imageLoadFailed.set(true);
  }

  protected openApproveModal(quote: CustomQuoteDto): void {
    this.quoteToApprove.set(quote);
    this.approveModalOpen.set(true);
  }

  protected async onApproveConfirmed(addressId: string): Promise<void> {
    const current = this.commission();
    const quote = this.quoteToApprove();
    if (!current || !quote) {
      return;
    }

    const outcome = await this.store.approveQuoteAndPayDeposit(
      current.id,
      addressId,
      quote.version,
    );

    if (outcome.kind === 'redirected') {
      this.approveModalOpen.set(false);
    } else if (outcome.kind === 'init_failed') {
      this.approveModalOpen.set(false);
      await this.router.navigate(this.language.link('payment', 'result'), {
        queryParams: { orderId: outcome.order.id, initFailed: '1' },
      });
    }
  }

  protected async onContinueDepositPayment(): Promise<void> {
    const orderId = this.commission()?.orderId;
    if (!orderId) {
      return;
    }
    await this.store.retryDepositPayment(orderId);
  }

  protected async onRejectQuote(): Promise<void> {
    const current = this.commission();
    if (!current || !this.payableQuote()) {
      return;
    }

    const confirmed = await this.confirmDialog.confirm({
      eyebrow: this.transloco.translate('commissions.reject.eyebrow'),
      title: this.transloco.translate('commissions.reject.title'),
      message: this.transloco.translate('commissions.reject.message'),
      confirmLabel: this.transloco.translate('commissions.reject.confirmCta'),
      cancelLabel: this.transloco.translate('common.cancel'),
      variant: 'danger',
    });

    if (!confirmed) {
      return;
    }

    await this.store.rejectQuote(current.id);
  }

  protected async onWithdrawRequest(): Promise<void> {
    const current = this.commission();
    if (!current || !this.canWithdraw()) {
      return;
    }

    const confirmed = await this.confirmDialog.confirm({
      eyebrow: this.transloco.translate('commissions.withdraw.eyebrow'),
      title: this.transloco.translate('commissions.withdraw.title'),
      message: this.transloco.translate('commissions.withdraw.message'),
      confirmLabel: this.transloco.translate('commissions.withdraw.confirmCta'),
      cancelLabel: this.transloco.translate('common.cancel'),
      variant: 'danger',
    });

    if (!confirmed) {
      return;
    }

    await this.store.withdrawCommission(current.id);
  }
}
