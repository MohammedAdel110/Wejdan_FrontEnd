import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, PLATFORM_ID, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  ArrowRight,
  CreditCard,
  LucideAngularModule,
  Package,
  Palette,
  ShoppingBag,
} from 'lucide-angular';
import { OrderStatus, OrderType } from '../../../../../core/api';
import { LanguageService } from '../../../../../core/i18n';
import { BdiDirective } from '../../../../../shared/directives';
import { CairoDatePipe, MoneyPipe } from '../../../../../shared/pipes';
import {
  UiBadgeComponent,
  UiButtonComponent,
  UiEmptyStateComponent,
  UiErrorStateComponent,
  UiPaginationComponent,
  UiSkeletonComponent,
} from '../../../../../shared/ui';
import {
  type OrderFilterTab,
  OrdersStore,
  orderStatusKey,
  orderStatusVariant,
  orderTypeKey,
  paymentStatusKey,
  paymentStatusVariant,
} from '../../data';

/**
 * Customer Orders History Page (`/:lang/account/orders`, RenderMode.Client, `FR-ORD-01`).
 */
@Component({
  selector: 'app-orders-list-page',
  standalone: true,
  imports: [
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
    UiPaginationComponent,
    UiSkeletonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './orders-list.page.html',
  styleUrl: './orders-list.page.css',
})
export class OrdersListPageComponent {
  protected readonly store = inject(OrdersStore);
  protected readonly language = inject(LanguageService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  protected readonly OrderStatus = OrderStatus;
  protected readonly OrderType = OrderType;

  protected readonly PackageIcon = Package;
  protected readonly PaletteIcon = Palette;
  protected readonly ArrowIcon = ArrowRight;
  protected readonly CardIcon = CreditCard;
  protected readonly BagIcon = ShoppingBag;

  protected readonly statusKey = orderStatusKey;
  protected readonly statusVariant = orderStatusVariant;
  protected readonly paymentKey = paymentStatusKey;
  protected readonly paymentVariant = paymentStatusVariant;
  protected readonly typeKey = orderTypeKey;

  protected readonly filterTabs: readonly {
    readonly id: OrderFilterTab;
    readonly labelKey: string;
  }[] = [
    { id: 'all', labelKey: 'orders.filters.all' },
    { id: 'active', labelKey: 'orders.filters.active' },
    { id: 'completed', labelKey: 'orders.filters.completed' },
    { id: 'cancelled', labelKey: 'orders.filters.cancelled' },
  ];

  constructor() {
    if (this.isBrowser) {
      void this.store.loadOrders(this.store.page());
    }
  }

  protected selectTab(tab: OrderFilterTab): void {
    this.store.setFilterTab(tab);
  }

  protected onPageChange(nextPage: number): void {
    this.store.goToPage(nextPage);
  }

  protected retry(): void {
    void this.store.loadOrders(this.store.page());
  }
}
