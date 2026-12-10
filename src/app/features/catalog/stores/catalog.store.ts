import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, ParamMap, Params, Router } from '@angular/router';
import {
  Observable,
  Subject,
  Subscription,
  catchError,
  debounceTime,
  distinctUntilChanged,
  forkJoin,
  of,
  switchMap,
} from 'rxjs';
import {
  CatalogApiService,
  CatalogAvailabilityFilter,
  CatalogFramingFilter,
  CatalogSortOption,
  PagedResponse,
  PublicArtworkCardDto,
  PublicCategoryDto,
  PublicMediumDto,
} from '../../../core/api';
import { AppHttpError } from '../../../core/error-handling';
import { AppLanguage, LanguageService } from '../../../core/i18n';

export const CATALOG_PAGE_SIZE = 24;
export const CATALOG_SEARCH_DEBOUNCE_MS = 350;

export interface CatalogFilterState {
  readonly category: string | null;
  readonly medium: string | null;
  readonly availability: CatalogAvailabilityFilter;
  readonly framing: CatalogFramingFilter | null;
  readonly minPrice: number | null;
  readonly maxPrice: number | null;
  readonly minWidth: number | null;
  readonly maxWidth: number | null;
  readonly minHeight: number | null;
  readonly maxHeight: number | null;
  readonly search: string;
  readonly sort: CatalogSortOption;
  readonly page: number;
}

export type CatalogFilterChipKey =
  'search' | 'category' | 'medium' | 'availability' | 'framing' | 'price' | 'width' | 'height';

export interface CatalogFilterChip {
  readonly key: CatalogFilterChipKey;
  readonly labelKey: string;
  readonly value: string;
  readonly valueIsKey?: boolean;
  readonly isBdiLtr?: boolean;
}

export const DEFAULT_CATALOG_FILTERS: CatalogFilterState = {
  category: null,
  medium: null,
  availability: 'All',
  framing: null,
  minPrice: null,
  maxPrice: null,
  minWidth: null,
  maxWidth: null,
  minHeight: null,
  maxHeight: null,
  search: '',
  sort: 'newest',
  page: 1,
};

function getParam(source: ParamMap | Record<string, unknown>, key: string): string | null {
  if ('get' in source && typeof source.get === 'function') {
    const val = (source as ParamMap).get(key);
    return val !== null && val.trim().length > 0 ? val.trim() : null;
  }
  const raw = (source as Record<string, unknown>)[key];
  if (raw === null || raw === undefined) {
    return null;
  }
  const str = String(raw).trim();
  return str.length > 0 ? str : null;
}

