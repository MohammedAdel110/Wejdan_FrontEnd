import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  LucideAngularModule,
  Package,
  Palette,
  Radio,
  RefreshCw,
} from 'lucide-angular';
import { CustomRequestStatus, OrderStatus, PaymentStatus } from '../../../../core/api';
import { LanguageService } from '../../../../core/i18n';
import { CairoDatePipe, MoneyPipe } from '../../../../shared/pipes';
import {
  UiBadgeComponent,
  type UiBadgeVariant,
  UiButtonComponent,
  UiEmptyStateComponent,
  UiErrorStateComponent,
  UiFieldComponent,
  UiModalComponent,
  UiSkeletonComponent,
  UiTextareaComponent,
} from '../../../../shared/ui';
import {
  orderStatusKey,
  orderStatusVariant,
  paymentStatusKey,
  paymentStatusVariant,
} from '../../../account/orders/data/orders.models';
import {
  AdminDashboardStore,
  type AdminLiveEventKind,
  AdminLiveService,
  type PaymentAnomalyDto,
} from '../../data';

@Component({
  selector: 'app-admin-dashboard-page',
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
    UiModalComponent,
    UiSkeletonComponent,
    UiTextareaComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-dashboard.page.html',
  styleUrl: './admin-dashboard.page.css',
})
export class AdminDashboardPageComponent {
  protected readonly store = inject(AdminDashboardStore);
  protected readonly adminLive = inject(AdminLiveService);
  protected readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly OrderStatus = OrderStatus;
  protected readonly PaymentStatus = PaymentStatus;
  protected readonly CustomRequestStatus = CustomRequestStatus;

  protected readonly OrdersIcon = Package;
  protected readonly ClockIcon = Clock;
  protected readonly CommissionsIcon = Palette;
  protected readonly AlertIcon = AlertTriangle;
  protected readonly ArrowIcon = ArrowRight;
  protected readonly RefreshIcon = RefreshCw;
  protected readonly RadioIcon = Radio;

  protected readonly resolvingAnomaly = signal<PaymentAnomalyDto | null>(null);
  protected readonly resolveNote = signal('');
  protected readonly resolveError = signal<string | null>(null);

  protected readonly statusKey = orderStatusKey;
  protected readonly statusVariant = orderStatusVariant;
  protected readonly payKey = paymentStatusKey;
  protected readonly payVariant = paymentStatusVariant;

  constructor() {
    this.store.setMounted(true);
    void this.store.load();

    this.destroyRef.onDestroy(() => {
      this.store.setMounted(false);
    });
  }

  protected refresh(): void {
    void this.store.load();
  }

  protected openResolveModal(anomaly: PaymentAnomalyDto): void {
    this.resolvingAnomaly.set(anomaly);
    this.resolveNote.set('');
    this.resolveError.set(null);
  }

  protected closeResolveModal(): void {
    this.resolvingAnomaly.set(null);
    this.resolveNote.set('');
    this.resolveError.set(null);
  }

  protected async submitResolveAnomaly(): Promise<void> {
    const target = this.resolvingAnomaly();
    if (!target) {
      return;
    }

    const trimmed = this.resolveNote().trim();
    if (!trimmed) {
      this.resolveError.set(
        this.transloco.translate('admin.dashboard.anomalies.resolveNoteRequired'),
      );
      return;
    }

    this.resolveError.set(null);
    const result = await this.store.resolveAnomaly(target.id, trimmed);
    if (result.ok) {
      this.closeResolveModal();
    } else if (result.errorMessage) {
      this.resolveError.set(result.errorMessage);
    }
  }

  protected feedBadgeVariant(kind: AdminLiveEventKind): UiBadgeVariant {
    switch (kind) {
      case 'orderCreated':
        return 'info';
      case 'commissionSubmitted':
        return 'info';
      case 'paymentConfirmed':
        return 'success';
      case 'paymentAnomaly':
        return 'danger';
      case 'orderStatusChanged':
      default:
        return 'neutral';
    }
  }

  protected feedTitleKey(kind: AdminLiveEventKind): string {
    switch (kind) {
      case 'orderCreated':
        return 'admin.live.orderCreatedTitle';
      case 'commissionSubmitted':
        return 'admin.live.commissionSubmittedTitle';
      case 'paymentConfirmed':
        return 'admin.live.paymentConfirmedTitle';
      case 'paymentAnomaly':
        return 'admin.live.paymentAnomalyTitle';
      case 'orderStatusChanged':
      default:
        return 'admin.live.orderStatusChangedTitle';
    }
  }

  protected feedBodyKey(kind: AdminLiveEventKind): string {
    switch (kind) {
      case 'commissionSubmitted':
        return 'admin.live.commissionSubmittedMsg';
      case 'paymentConfirmed':
        return 'admin.live.paymentConfirmedMsg';
      case 'paymentAnomaly':
        return 'admin.live.paymentAnomalyMsg';
      default:
        return 'admin.live.orderCreatedTitle';
    }
  }
}
