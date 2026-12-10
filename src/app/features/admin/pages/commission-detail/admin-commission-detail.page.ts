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
  ArrowLeft,
  ArrowRight,
  LucideAngularModule,
  Maximize2,
  RefreshCw,
  XCircle,
} from 'lucide-angular';
import { CustomQuoteStatus, CustomRequestStatus } from '../../../../core/api';
import { LanguageService } from '../../../../core/i18n';
import { CairoDatePipe, MoneyPipe } from '../../../../shared/pipes';
import {
  UiBadgeComponent,
  UiButtonComponent,
  UiEmptyStateComponent,
  UiErrorStateComponent,
  UiModalComponent,
  UiSkeletonComponent,
} from '../../../../shared/ui';
import {
  commissionStatusKey,
  commissionStatusVariant,
  computeRemainingPaintingBalance,
  quoteStatusKey,
  quoteStatusVariant,
} from '../../../account/commissions/data/commissions.models';
import { AdminDeclineCommissionModalComponent } from '../../components/admin-decline-commission-modal/admin-decline-commission-modal.component';
import { AdminQuoteFormComponent } from '../../components/admin-quote-form/admin-quote-form.component';
import {
  AdminCommissionsStore,
  canAdminDeclineCommission,
  canAdminQuoteCommission,
} from '../../data';

@Component({
  selector: 'app-admin-commission-detail-page',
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
    UiModalComponent,
    UiSkeletonComponent,
    AdminQuoteFormComponent,
    AdminDeclineCommissionModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-commission-detail.page.html',
  styleUrl: './admin-commission-detail.page.css',
})
export class AdminCommissionDetailPageComponent {
  protected readonly store = inject(AdminCommissionsStore);
  protected readonly language = inject(LanguageService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly CustomRequestStatus = CustomRequestStatus;
  protected readonly CustomQuoteStatus = CustomQuoteStatus;

  protected readonly BackIcon = ArrowLeft;
  protected readonly ArrowIcon = ArrowRight;
  protected readonly ExpandIcon = Maximize2;
  protected readonly RefreshIcon = RefreshCw;
  protected readonly DeclineIcon = XCircle;

  protected readonly imageFailed = signal(false);
  protected readonly imageModalOpen = signal(false);
  protected readonly declineModalOpen = signal(false);

  protected readonly statusKey = commissionStatusKey;
  protected readonly statusVariant = commissionStatusVariant;
  protected readonly quoteKey = quoteStatusKey;
  protected readonly quoteVariant = quoteStatusVariant;
  protected readonly remainingBalance = computeRemainingPaintingBalance;

  private activeId: string | null = null;

  protected readonly canQuote = computed(() => {
    const req = this.store.selectedCommission();
    return req ? canAdminQuoteCommission(req.status) : false;
  });

  protected readonly canDecline = computed(() => {
    const req = this.store.selectedCommission();
    return req ? canAdminDeclineCommission(req.status) : false;
  });

  protected readonly sortedQuotes = computed(() => {
    const req = this.store.selectedCommission();
    if (!req) {
      return [];
    }
    return [...req.quotes].sort((a, b) => b.version - a.version);
  });

  constructor() {
    const sub = this.route.paramMap.subscribe((params) => {
      const id = params.get('id');
      this.activeId = id;
      this.imageFailed.set(false);
      this.imageModalOpen.set(false);
      this.declineModalOpen.set(false);
      if (id) {
        void this.store.loadCommissionDetail(id);
      }
    });

    this.destroyRef.onDestroy(() => {
      sub.unsubscribe();
      this.store.clearCommissionDetail();
    });
  }

  protected reload(): void {
    if (this.activeId) {
      this.imageFailed.set(false);
      void this.store.loadCommissionDetail(this.activeId);
    }
  }

  protected refreshSignedUrl(): void {
    this.reload();
  }
}
