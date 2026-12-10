import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { vi } from 'vitest';
import { LanguageService, TranslocoBundleLoader } from '../../../core/i18n';
import { SectionPlaceholderComponent } from '../../../shared/ui';
import {
  CATALOG_PAGE_SIZE,
  CATALOG_SEARCH_DEBOUNCE_MS,
  CatalogStore,
  parseCatalogQueryParams,
  serializeCatalogQueryParams,
} from './catalog.store';

describe('CatalogStore & URL Sync (FE-06)', () => {
  let store: CatalogStore;
  let httpMock: HttpTestingController;
  let router: Router;
  let language: LanguageService;
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([{ path: ':lang/store', component: SectionPlaceholderComponent }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTransloco({
          config: { availableLangs: ['en', 'ar'], defaultLang: 'en' },
          loader: TranslocoBundleLoader,
        }),
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: queryParamMap$.asObservable(),
            snapshot: { queryParamMap: convertToParamMap({}) },
          },
        },
        CatalogStore,
      ],
    });

    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load('en'));

    store = TestBed.inject(CatalogStore);
    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    language = TestBed.inject(LanguageService);
  });

  afterEach(() => {
    vi.useRealTimers();
    httpMock.verify();
  });

  it('parses and serializes URL query parameters cleanly (including q fallback)', () => {
    const parsed = parseCatalogQueryParams(
      convertToParamMap({
        category: 'abstract',
        medium: '44444444-4444-4444-4444-444444444401',
        availability: 'Sold',
        framing: 'framed',
        minPrice: '1000',
        maxPrice: '5000',
        minWidth: '40',
        maxHeight: '120',
        q: 'النيل',
        sort: 'priceDesc',
        page: '3',
      }),
    );

    expect(parsed).toEqual({
      category: 'abstract',
      medium: '44444444-4444-4444-4444-444444444401',
      availability: 'SoldPortfolio',
      framing: 'Framed',
      minPrice: 1000,
      maxPrice: 5000,
      minWidth: 40,
      maxWidth: null,
      minHeight: null,
      maxHeight: 120,
      search: 'النيل',
      sort: 'priceDesc',
      page: 3,
    });

    const serialized = serializeCatalogQueryParams(parsed);
    expect(serialized['search']).toBe('النيل');
    expect(serialized['q']).toBeNull();
    expect(serialized['availability']).toBe('SoldPortfolio');
    expect(serialized['sort']).toBe('priceDesc');
    expect(serialized['page']).toBe('3');
  });

  it('enforces pageSize=24 default and maps filters and sort to GET /api/v1/artworks', () => {
    queryParamMap$.next(
      convertToParamMap({
        category: 'abstract',
        availability: 'Available',
        framing: 'Both',
        search: 'Nile',
        sort: 'priceAsc',
        page: '2',
      }),
    );

    store.connect();

    httpMock.expectOne('/api/v1/categories').flush([
      {
        id: 'c1',
        name: 'Abstract',
        description: '',
        slug: 'abstract',
        coverMediaId: null,
        sortOrder: 1,
      },
    ]);
    httpMock.expectOne('/api/v1/mediums').flush([]);

    const req = httpMock.expectOne((r) => r.url === '/api/v1/artworks');
    expect(req.request.params.get('pageSize')).toBe(String(CATALOG_PAGE_SIZE));
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('category')).toBe('abstract');
    expect(req.request.params.get('availability')).toBe('Available');
    expect(req.request.params.get('framing')).toBe('Both');
    expect(req.request.params.get('q')).toBe('Nile');
    expect(req.request.params.get('sort')).toBe('priceAsc');

    req.flush({ items: [], totalCount: 0, page: 2, pageSize: 24 });
    expect(store.activeFilterCount()).toBe(4);
  });

  it('debounces search input by 350ms before updating URL filters and resets filters on clearAllFilters()', () => {
    vi.useFakeTimers();
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    store.connect();
    httpMock.expectOne('/api/v1/categories').flush([]);
    httpMock.expectOne('/api/v1/mediums').flush([]);
    httpMock
      .expectOne((r) => r.url === '/api/v1/artworks')
      .flush({
        items: [],
        totalCount: 0,
        page: 1,
        pageSize: 24,
      });

    store.setSearchInput('Sun');
    vi.advanceTimersByTime(CATALOG_SEARCH_DEBOUNCE_MS - 50);
    expect(navigateSpy).not.toHaveBeenCalled();

    store.setSearchInput('Sunset');
    vi.advanceTimersByTime(CATALOG_SEARCH_DEBOUNCE_MS);
    expect(navigateSpy).toHaveBeenCalledTimes(1);
    expect(navigateSpy.mock.calls[0]?.[1]?.queryParams?.['search']).toBe('Sunset');

    store.clearAllFilters();
    expect(store.searchInput()).toBe('');
    expect(store.filters().search).toBe('');
    expect(store.filters().category).toBeNull();
    expect(store.filters().page).toBe(1);
  });

  it('preserves catalog query parameters across language toggle (/en/store -> /ar/store)', async () => {
    await router.navigate(['/', 'en', 'store'], {
      queryParams: { category: 'abstract', search: 'Nile', sort: 'priceDesc' },
    });
    language.applyLanguage('en', false);

    await language.switchLanguage('ar');

    expect(router.url).toContain('/ar/store');
    expect(router.url).toContain('category=abstract');
    expect(router.url).toContain('search=Nile');
    expect(router.url).toContain('sort=priceDesc');
  });
});
