import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  Ban,
  Eye,
  LucideAngularModule,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldOff,
} from 'lucide-angular';
import { UserStatus } from '../../../../core/api';
import { BdiDirective } from '../../../../shared/directives';
import { CairoDatePipe } from '../../../../shared/pipes';
import {
  UiBadgeComponent,
  UiButtonComponent,
  UiEmptyStateComponent,
  UiErrorStateComponent,
  UiFieldComponent,
  UiInputComponent,
  UiModalComponent,
  UiPaginationComponent,
  UiTableComponent,
  UiTextareaComponent,
} from '../../../../shared/ui';
import { convertArabicDigitsToWestern } from '../../../../shared/validators';
import {
  type BanCustomerRequest,
  type CustomerSearchParams,
  type CustomerSummaryDto,
  SuperCustomersStore,
  customerStatusKey,
  customerStatusVariant,
} from '../../data';
import { SuperBanCustomerModalComponent } from './super-ban-customer-modal.component';
import { SuperCustomerDetailModalComponent } from './super-customer-detail-modal.component';

export type CustomerRiskFilter = 'all' | 'flagged' | 'codBlocked' | 'banned';

@Component({
  selector: 'app-super-customers-page',
  standalone: true,
  imports: [
    TranslocoPipe,
    LucideAngularModule,
    BdiDirective,
    CairoDatePipe,
    UiBadgeComponent,
    UiButtonComponent,
    UiEmptyStateComponent,
    UiErrorStateComponent,
    UiFieldComponent,
    UiInputComponent,
    UiModalComponent,
    UiPaginationComponent,
    UiTableComponent,
    UiTextareaComponent,
    SuperBanCustomerModalComponent,
    SuperCustomerDetailModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './super-customers.page.html',
  styleUrl: './super-customers.page.css',
})
export class SuperCustomersPageComponent {
  protected readonly store = inject(SuperCustomersStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly UserStatus = UserStatus;
  protected readonly statusKey = customerStatusKey;
  protected readonly statusVariant = customerStatusVariant;

  protected readonly RefreshIcon = RefreshCw;
  protected readonly SearchIcon = Search;
  protected readonly EyeIcon = Eye;
  protected readonly ShieldOffIcon = ShieldOff;
  protected readonly ShieldCheckIcon = ShieldCheck;
  protected readonly BanIcon = Ban;

  protected readonly searchQuery = signal('');
  protected readonly activeFilter = signal<CustomerRiskFilter>('all');
  protected readonly currentPage = signal(1);
  protected readonly currentPageSize = signal(25);

  protected readonly detailOpen = signal(false);
  protected readonly banningCustomer = signal<CustomerSummaryDto | null>(null);
  protected readonly banServerError = signal<string | null>(null);

  protected readonly codModalTarget = signal<{
    readonly customer: CustomerSummaryDto;
    readonly nextCodBlocked: boolean;
  } | null>(null);
  protected readonly codReason = signal('');
  protected readonly codError = signal<string | null>(null);

  protected readonly unbanTarget = signal<CustomerSummaryDto | null>(null);
  protected readonly unbanReason = signal('');
  protected readonly unbanError = signal<string | null>(null);

  protected readonly filterChips: readonly {
    readonly id: CustomerRiskFilter;
    readonly key: string;
  }[] = [
    { id: 'all', key: 'super.customers.filters.all' },
    { id: 'flagged', key: 'super.customers.filters.flagged' },
    { id: 'codBlocked', key: 'super.customers.filters.codBlocked' },
    { id: 'banned', key: 'super.customers.filters.banned' },
  ];

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const q = convertArabicDigitsToWestern(params.get('q') ?? '').trim();
      const filterParam = params.get('filter') as CustomerRiskFilter | null;
      const filter: CustomerRiskFilter =
        filterParam === 'flagged' || filterParam === 'codBlocked' || filterParam === 'banned'
          ? filterParam
          : 'all';
      const page = Math.max(1, Number(params.get('page')) || 1);

      this.searchQuery.set(q);
      this.activeFilter.set(filter);
      this.currentPage.set(page);

      void this.store.load(this.buildParams(q, filter, page, this.currentPageSize()));
    });
  }

  protected refresh(): void {
    void this.store.load(
      this.buildParams(
        this.searchQuery(),
        this.activeFilter(),
        this.currentPage(),
        this.currentPageSize(),
      ),
    );
  }

  protected onSearchInput(value: string): void {
    this.searchQuery.set(convertArabicDigitsToWestern(value));
  }

  protected applySearch(): void {
    this.syncQueryParams(this.searchQuery().trim(), this.activeFilter(), 1);
  }

  protected selectFilter(filter: CustomerRiskFilter): void {
    this.syncQueryParams(this.searchQuery().trim(), filter, 1);
  }

  protected onPageChange(page: number): void {
    this.syncQueryParams(this.searchQuery().trim(), this.activeFilter(), page);
  }

  protected onPageSizeChange(pageSize: number): void {
    this.currentPageSize.set(pageSize);
    void this.store.load(this.buildParams(this.searchQuery(), this.activeFilter(), 1, pageSize));
  }

  protected async openDetail(customer: CustomerSummaryDto): Promise<void> {
    this.store.clearDetail();
    this.detailOpen.set(true);
    await this.store.loadDetail(customer.id);
  }

  protected closeDetail(): void {
    this.detailOpen.set(false);
    this.store.clearDetail();
  }

  protected async onFlagAdded(reason: string): Promise<void> {
    const detail = this.store.detail();
    if (!detail) {
      return;
    }
    await this.store.flagCustomer(detail.id, { reason });
  }

  protected async onFlagResolved(evt: {
    readonly flagId: string;
    readonly resolution: string;
  }): Promise<void> {
    const detail = this.store.detail();
    if (!detail) {
      return;
    }
    await this.store.resolveFlag(detail.id, evt.flagId, evt.resolution);
  }

  protected openCodModal(customer: CustomerSummaryDto, nextCodBlocked: boolean): void {
    this.codModalTarget.set({ customer, nextCodBlocked });
    this.codReason.set('');
    this.codError.set(null);
  }

  protected closeCodModal(): void {
    this.codModalTarget.set(null);
    this.codReason.set('');
    this.codError.set(null);
  }

  protected async submitCodBlock(): Promise<void> {
    const target = this.codModalTarget();
    if (!target) {
      return;
    }
    const trimmed = this.codReason().trim();
    if (!trimmed) {
      this.codError.set(this.transloco.translate('super.common.reasonRequired'));
      return;
    }
    const res = await this.store.setCodBlock(target.customer.id, {
      codBlocked: target.nextCodBlocked,
      reason: trimmed,
    });
    if (res.ok) {
      this.closeCodModal();
    } else if (res.errorMessage) {
      this.codError.set(res.errorMessage);
    }
  }

  protected openBanModal(customer: CustomerSummaryDto): void {
    this.banningCustomer.set(customer);
    this.banServerError.set(null);
  }

  protected closeBanModal(): void {
    this.banningCustomer.set(null);
    this.banServerError.set(null);
  }

  protected async submitBan(request: BanCustomerRequest): Promise<void> {
    const target = this.banningCustomer();
    if (!target) {
      return;
    }
    const res = await this.store.banCustomer(target.id, request);
    if (res.ok) {
      this.closeBanModal();
    } else if (res.errorMessage) {
      this.banServerError.set(res.errorMessage);
    }
  }

  protected openUnbanModal(customer: CustomerSummaryDto): void {
    this.unbanTarget.set(customer);
    this.unbanReason.set('');
    this.unbanError.set(null);
  }

  protected closeUnbanModal(): void {
    this.unbanTarget.set(null);
    this.unbanReason.set('');
    this.unbanError.set(null);
  }

  protected async submitUnban(): Promise<void> {
    const target = this.unbanTarget();
    if (!target) {
      return;
    }
    const trimmed = this.unbanReason().trim();
    if (!trimmed) {
      this.unbanError.set(this.transloco.translate('super.common.reasonRequired'));
      return;
    }
    const res = await this.store.unbanCustomer(target.id, { reason: trimmed });
    if (res.ok) {
      this.closeUnbanModal();
    } else if (res.errorMessage) {
      this.unbanError.set(res.errorMessage);
    }
  }

  private buildParams(
    q: string,
    filter: CustomerRiskFilter,
    page: number,
    pageSize: number,
  ): CustomerSearchParams {
    return {
      q: q || undefined,
      status: filter === 'banned' ? UserStatus.Banned : undefined,
      isFlagged: filter === 'flagged' ? true : undefined,
      codBlocked: filter === 'codBlocked' ? true : undefined,
      page,
      pageSize,
    };
  }

  private syncQueryParams(q: string, filter: CustomerRiskFilter, page: number): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        q: q || null,
        filter: filter === 'all' ? null : filter,
        page: page > 1 ? page : null,
      },
      queryParamsHandling: 'merge',
    });
  }
}
