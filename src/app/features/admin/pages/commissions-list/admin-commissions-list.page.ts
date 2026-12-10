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
import { CustomRequestStatus, type CustomRequestStatusValue } from '../../../../core/api';
import { LanguageService } from '../../../../core/i18n';
import { CairoDatePipe, MoneyPipe } from '../../../../shared/pipes';
import {
  UiBadgeComponent,
  UiEmptyStateComponent,
  UiErrorStateComponent,
  UiPaginationComponent,
  UiSelectComponent,
  type UiSelectOption,
  UiTableComponent,
} from '../../../../shared/ui';
import {
  commissionStatusKey,
  commissionStatusVariant,
} from '../../../account/commissions/data/commissions.models';
import { AdminCommissionsStore } from '../../data';

const COMMISSION_STATUS_VALUES: readonly CustomRequestStatusValue[] = [
  CustomRequestStatus.Submitted,
  CustomRequestStatus.Quoted,
  CustomRequestStatus.AwaitingDeposit,
  CustomRequestStatus.Converted,
  CustomRequestStatus.Declined,
  CustomRequestStatus.QuoteRejected,
  CustomRequestStatus.QuoteExpired,
  CustomRequestStatus.Withdrawn,
];

function parseStatus(raw: string | null): CustomRequestStatusValue | null {
  if (raw === null || raw.trim() === '') {
    return null;
  }
  const n = Number(raw);
  return Number.isInteger(n) ? (n as CustomRequestStatusValue) : null;
}

@Component({
  selector: 'app-admin-commissions-list-page',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoPipe,
    CairoDatePipe,
    MoneyPipe,
    UiBadgeComponent,
    UiEmptyStateComponent,
    UiErrorStateComponent,
    UiPaginationComponent,
    UiSelectComponent,
    UiTableComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-commissions-list.page.html',
  styleUrl: './admin-commissions-list.page.css',
})
export class AdminCommissionsListPageComponent {
  protected readonly store = inject(AdminCommissionsStore);
  protected readonly language = inject(LanguageService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly selectedStatus = signal('');
  protected readonly statusKey = commissionStatusKey;
  protected readonly statusVariant = commissionStatusVariant;

  protected readonly statusOptions = computed<readonly UiSelectOption[]>(() => {
    this.language.lang();
    return [
      { value: '', label: this.transloco.translate('admin.commissions.list.allStatuses') },
      ...COMMISSION_STATUS_VALUES.map((s) => ({
        value: String(s),
        label: this.transloco.translate(commissionStatusKey(s)),
      })),
    ];
  });

  constructor() {
    this.store.setListMounted(true);

    const sub = this.route.queryParamMap.subscribe((params) => {
      const statusRaw = params.get('status') ?? '';
      const page = Math.max(1, Number(params.get('page') ?? '1') || 1);
      const pageSize = Math.max(1, Number(params.get('pageSize') ?? '20') || 20);

      this.selectedStatus.set(statusRaw);
      void this.store.loadCommissions({
        status: parseStatus(statusRaw),
        page,
        pageSize,
      });
    });

    this.destroyRef.onDestroy(() => {
      this.store.setListMounted(false);
      sub.unsubscribe();
    });
  }

  protected onStatusChange(value: string): void {
    this.updateQueryParams({ status: value || null, page: 1 });
  }

  protected onPageChange(nextPage: number): void {
    this.updateQueryParams({ page: nextPage });
  }

  protected onPageSizeChange(nextSize: number): void {
    this.updateQueryParams({ pageSize: nextSize, page: 1 });
  }

  protected reload(): void {
    void this.store.loadCommissions();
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
