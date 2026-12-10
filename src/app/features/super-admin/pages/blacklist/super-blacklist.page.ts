import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { LucideAngularModule, Plus, RefreshCw, Search, Trash2 } from 'lucide-angular';
import { BlacklistType, type BlacklistTypeValue } from '../../../../core/api';
import { BdiDirective } from '../../../../shared/directives';
import { CairoDatePipe } from '../../../../shared/pipes';
import {
  ConfirmDialogService,
  UiBadgeComponent,
  UiButtonComponent,
  UiCheckboxComponent,
  UiEmptyStateComponent,
  UiErrorStateComponent,
  UiFieldComponent,
  UiInputComponent,
  UiModalComponent,
  UiPaginationComponent,
  UiPhoneInputComponent,
  UiSelectComponent,
  UiTableComponent,
  UiTextareaComponent,
} from '../../../../shared/ui';
import { convertArabicDigitsToWestern, validateEgyptianPhone } from '../../../../shared/validators';
import {
  type BlacklistEntryDto,
  SuperBlacklistStore,
  blacklistTypeKey,
  blacklistTypeVariant,
} from '../../data';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Component({
  selector: 'app-super-blacklist-page',
  standalone: true,
  imports: [
    TranslocoPipe,
    LucideAngularModule,
    BdiDirective,
    CairoDatePipe,
    UiBadgeComponent,
    UiButtonComponent,
    UiCheckboxComponent,
    UiEmptyStateComponent,
    UiErrorStateComponent,
    UiFieldComponent,
    UiInputComponent,
    UiModalComponent,
    UiPaginationComponent,
    UiPhoneInputComponent,
    UiSelectComponent,
    UiTableComponent,
    UiTextareaComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './super-blacklist.page.html',
  styleUrl: './super-blacklist.page.css',
})
export class SuperBlacklistPageComponent {
  protected readonly store = inject(SuperBlacklistStore);
  private readonly confirm = inject(ConfirmDialogService);
  private readonly transloco = inject(TranslocoService);

  protected readonly BlacklistType = BlacklistType;
  protected readonly typeKey = blacklistTypeKey;
  protected readonly typeVariant = blacklistTypeVariant;

  protected readonly PlusIcon = Plus;
  protected readonly RefreshIcon = RefreshCw;
  protected readonly SearchIcon = Search;
  protected readonly TrashIcon = Trash2;

  protected readonly selectedType = signal<BlacklistTypeValue | null>(null);
  protected readonly searchQuery = signal('');
  protected readonly includeRemoved = signal(false);
  protected readonly currentPage = signal(1);
  protected readonly currentPageSize = signal(25);

  protected readonly addModalOpen = signal(false);
  protected readonly entryType = signal<BlacklistTypeValue>(BlacklistType.Email);
  protected readonly entryValue = signal('');
  protected readonly entryReason = signal('');
  protected readonly valueError = signal<string | null>(null);
  protected readonly reasonError = signal<string | null>(null);
  protected readonly serverError = signal<string | null>(null);

  protected readonly typeFilterChips: readonly {
    readonly value: BlacklistTypeValue | null;
    readonly key: string;
  }[] = [
    { value: null, key: 'super.blacklist.filters.all' },
    { value: BlacklistType.Email, key: 'super.blacklist.filters.email' },
    { value: BlacklistType.Phone, key: 'super.blacklist.filters.phone' },
    { value: BlacklistType.GoogleSubject, key: 'super.blacklist.filters.googleSubject' },
  ];

  constructor() {
    this.loadList(1);
  }

  protected refresh(): void {
    this.loadList(this.currentPage());
  }

  protected selectTypeFilter(type: BlacklistTypeValue | null): void {
    this.selectedType.set(type);
    this.loadList(1);
  }

  protected onSearchInput(value: string): void {
    this.searchQuery.set(convertArabicDigitsToWestern(value));
  }

  protected applySearch(): void {
    this.loadList(1);
  }

  protected toggleIncludeRemoved(checked: boolean): void {
    this.includeRemoved.set(checked);
    this.loadList(1);
  }

  protected onPageChange(page: number): void {
    this.loadList(page);
  }

  protected onPageSizeChange(pageSize: number): void {
    this.currentPageSize.set(pageSize);
    this.loadList(1);
  }

  protected openAddModal(): void {
    this.entryType.set(BlacklistType.Email);
    this.entryValue.set('');
    this.entryReason.set('');
    this.valueError.set(null);
    this.reasonError.set(null);
    this.serverError.set(null);
    this.addModalOpen.set(true);
  }

  protected closeAddModal(): void {
    this.addModalOpen.set(false);
  }

  protected onEntryTypeChange(raw: string): void {
    const parsed = Number(raw) as BlacklistTypeValue;
    this.entryType.set(parsed);
    this.entryValue.set('');
    this.valueError.set(null);
    this.serverError.set(null);
  }

  protected async submitAdd(): Promise<void> {
    this.valueError.set(null);
    this.reasonError.set(null);
    this.serverError.set(null);

    const type = this.entryType();
    const rawValue = convertArabicDigitsToWestern(this.entryValue()).trim();
    const reason = this.entryReason().trim();

    let valid = true;

    if (type === BlacklistType.Email) {
      if (!EMAIL_PATTERN.test(rawValue)) {
        this.valueError.set(this.transloco.translate('super.blacklist.addModal.emailInvalid'));
        valid = false;
      }
    } else if (type === BlacklistType.Phone) {
      const phoneCheck = validateEgyptianPhone(rawValue);
      if (!phoneCheck.valid) {
        this.valueError.set(this.transloco.translate('super.blacklist.addModal.phoneInvalid'));
        valid = false;
      }
    } else if (!rawValue || rawValue.length > 128) {
      this.valueError.set(this.transloco.translate('super.blacklist.addModal.googleInvalid'));
      valid = false;
    }

    if (!reason) {
      this.reasonError.set(this.transloco.translate('super.common.reasonRequired'));
      valid = false;
    }

    if (!valid) {
      return;
    }

    const res = await this.store.add({
      type,
      value: rawValue,
      reason,
    });
    if (res.ok) {
      this.closeAddModal();
    } else if (res.errorMessage) {
      this.serverError.set(res.errorMessage);
    }
  }

  protected async confirmRemove(entry: BlacklistEntryDto): Promise<void> {
    const confirmed = await this.confirm.confirm({
      eyebrow: this.transloco.translate('super.blacklist.confirm.removeEyebrow'),
      title: this.transloco.translate('super.blacklist.confirm.removeTitle'),
      message: this.transloco.translate('super.blacklist.confirm.removeMessage', {
        value: entry.normalizedValue,
      }),
      confirmLabel: this.transloco.translate('super.blacklist.confirm.removeConfirm'),
      variant: 'danger',
    });
    if (confirmed) {
      await this.store.remove(entry.id, this.includeRemoved());
    }
  }

  private loadList(page: number): void {
    this.currentPage.set(page);
    void this.store.load({
      type: this.selectedType(),
      includeRemoved: this.includeRemoved(),
      q: this.searchQuery().trim() || undefined,
      page,
      pageSize: this.currentPageSize(),
    });
  }
}
