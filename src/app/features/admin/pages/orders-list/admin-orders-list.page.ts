import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { LucideAngularModule, Search, X } from 'lucide-angular';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import {
  OrderStatus,
  type OrderStatusValue,
  PaymentMethod,
  type PaymentMethodValue,
  PaymentStatus,
  type PaymentStatusValue,
} from '../../../../core/api';
import { LanguageService } from '../../../../core/i18n';
import { CairoDatePipe, MoneyPipe } from '../../../../shared/pipes';
import {
  UiBadgeComponent,
  UiButtonComponent,
  UiEmptyStateComponent,
  UiErrorStateComponent,
  UiInputComponent,
  UiPaginationComponent,
  UiSelectComponent,
  type UiSelectOption,
  UiTableComponent,
} from '../../../../shared/ui';
import {
  orderStatusKey,
  orderStatusVariant,
  orderTypeKey,
  paymentStatusKey,
  paymentStatusVariant,
} from '../../../account/orders/data/orders.models';
import { type AdminOrderFilterParams, AdminOrdersStore, splitOrderSearchQuery } from '../../data';

type FilterChipKey =
  'search' | 'status' | 'paymentStatus' | 'paymentMethod' | 'governorateId' | 'from' | 'to';

interface ActiveFilterChip {
  readonly key: FilterChipKey;
  readonly label: string;
}

const ORDER_STATUS_VALUES: readonly OrderStatusValue[] = [
  OrderStatus.Pending,
  OrderStatus.Confirmed,
  OrderStatus.InProgress,
  OrderStatus.Ready,
  OrderStatus.Shipped,
  OrderStatus.Delivered,
  OrderStatus.Cancelled,
];

const PAYMENT_STATUS_VALUES: readonly PaymentStatusValue[] = [
  PaymentStatus.Unpaid,
  PaymentStatus.AwaitingPayment,
  PaymentStatus.PartiallyPaid,
  PaymentStatus.Paid,
  PaymentStatus.Expired,
  PaymentStatus.RefundPending,
  PaymentStatus.Refunded,
];

function parseOptionalEnum<T extends number>(raw: string | null): T | null {
  if (raw === null || raw.trim() === '') {
    return null;
  }
  const n = Number(raw);
  return Number.isInteger(n) ? (n as T) : null;
}

