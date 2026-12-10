import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  BarChart3,
  LucideAngularModule,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-angular';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { PromoDiscountType } from '../../../../core/api';
import { LanguageService } from '../../../../core/i18n';
import { CairoDatePipe, MoneyPipe } from '../../../../shared/pipes';
import {
  ConfirmDialogService,
  UiBadgeComponent,
  UiButtonComponent,
  UiEmptyStateComponent,
  UiErrorStateComponent,
  UiInputComponent,
  UiModalComponent,
  UiPaginationComponent,
  UiSelectComponent,
  type UiSelectOption,
  UiTableComponent,
} from '../../../../shared/ui';
import { AdminPromoModalComponent } from '../../components/admin-promo-modal/admin-promo-modal.component';
import {
  type AdminPromoCodeDto,
  AdminPromosStore,
  type ScheduleLifecycleStatus,
  getScheduleLifecycleStatus,
  promoScopeKey,
  scheduleStatusVariant,
} from '../../data';

type PromoStatusFilter = 'all' | ScheduleLifecycleStatus;

@Component({
  selector: 'app-admin-promos-page',
  standalone: true,
  imports: [
    TranslocoPipe,
    LucideAngularModule,
    CairoDatePipe,
    MoneyPipe,
    UiBadgeComponent,
    UiButtonComponent,
    UiEmptyStateComponent,
    UiErrorStateComponent,
    UiInputComponent,
    UiModalComponent,
    UiPaginationComponent,
    UiSelectComponent,
    UiTableComponent,
    AdminPromoModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-promos.page.html',
  styleUrl: './admin-promos.page.css',
})
export class AdminPromosPageComponent {
  protected readonly store = inject(AdminPromosStore);
  protected readonly language = inject(LanguageService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly transloco = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly PromoDiscountType = PromoDiscountType;
  protected readonly PlusIcon = Plus;
  protected readonly SearchIcon = Search;
  protected readonly EditIcon = Pencil;
  protected readonly TrashIcon = Trash2;
  protected readonly SparklesIcon = Sparkles;
  protected readonly ChartIcon = BarChart3;

  protected readonly scopeKey = promoScopeKey;
  protected readonly lifecycleStatus = getScheduleLifecycleStatus;
  protected readonly lifecycleVariant = scheduleStatusVariant;

  protected readonly searchText = signal('');
  protected readonly statusFilter = signal<PromoStatusFilter>('all');
  protected readonly modalOpen = signal(false);
  protected readonly editingPromo = signal<AdminPromoCodeDto | null>(null);
  protected readonly usageModalOpen = signal(false);

  private readonly searchSubject = new Subject<string>();

  protected readonly statusOptions = computed<readonly UiSelectOption[]>(() => {
    this.language.lang();
    return [
      { value: 'all', label: this.transloco.translate('admin.promos.filters.all') },
      { value: 'live', label: this.transloco.translate('admin.schedule.live') },
      { value: 'scheduled', label: this.transloco.translate('admin.schedule.scheduled') },
      { value: 'expired', label: this.transloco.translate('admin.schedule.expired') },
      { value: 'inactive', label: this.transloco.translate('admin.schedule.inactive') },
    ];
  });

  protected readonly visiblePromos = computed(() => {
    const filter = this.statusFilter();
    const list = this.store.promos();
    if (filter === 'all') {
      return list;
    }
    return list.filter((p) => getScheduleLifecycleStatus(p) === filter);
  });

  constructor() {
    void this.store.load({ page: 1, pageSize: 25 });

    const sub = this.searchSubject
      .pipe(debounceTime(350), distinctUntilChanged())
      .subscribe((term) => {
        void this.store.load({
          ...this.store.filter(),
          q: term.trim() || null,
          page: 1,
        });
      });

    this.destroyRef.onDestroy(() => {
      sub.unsubscribe();
      this.searchSubject.complete();
    });
  }

  protected onSearchInput(value: string): void {
    this.searchText.set(value);
    this.searchSubject.next(value);
  }

  protected onStatusFilterChange(value: string): void {
    const next = (value as PromoStatusFilter) || 'all';
    this.statusFilter.set(next);
    const isActiveParam = next === 'inactive' ? false : next === 'all' ? null : true;
    void this.store.load({
      ...this.store.filter(),
      isActive: isActiveParam,
      page: 1,
    });
  }

  protected openCreate(): void {
    this.editingPromo.set(null);
    this.modalOpen.set(true);
  }

  protected openEdit(promo: AdminPromoCodeDto): void {
    this.editingPromo.set(promo);
    this.modalOpen.set(true);
  }

  protected async openUsageReport(promo: AdminPromoCodeDto): Promise<void> {
    this.usageModalOpen.set(true);
    await this.store.loadUsageReport(promo.id);
  }

  protected async toggleField(
    promo: AdminPromoCodeDto,
    field: 'isActive' | 'showOnLanding',
  ): Promise<void> {
    await this.store.toggleField(promo, field);
  }

  protected async confirmDeleteOrDeactivate(promo: AdminPromoCodeDto): Promise<void> {
    const hasUses = promo.usedCount > 0;
    const confirmed = await this.confirmDialog.confirm({
      eyebrow: this.transloco.translate('admin.promos.deleteEyebrow'),
      title: this.transloco.translate(
        hasUses ? 'admin.promos.deactivateTitle' : 'admin.promos.deleteTitle',
        { code: promo.code },
      ),
      message: this.transloco.translate(
        hasUses ? 'admin.promos.deactivateMessage' : 'admin.promos.deleteMessage',
      ),
      confirmLabel: this.transloco.translate(
        hasUses ? 'admin.promos.deactivateCta' : 'common.delete',
      ),
      cancelLabel: this.transloco.translate('common.cancel'),
      variant: 'danger',
    });
    if (!confirmed) {
      return;
    }

    if (hasUses) {
      await this.store.toggleField(promo, 'isActive');
    } else {
      await this.store.delete(promo.id);
    }
  }

  protected onPageChange(page: number): void {
    void this.store.load({ ...this.store.filter(), page });
  }

  protected onPageSizeChange(pageSize: number): void {
    void this.store.load({ ...this.store.filter(), page: 1, pageSize });
  }

  protected reload(): void {
    void this.store.load();
  }
}