function parseNonNegativeNumber(raw: string | null): number | null {
  if (!raw) {
    return null;
  }
  const num = Number(raw);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

function parsePositiveInt(raw: string | null, fallback = 1): number {
  if (!raw) {
    return fallback;
  }
  const num = Math.floor(Number(raw));
  return Number.isFinite(num) && num >= 1 ? num : fallback;
}

function parseFraming(raw: string | null): CatalogFramingFilter | null {
  if (!raw) {
    return null;
  }
  const normalized = raw.toLowerCase();
  if (normalized === 'unframed') {
    return 'Unframed';
  }
  if (normalized === 'framed') {
    return 'Framed';
  }
  if (normalized === 'both') {
    return 'Both';
  }
  return null;
}

function parseAvailability(raw: string | null): CatalogAvailabilityFilter {
  if (!raw) {
    return 'All';
  }
  const normalized = raw.toLowerCase();
  if (normalized === 'available') {
    return 'Available';
  }
  if (normalized === 'soldportfolio' || normalized === 'sold') {
    return 'SoldPortfolio';
  }
  return 'All';
}

function parseSort(raw: string | null): CatalogSortOption {
  if (!raw) {
    return 'newest';
  }
  const normalized = raw.toLowerCase();
  if (normalized === 'priceasc') {
    return 'priceAsc';
  }
  if (normalized === 'pricedesc') {
    return 'priceDesc';
  }
  return 'newest';
}

export function parseCatalogQueryParams(
  source: ParamMap | Record<string, unknown>,
): CatalogFilterState {
  return {
    category: getParam(source, 'category'),
    medium: getParam(source, 'medium'),
    availability: parseAvailability(getParam(source, 'availability')),
    framing: parseFraming(getParam(source, 'framing')),
    minPrice: parseNonNegativeNumber(getParam(source, 'minPrice')),
    maxPrice: parseNonNegativeNumber(getParam(source, 'maxPrice')),
    minWidth: parseNonNegativeNumber(getParam(source, 'minWidth')),
    maxWidth: parseNonNegativeNumber(getParam(source, 'maxWidth')),
    minHeight: parseNonNegativeNumber(getParam(source, 'minHeight')),
    maxHeight: parseNonNegativeNumber(getParam(source, 'maxHeight')),
    search: getParam(source, 'search') ?? getParam(source, 'q') ?? '',
    sort: parseSort(getParam(source, 'sort')),
    page: parsePositiveInt(getParam(source, 'page'), 1),
  };
}

export function serializeCatalogQueryParams(state: CatalogFilterState): Params {
  const search = state.search.trim();
  return {
    category: state.category || null,
    medium: state.medium || null,
    availability: state.availability !== 'All' ? state.availability : null,
    framing: state.framing || null,
    minPrice: state.minPrice !== null ? String(state.minPrice) : null,
    maxPrice: state.maxPrice !== null ? String(state.maxPrice) : null,
    minWidth: state.minWidth !== null ? String(state.minWidth) : null,
    maxWidth: state.maxWidth !== null ? String(state.maxWidth) : null,
    minHeight: state.minHeight !== null ? String(state.minHeight) : null,
    maxHeight: state.maxHeight !== null ? String(state.maxHeight) : null,
    search: search.length > 0 ? search : null,
    q: null,
    sort: state.sort !== 'newest' ? state.sort : null,
    page: state.page > 1 ? String(state.page) : null,
  };
}

function formatRangeValue(min: number | null, max: number | null, unit: string): string {
  if (min !== null && max !== null) {
    return `${min}–${max} ${unit}`;
  }
  if (min !== null) {
    return `≥ ${min} ${unit}`;
  }
  if (max !== null) {
    return `≤ ${max} ${unit}`;
  }
  return '';
}

@Injectable()
export class CatalogStore {
  private readonly catalogApi = inject(CatalogApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly language = inject(LanguageService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly _filters = signal<CatalogFilterState>(DEFAULT_CATALOG_FILTERS);
  private readonly _searchInput = signal('');
  private readonly _items = signal<readonly PublicArtworkCardDto[]>([]);
  private readonly _totalCount = signal(0);
  private readonly _loading = signal(false);
  private readonly _taxonomiesLoading = signal(false);
  private readonly _error = signal<AppHttpError | null>(null);
  private readonly _categories = signal<readonly PublicCategoryDto[]>([]);
  private readonly _mediums = signal<readonly PublicMediumDto[]>([]);

  private readonly fetchTrigger$ = new Subject<CatalogFilterState>();
  private readonly searchDebounce$ = new Subject<string>();
  private readonly subs = new Subscription();
  private loadedTaxonomyLang: AppLanguage | null = null;

  readonly pageSize = CATALOG_PAGE_SIZE;
  readonly filters = this._filters.asReadonly();
  readonly searchInput = this._searchInput.asReadonly();
  readonly items = this._items.asReadonly();
  readonly totalCount = this._totalCount.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly taxonomiesLoading = this._taxonomiesLoading.asReadonly();
  readonly error = this._error.asReadonly();
  readonly categories = this._categories.asReadonly();
  readonly mediums = this._mediums.asReadonly();

  readonly isEmpty = computed(
    () => !this._loading() && !this._error() && this._items().length === 0,
  );

  readonly activeFilterChips = computed<readonly CatalogFilterChip[]>(() => {
    const f = this._filters();
    const chips: CatalogFilterChip[] = [];

    if (f.search) {
      chips.push({
        key: 'search',
        labelKey: 'catalog.chips.search',
        value: f.search,
      });
    }

    if (f.category) {
      const cat = this._categories().find(
        (c) => c.slug.toLowerCase() === f.category?.toLowerCase() || c.id === f.category,
      );
      chips.push({
        key: 'category',
        labelKey: 'catalog.chips.category',
        value: cat?.name ?? f.category,
      });
    }

    if (f.medium) {
      const med = this._mediums().find(
        (m) => m.id === f.medium || m.name.toLowerCase() === f.medium?.toLowerCase(),
      );
      chips.push({
        key: 'medium',
        labelKey: 'catalog.chips.medium',
        value: med?.name ?? f.medium,
      });
    }

    if (f.availability !== 'All') {
      chips.push({
        key: 'availability',
        labelKey: 'catalog.chips.availability',
        value:
          f.availability === 'Available'
            ? 'catalog.filters.availabilityAvailable'
            : 'catalog.filters.availabilitySold',
        valueIsKey: true,
      });
    }

    if (f.framing) {
      const framingKey =
        f.framing === 'Unframed'
          ? 'catalog.filters.framingUnframed'
          : f.framing === 'Framed'
            ? 'catalog.filters.framingFramed'
            : 'catalog.filters.framingBoth';
      chips.push({
        key: 'framing',
        labelKey: 'catalog.chips.framing',
        value: framingKey,
        valueIsKey: true,
      });
    }

    if (f.minPrice !== null || f.maxPrice !== null) {
      chips.push({
        key: 'price',
        labelKey: 'catalog.chips.price',
        value: formatRangeValue(f.minPrice, f.maxPrice, 'EGP'),
        isBdiLtr: true,
      });
    }

    if (f.minWidth !== null || f.maxWidth !== null) {
      chips.push({
        key: 'width',
        labelKey: 'catalog.chips.width',
        value: formatRangeValue(f.minWidth, f.maxWidth, 'cm'),
        isBdiLtr: true,
      });
    }

    if (f.minHeight !== null || f.maxHeight !== null) {
      chips.push({
        key: 'height',
        labelKey: 'catalog.chips.height',
        value: formatRangeValue(f.minHeight, f.maxHeight, 'cm'),
        isBdiLtr: true,
      });
    }

    return chips;
  });

  readonly activeFilterCount = computed(() => this.activeFilterChips().length);
  readonly hasActiveFilters = computed(() => this.activeFilterCount() > 0);

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.subs.unsubscribe();
    });

    // Debounced bilingual search -> URL sync
    this.subs.add(
      this.searchDebounce$
        .pipe(debounceTime(CATALOG_SEARCH_DEBOUNCE_MS), distinctUntilChanged())
        .subscribe((term) => {
          const trimmed = term.trim();
          if (trimmed !== this._filters().search) {
            this.updateFilters({ search: trimmed }, { resetPage: true });
          }
        }),
    );

    // Artworks fetch stream with switchMap cancellation
    this.subs.add(
      this.fetchTrigger$
        .pipe(
          switchMap((state) => {
            this._loading.set(true);
            this._error.set(null);
            return this.catalogApi
              .getArtworks({
                category: state.category ?? undefined,
                medium: state.medium ?? undefined,
                availability: state.availability,
                framing: state.framing ?? undefined,
                minPrice: state.minPrice ?? undefined,
                maxPrice: state.maxPrice ?? undefined,
                minWidth: state.minWidth ?? undefined,
                maxWidth: state.maxWidth ?? undefined,
                minHeight: state.minHeight ?? undefined,
                maxHeight: state.maxHeight ?? undefined,
                q: state.search || undefined,
                sort: state.sort,
                page: state.page,
                pageSize: CATALOG_PAGE_SIZE,
              })
              .pipe(
                catchError((err: AppHttpError) => {
                  this._error.set(err);
                  this._loading.set(false);
                  return of<PagedResponse<PublicArtworkCardDto> | null>(null);
                }),
              );
          }),
        )
        .subscribe((response) => {
          if (!response) {
            return;
          }
          this._items.set(response.items ?? []);
          this._totalCount.set(response.totalCount ?? 0);
          this._loading.set(false);
        }),
    );
  }

  connect(queryParamMap$: Observable<ParamMap> = this.route.queryParamMap): void {
    this.loadTaxonomies();

    this.subs.add(
      queryParamMap$.subscribe((params) => {
        const parsed = parseCatalogQueryParams(params);
        this._filters.set(parsed);
        this._searchInput.set(parsed.search);
        this.fetchTrigger$.next(parsed);
      }),
    );
  }

  onLanguageChanged(): void {
    this.loadTaxonomies(true);
    this.fetchTrigger$.next(this._filters());
  }

  loadTaxonomies(force = false): void {
    const lang = this.language.lang();
    if (!force && this.loadedTaxonomyLang === lang) {
      return;
    }

    this._taxonomiesLoading.set(true);
    this.subs.add(
      forkJoin({
        categories: this.catalogApi.getCategories().pipe(catchError(() => of([]))),
        mediums: this.catalogApi.getMediums().pipe(catchError(() => of([]))),
      }).subscribe(({ categories, mediums }) => {
        this._categories.set([...categories].sort((a, b) => a.sortOrder - b.sortOrder));
        this._mediums.set([...mediums].sort((a, b) => a.sortOrder - b.sortOrder));
        this.loadedTaxonomyLang = lang;
        this._taxonomiesLoading.set(false);
      }),
    );
  }

  setSearchInput(value: string): void {
    this._searchInput.set(value);
    this.searchDebounce$.next(value);
  }

  clearSearch(): void {
    this._searchInput.set('');
    this.updateFilters({ search: '' }, { resetPage: true });
  }

  updateFilters(
    patch: Partial<CatalogFilterState>,
    options: { resetPage?: boolean } = { resetPage: true },
  ): void {
    const current = this._filters();
    const next: CatalogFilterState = {
      ...current,
      ...patch,
      page: options.resetPage === false ? (patch.page ?? current.page) : 1,
    };

    this._filters.set(next);
    if (patch.search !== undefined) {
      this._searchInput.set(patch.search);
    }

    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: serializeCatalogQueryParams(next),
      queryParamsHandling: 'merge',
    });
  }

  setSort(sort: CatalogSortOption): void {
    this.updateFilters({ sort }, { resetPage: true });
  }

  setPage(page: number): void {
    const safePage = Math.max(1, Math.floor(page));
    this.updateFilters({ page: safePage }, { resetPage: false });
  }

  removeFilter(key: CatalogFilterChipKey): void {
    switch (key) {
      case 'search':
        this.clearSearch();
        return;
      case 'category':
        this.updateFilters({ category: null });
        return;
      case 'medium':
        this.updateFilters({ medium: null });
        return;
      case 'availability':
        this.updateFilters({ availability: 'All' });
        return;
      case 'framing':
        this.updateFilters({ framing: null });
        return;
      case 'price':
        this.updateFilters({ minPrice: null, maxPrice: null });
        return;
      case 'width':
        this.updateFilters({ minWidth: null, maxWidth: null });
        return;
      case 'height':
        this.updateFilters({ minHeight: null, maxHeight: null });
        return;
    }
  }

  clearAllFilters(): void {
    this._searchInput.set('');
    this.updateFilters(
      {
        category: null,
        medium: null,
        availability: 'All',
        framing: null,
        minPrice: null,
        maxPrice: null,
        minWidth: null,
        maxWidth: null,
        minHeight: null,
        maxHeight: null,
        search: '',
        page: 1,
      },
      { resetPage: true },
    );
  }

  reload(): void {
    this.fetchTrigger$.next(this._filters());
  }
}