@Component({
  selector: 'app-admin-orders-list-page',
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
    UiInputComponent,
    UiPaginationComponent,
    UiSelectComponent,
    UiTableComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-orders-list.page.html',
  styleUrl: './admin-orders-list.page.css',
})
export class AdminOrdersListPageComponent {
  protected readonly store = inject(AdminOrdersStore);
  protected readonly language = inject(LanguageService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly PaymentStatus = PaymentStatus;
  protected readonly PaymentMethod = PaymentMethod;
  protected readonly SearchIcon = Search;
  protected readonly CloseIcon = X;

  protected readonly searchText = signal('');
  protected readonly selectedStatus = signal('');
  protected readonly selectedPaymentStatus = signal('');
  protected readonly selectedPaymentMethod = signal('');
  protected readonly selectedGovernorateId = signal('');
  protected readonly fromDate = signal('');
  protected readonly toDate = signal('');

  protected readonly statusKey = orderStatusKey;
  protected readonly statusVariant = orderStatusVariant;
  protected readonly payKey = paymentStatusKey;
  protected readonly payVariant = paymentStatusVariant;
  protected readonly typeKey = orderTypeKey;

  private readonly searchSubject = new Subject<string>();

  protected readonly statusOptions = computed<readonly UiSelectOption[]>(() => {
    this.language.lang();
    return [
      { value: '', label: this.transloco.translate('admin.orders.list.allStatuses') },
      ...ORDER_STATUS_VALUES.map((s) => ({
        value: String(s),
        label: this.transloco.translate(orderStatusKey(s)),
      })),
    ];
  });

  protected readonly paymentStatusOptions = computed<readonly UiSelectOption[]>(() => {
    this.language.lang();
    return [
      { value: '', label: this.transloco.translate('admin.orders.list.allPaymentStatuses') },
      ...PAYMENT_STATUS_VALUES.map((s) => ({
        value: String(s),
        label: this.transloco.translate(paymentStatusKey(s)),
      })),
    ];
  });

  protected readonly paymentMethodOptions = computed<readonly UiSelectOption[]>(() => {
    this.language.lang();
    return [
      { value: '', label: this.transloco.translate('admin.orders.list.allMethods') },
      {
        value: String(PaymentMethod.Online),
        label: this.transloco.translate('admin.orders.list.methodOnline'),
      },
      {
        value: String(PaymentMethod.Cod),
        label: this.transloco.translate('admin.orders.list.methodCod'),
      },
    ];
  });

  protected readonly governorateOptions = computed<readonly UiSelectOption[]>(() => {
    const isRtl = this.language.isRtl();
    return [
      { value: '', label: this.transloco.translate('admin.orders.list.allGovernorates') },
      ...this.store.governorates().map((g) => ({
        value: g.id,
        label: isRtl ? g.nameAr : g.nameEn,
      })),
    ];
  });

  protected readonly activeChips = computed<readonly ActiveFilterChip[]>(() => {
    this.language.lang();
    const chips: ActiveFilterChip[] = [];

    if (this.searchText().trim()) {
      chips.push({ key: 'search', label: this.searchText().trim() });
    }
    const st = parseOptionalEnum<OrderStatusValue>(this.selectedStatus());
    if (st !== null) {
      chips.push({ key: 'status', label: this.transloco.translate(orderStatusKey(st)) });
    }
    const ps = parseOptionalEnum<PaymentStatusValue>(this.selectedPaymentStatus());
    if (ps !== null) {
      chips.push({ key: 'paymentStatus', label: this.transloco.translate(paymentStatusKey(ps)) });
    }
    const pm = parseOptionalEnum<PaymentMethodValue>(this.selectedPaymentMethod());
    if (pm !== null) {
      chips.push({
        key: 'paymentMethod',
        label: this.transloco.translate(
          pm === PaymentMethod.Cod
            ? 'admin.orders.list.methodCod'
            : 'admin.orders.list.methodOnline',
        ),
      });
    }
    const govId = this.selectedGovernorateId();
    if (govId) {
      const gov = this.store.governorates().find((g) => g.id === govId);
      if (gov) {
        chips.push({
          key: 'governorateId',
          label: this.language.isRtl() ? gov.nameAr : gov.nameEn,
        });
      }
    }
    if (this.fromDate()) {
      chips.push({
        key: 'from',
        label: `${this.transloco.translate('admin.orders.list.fromDate')}: ${this.fromDate()}`,
      });
    }
    if (this.toDate()) {
      chips.push({
        key: 'to',
        label: `${this.transloco.translate('admin.orders.list.toDate')}: ${this.toDate()}`,
      });
    }

    return chips;
  });

  constructor() {
    this.store.setListMounted(true);
    void this.store.ensureGovernoratesLoaded();

    const searchSub = this.searchSubject
      .pipe(debounceTime(350), distinctUntilChanged())
      .subscribe((term) => {
        this.updateQueryParams({ search: term.trim() || null, page: 1 });
      });

    const querySub = this.route.queryParamMap.subscribe((params) => {
      const search = params.get('search') ?? params.get('orderNumber') ?? params.get('phone') ?? '';
      const statusRaw = params.get('status') ?? '';
      const payStatusRaw = params.get('paymentStatus') ?? '';
      const methodRaw = params.get('paymentMethod') ?? '';
      const govId = params.get('governorateId') ?? '';
      const from = params.get('from') ?? '';
      const to = params.get('to') ?? '';
      const page = Math.max(1, Number(params.get('page') ?? '1') || 1);
      const pageSize = Math.max(1, Number(params.get('pageSize') ?? '20') || 20);

      this.searchText.set(search);
      this.selectedStatus.set(statusRaw);
      this.selectedPaymentStatus.set(payStatusRaw);
      this.selectedPaymentMethod.set(methodRaw);
      this.selectedGovernorateId.set(govId);
      this.fromDate.set(from);
      this.toDate.set(to);

      const split = splitOrderSearchQuery(search);
      const filter: AdminOrderFilterParams = {
        status: parseOptionalEnum<OrderStatusValue>(statusRaw),
        paymentStatus: parseOptionalEnum<PaymentStatusValue>(payStatusRaw),
        paymentMethod: parseOptionalEnum<PaymentMethodValue>(methodRaw),
        governorateId: govId || null,
        fromUtc: from ? `${from}T00:00:00Z` : null,
        toUtc: to ? `${to}T23:59:59Z` : null,
        orderNumber: params.get('orderNumber') || split.orderNumber,
        phone: params.get('phone') || split.phone,
        page,
        pageSize,
      };

      void this.store.loadOrders(filter);
    });

    this.destroyRef.onDestroy(() => {
      this.store.setListMounted(false);
      searchSub.unsubscribe();
      querySub.unsubscribe();
      this.searchSubject.complete();
    });
  }

  protected onSearchInput(value: string): void {
    this.searchText.set(value);
    this.searchSubject.next(value);
  }

  protected onFilterChange(
    key: 'status' | 'paymentStatus' | 'paymentMethod' | 'governorateId',
    value: string,
  ): void {
    this.updateQueryParams({ [key]: value || null, page: 1 });
  }

  protected onDateChange(key: 'from' | 'to', event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.updateQueryParams({ [key]: value || null, page: 1 });
  }

  protected clearSingleFilter(key: FilterChipKey): void {
    if (key === 'search') {
      this.searchText.set('');
      this.updateQueryParams({ search: null, orderNumber: null, phone: null, page: 1 });
      return;
    }
    this.updateQueryParams({ [key]: null, page: 1 });
  }

  protected resetAllFilters(): void {
    this.searchText.set('');
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {},
      replaceUrl: true,
    });
  }

  protected onPageChange(nextPage: number): void {
    this.updateQueryParams({ page: nextPage });
  }

  protected onPageSizeChange(nextSize: number): void {
    this.updateQueryParams({ pageSize: nextSize, page: 1 });
  }

  protected reload(): void {
    void this.store.loadOrders();
  }

  private updateQueryParams(patch: Record<string, string | number | null>): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: patch,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
