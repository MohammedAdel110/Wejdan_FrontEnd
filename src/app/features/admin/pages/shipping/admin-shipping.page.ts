import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AlertTriangle, LucideAngularModule, RotateCcw, Save, Search } from 'lucide-angular';
import { LanguageService } from '../../../../core/i18n';
import { MoneyPipe } from '../../../../shared/pipes';
import {
  UiBadgeComponent,
  UiButtonComponent,
  UiCheckboxComponent,
  UiErrorStateComponent,
  UiInputComponent,
  UiTableComponent,
} from '../../../../shared/ui';
import { AdminShippingStore } from '../../data';

@Component({
  selector: 'app-admin-shipping-page',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoPipe,
    LucideAngularModule,
    MoneyPipe,
    UiBadgeComponent,
    UiButtonComponent,
    UiCheckboxComponent,
    UiErrorStateComponent,
    UiInputComponent,
    UiTableComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-shipping.page.html',
  styleUrl: './admin-shipping.page.css',
})
export class AdminShippingPageComponent {
  protected readonly store = inject(AdminShippingStore);
  protected readonly language = inject(LanguageService);

  protected readonly SearchIcon = Search;
  protected readonly SaveIcon = Save;
  protected readonly ResetIcon = RotateCcw;
  protected readonly AlertIcon = AlertTriangle;

  protected readonly searchText = signal('');

  protected readonly filteredRates = computed(() => {
    const term = this.searchText().trim().toLowerCase();
    const list = this.store.rates();
    if (!term) {
      return list;
    }
    return list.filter(
      (g) =>
        g.nameEn.toLowerCase().includes(term) ||
        g.nameAr.includes(term) ||
        g.code.toLowerCase().includes(term),
    );
  });

  constructor() {
    void this.store.load();
  }

  protected onFeeInput(governorateId: string, event: Event): void {
    const num = Number((event.target as HTMLInputElement).value);
    this.store.updateDraft(governorateId, { fee: Number.isFinite(num) ? num : 0 });
  }

  protected onDaysInput(governorateId: string, event: Event): void {
    const num = Math.floor(Number((event.target as HTMLInputElement).value));
    this.store.updateDraft(governorateId, { estimatedDays: Number.isFinite(num) ? num : 1 });
  }

  protected onDeliveryToggle(governorateId: string, enabled: boolean): void {
    this.store.updateDraft(governorateId, { isDeliveryEnabled: enabled });
  }

  protected onCodToggle(governorateId: string, enabled: boolean): void {
    this.store.updateDraft(governorateId, { isCodEnabled: enabled });
  }

  protected isRowDirty(governorateId: string): boolean {
    return this.store.dirtyIds().includes(governorateId);
  }

  protected isRowSaving(governorateId: string): boolean {
    return this.store.savingIds().includes(governorateId);
  }

  protected async saveRow(governorateId: string): Promise<void> {
    await this.store.saveRow(governorateId);
  }

  protected async saveAll(): Promise<void> {
    await this.store.saveAllDirty();
  }

  protected reload(): void {
    void this.store.load();
  }
}
