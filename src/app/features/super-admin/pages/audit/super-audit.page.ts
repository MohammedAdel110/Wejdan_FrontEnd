import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  Copy,
  FileSearch,
  Lock,
  LucideAngularModule,
  RefreshCw,
  RotateCcw,
  Search,
} from 'lucide-angular';
import { BdiDirective } from '../../../../shared/directives';
import { CairoDatePipe } from '../../../../shared/pipes';
import {
  ToastService,
  UiBadgeComponent,
  UiButtonComponent,
  UiEmptyStateComponent,
  UiErrorStateComponent,
  UiFieldComponent,
  UiInputComponent,
  UiModalComponent,
  UiPaginationComponent,
  UiSelectComponent,
  UiTableComponent,
} from '../../../../shared/ui';
import { type AuditLogDto, SuperAuditStore, auditActionVariant, formatAuditJson } from '../../data';

const ENTITY_TYPES = [
  'User',
  'Order',
  'Artwork',
  'Review',
  'BlacklistEntry',
  'CustomerFlag',
  'CustomRequest',
  'StoreSetting',
] as const;

@Component({
  selector: 'app-super-audit-page',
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
    UiSelectComponent,
    UiTableComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './super-audit.page.html',
  styleUrl: './super-audit.page.css',
})
export class SuperAuditPageComponent {
  protected readonly store = inject(SuperAuditStore);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);

  protected readonly entityTypes = ENTITY_TYPES;
  protected readonly actionVariant = auditActionVariant;
  protected readonly formatJson = formatAuditJson;

  protected readonly LockIcon = Lock;
  protected readonly RefreshIcon = RefreshCw;
  protected readonly SearchIcon = Search;
  protected readonly ResetIcon = RotateCcw;
  protected readonly CopyIcon = Copy;
  protected readonly InspectIcon = FileSearch;

  protected readonly actorIdFilter = signal('');
  protected readonly actionFilter = signal('');
  protected readonly targetTypeFilter = signal('');
  protected readonly targetIdFilter = signal('');
  protected readonly fromDate = signal('');
  protected readonly toDate = signal('');
  protected readonly currentPage = signal(1);
  protected readonly currentPageSize = signal(25);

  protected readonly inspectedEntry = signal<AuditLogDto | null>(null);

  constructor() {
    this.loadLogs(1);
  }

  protected refresh(): void {
    this.loadLogs(this.currentPage());
  }

  protected applyFilters(): void {
    this.loadLogs(1);
  }

  protected resetFilters(): void {
    this.actorIdFilter.set('');
    this.actionFilter.set('');
    this.targetTypeFilter.set('');
    this.targetIdFilter.set('');
    this.fromDate.set('');
    this.toDate.set('');
    this.loadLogs(1);
  }

  protected onPageChange(page: number): void {
    this.loadLogs(page);
  }

  protected onPageSizeChange(pageSize: number): void {
    this.currentPageSize.set(pageSize);
    this.loadLogs(1);
  }

  protected openDetails(entry: AuditLogDto): void {
    this.inspectedEntry.set(entry);
  }

  protected closeDetails(): void {
    this.inspectedEntry.set(null);
  }

  protected async copyText(value: string): Promise<void> {
    if (!value) {
      return;
    }
    try {
      await navigator.clipboard.writeText(value);
      this.toast.success(this.transloco.translate('super.common.copied'));
    } catch {
      this.toast.error(this.transloco.translate('super.common.copyFailed'));
    }
  }

  private loadLogs(page: number): void {
    this.currentPage.set(page);

    const from = this.fromDate().trim();
    const to = this.toDate().trim();

    void this.store.load({
      actorId: this.actorIdFilter().trim() || undefined,
      action: this.actionFilter().trim() || undefined,
      targetType: this.targetTypeFilter().trim() || undefined,
      targetId: this.targetIdFilter().trim() || undefined,
      fromUtc: from ? new Date(`${from}T00:00:00Z`).toISOString() : undefined,
      toUtc: to ? new Date(`${to}T23:59:59Z`).toISOString() : undefined,
      page,
      pageSize: this.currentPageSize(),
    });
  }
}
