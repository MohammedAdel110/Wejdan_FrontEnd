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
import { ExternalLink, LucideAngularModule, Plus, Search, Sparkles, Star, X } from 'lucide-angular';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import {
  EditionType,
  type EditionTypeValue,
  PublicationStatus,
  type PublicationStatusValue,
} from '../../../../core/api';
import { LanguageService } from '../../../../core/i18n';
import { MoneyPipe } from '../../../../shared/pipes';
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
  type AdminArtworkFilterParams,
  AdminArtworksStore,
  AdminCategoriesStore,
  AdminMediumsStore,
  availabilityStatusKey,
  availabilityStatusVariant,
  editionTypeKey,
  publicationStatusKey,
  publicationStatusVariant,
} from '../../data';

type ArtworkFilterKey = 'q' | 'publicationStatus' | 'categoryId' | 'mediumId' | 'editionType';

interface ArtworkFilterChip {
  readonly key: ArtworkFilterKey;
  readonly label: string;
}

function parseOptionalEnum<T extends number>(raw: string | null): T | null {
  if (raw === null || raw.trim() === '') {
    return null;
  }
  const n = Number(raw);
  return Number.isInteger(n) ? (n as T) : null;
}

@Component({
  selector: 'app-admin-artworks-list-page',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoPipe,
    LucideAngularModule,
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
  templateUrl: './admin-artworks-list.page.html',
  styleUrl: './admin-artworks-list.page.css',
})
export class AdminArtworksListPageComponent {
  protected readonly store = inject(AdminArtworksStore);
  protected readonly categoriesStore = inject(AdminCategoriesStore);
  protected readonly mediumsStore = inject(AdminMediumsStore);
  protected readonly language = inject(LanguageService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly PublicationStatus = PublicationStatus;
  protected readonly PlusIcon = Plus;
  protected readonly SearchIcon = Search;
  protected readonly CloseIcon = X;
  protected readonly ExternalIcon = ExternalLink;
  protected readonly StarIcon = Star;
  protected readonly SparklesIcon = Sparkles;

  protected readonly pubKey = publicationStatusKey;
  protected readonly pubVariant = publicationStatusVariant;
  protected readonly availKey = availabilityStatusKey;
  protected readonly availVariant = availabilityStatusVariant;
  protected readonly edKey = editionTypeKey;

  protected readonly searchText = signal('');
  protected readonly selectedStatus = signal('');
  protected readonly selectedCategoryId = signal('');
  protected readonly selectedMediumId = signal('');
  protected readonly selectedEditionType = signal('');

  private readonly searchSubject = new Subject<string>();

  protected readonly statusOptions = computed<readonly UiSelectOption[]>(() => {
    this.language.lang();
    return [
      { value: '', label: this.transloco.translate('admin.artworks.list.allStatuses') },
      {
        value: String(PublicationStatus.Draft),
        label: this.transloco.translate('admin.artworks.status.draft'),
      },
      {
        value: String(PublicationStatus.Published),
        label: this.transloco.translate('admin.artworks.status.published'),
      },
      {
        value: String(PublicationStatus.Archived),
        label: this.transloco.translate('admin.artworks.status.archived'),
      },
    ];
  });

  protected readonly editionOptions = computed<readonly UiSelectOption[]>(() => {
    this.language.lang();
    return [
      { value: '', label: this.transloco.translate('admin.artworks.list.allEditions') },
      {
        value: String(EditionType.Original),
        label: this.transloco.translate('admin.artworks.edition.original'),
      },
      {
        value: String(EditionType.MultiCopy),
        label: this.transloco.translate('admin.artworks.edition.multiCopy'),
      },
    ];
  });

  protected readonly categoryOptions = computed<readonly UiSelectOption[]>(() => {
    const isRtl = this.language.isRtl();
    return [
      { value: '', label: this.transloco.translate('admin.artworks.list.allCategories') },
      ...this.categoriesStore.categories().map((c) => ({
        value: c.id,
        label: isRtl ? c.nameAr : c.nameEn,
      })),
    ];
  });

  protected readonly mediumOptions = computed<readonly UiSelectOption[]>(() => {
    const isRtl = this.language.isRtl();
    return [
      { value: '', label: this.transloco.translate('admin.artworks.list.allMediums') },
      ...this.mediumsStore.mediums().map((m) => ({
        value: m.id,
        label: isRtl ? m.nameAr : m.nameEn,
      })),
    ];
  });

  protected readonly activeChips = computed<readonly ArtworkFilterChip[]>(() => {
    this.language.lang();
    const isRtl = this.language.isRtl();
    const chips: ArtworkFilterChip[] = [];

    if (this.searchText().trim()) {
      chips.push({ key: 'q', label: this.searchText().trim() });
    }
    const status = parseOptionalEnum<PublicationStatusValue>(this.selectedStatus());
    if (status !== null) {
      chips.push({
        key: 'publicationStatus',
        label: this.transloco.translate(pubStatusLabel(status)),
      });
    }
    const catId = this.selectedCategoryId();
    if (catId) {
      const cat = this.categoriesStore.categories().find((c) => c.id === catId);
      if (cat) {
        chips.push({ key: 'categoryId', label: isRtl ? cat.nameAr : cat.nameEn });
      }
    }
    const medId = this.selectedMediumId();
    if (medId) {
      const med = this.mediumsStore.mediums().find((m) => m.id === medId);
      if (med) {
        chips.push({ key: 'mediumId', label: isRtl ? med.nameAr : med.nameEn });
      }
    }
    const edition = parseOptionalEnum<EditionTypeValue>(this.selectedEditionType());
    if (edition !== null) {
      chips.push({ key: 'editionType', label: this.transloco.translate(editionTypeKey(edition)) });
    }

    return chips;
  });

  constructor() {
    void this.categoriesStore.ensureLoaded();
    void this.mediumsStore.ensureLoaded();

    const searchSub = this.searchSubject
      .pipe(debounceTime(350), distinctUntilChanged())
      .subscribe((term) => {
        this.updateQueryParams({ q: term.trim() || null, page: 1 });
      });

    const querySub = this.route.queryParamMap.subscribe((params) => {
      const q = params.get('q') ?? '';
      const statusRaw = params.get('publicationStatus') ?? '';
      const categoryId = params.get('categoryId') ?? '';
      const mediumId = params.get('mediumId') ?? '';
      const editionRaw = params.get('editionType') ?? '';
      const page = Math.max(1, Number(params.get('page') ?? '1') || 1);
      const pageSize = Math.max(1, Number(params.get('pageSize') ?? '20') || 20);

      this.searchText.set(q);
      this.selectedStatus.set(statusRaw);
      this.selectedCategoryId.set(categoryId);
      this.selectedMediumId.set(mediumId);
      this.selectedEditionType.set(editionRaw);

      const filter: AdminArtworkFilterParams = {
        q: q.trim() || null,
        publicationStatus: parseOptionalEnum<PublicationStatusValue>(statusRaw),
        categoryId: categoryId || null,
        mediumId: mediumId || null,
        editionType: parseOptionalEnum<EditionTypeValue>(editionRaw),
        page,
        pageSize,
      };
      void this.store.loadArtworks(filter);
    });

    this.destroyRef.onDestroy(() => {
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
    key: 'publicationStatus' | 'categoryId' | 'mediumId' | 'editionType',
    value: string,
  ): void {
    this.updateQueryParams({ [key]: value || null, page: 1 });
  }

  protected clearChip(key: ArtworkFilterKey): void {
    if (key === 'q') {
      this.searchText.set('');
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
    void this.store.loadArtworks();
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

function pubStatusLabel(status: PublicationStatusValue): string {
  return publicationStatusKey(status);
}
