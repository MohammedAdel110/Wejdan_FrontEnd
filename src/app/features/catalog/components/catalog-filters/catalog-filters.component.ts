import { ChangeDetectionStrategy, Component, effect, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { LucideAngularModule, Search, X } from 'lucide-angular';
import {
  CatalogAvailabilityFilter,
  CatalogFramingFilter,
  PublicCategoryDto,
  PublicMediumDto,
} from '../../../../core/api';
import { CatalogFilterState } from '../../stores/catalog.store';

@Component({
  selector: 'app-catalog-filters',
  standalone: true,
  imports: [FormsModule, TranslocoPipe, LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './catalog-filters.component.html',
  styleUrl: './catalog-filters.component.css',
})
export class CatalogFiltersComponent {
  readonly filters = input.required<CatalogFilterState>();
  readonly searchInput = input<string>('');
  readonly categories = input<readonly PublicCategoryDto[]>([]);
  readonly mediums = input<readonly PublicMediumDto[]>([]);
  readonly hasActiveFilters = input(false);

  readonly searchChanged = output<string>();
  readonly searchCleared = output<void>();
  readonly filtersPatched = output<Partial<CatalogFilterState>>();
  readonly clearedAll = output<void>();

  protected readonly SearchIcon = Search;
  protected readonly ClearIcon = X;

  protected readonly minPriceDraft = signal('');
  protected readonly maxPriceDraft = signal('');
  protected readonly minWidthDraft = signal('');
  protected readonly maxWidthDraft = signal('');
  protected readonly minHeightDraft = signal('');
  protected readonly maxHeightDraft = signal('');

  protected readonly availabilityOptions: readonly {
    value: CatalogAvailabilityFilter;
    labelKey: string;
  }[] = [
    { value: 'All', labelKey: 'catalog.filters.availabilityAll' },
    { value: 'Available', labelKey: 'catalog.filters.availabilityAvailable' },
    { value: 'SoldPortfolio', labelKey: 'catalog.filters.availabilitySold' },
  ];

  protected readonly framingOptions: readonly {
    value: CatalogFramingFilter | null;
    labelKey: string;
  }[] = [
    { value: null, labelKey: 'catalog.filters.framingAll' },
    { value: 'Unframed', labelKey: 'catalog.filters.framingUnframed' },
    { value: 'Framed', labelKey: 'catalog.filters.framingFramed' },
    { value: 'Both', labelKey: 'catalog.filters.framingBoth' },
  ];

  constructor() {
    effect(() => {
      const f = this.filters();
      this.minPriceDraft.set(f.minPrice !== null ? String(f.minPrice) : '');
      this.maxPriceDraft.set(f.maxPrice !== null ? String(f.maxPrice) : '');
      this.minWidthDraft.set(f.minWidth !== null ? String(f.minWidth) : '');
      this.maxWidthDraft.set(f.maxWidth !== null ? String(f.maxWidth) : '');
      this.minHeightDraft.set(f.minHeight !== null ? String(f.minHeight) : '');
      this.maxHeightDraft.set(f.maxHeight !== null ? String(f.maxHeight) : '');
    });
  }

  protected setAvailability(value: CatalogAvailabilityFilter): void {
    this.filtersPatched.emit({ availability: value });
  }

  protected setCategory(slug: string | null): void {
    this.filtersPatched.emit({ category: slug || null });
  }

  protected onMediumChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value;
    this.filtersPatched.emit({ medium: val || null });
  }

  protected setFraming(value: CatalogFramingFilter | null): void {
    this.filtersPatched.emit({ framing: value });
  }

  protected commitRanges(): void {
    const minPrice = this.parseOptionalNumber(this.minPriceDraft());
    const maxPrice = this.parseOptionalNumber(this.maxPriceDraft());
    const minWidth = this.parseOptionalNumber(this.minWidthDraft());
    const maxWidth = this.parseOptionalNumber(this.maxWidthDraft());
    const minHeight = this.parseOptionalNumber(this.minHeightDraft());
    const maxHeight = this.parseOptionalNumber(this.maxHeightDraft());

    const f = this.filters();
    if (
      minPrice === f.minPrice &&
      maxPrice === f.maxPrice &&
      minWidth === f.minWidth &&
      maxWidth === f.maxWidth &&
      minHeight === f.minHeight &&
      maxHeight === f.maxHeight
    ) {
      return;
    }

    this.filtersPatched.emit({
      minPrice,
      maxPrice,
      minWidth,
      maxWidth,
      minHeight,
      maxHeight,
    });
  }

  private parseOptionalNumber(raw: string): number | null {
    const trimmed = raw.trim();
    if (!trimmed) {
      return null;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }
}
