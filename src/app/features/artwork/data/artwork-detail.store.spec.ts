import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTransloco } from '@jsverse/transloco';
import {
  ArtworkAvailability,
  EditionType,
  FramingMode,
  PublicArtworkDetailDto,
} from '../../../core/api';
import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES, TranslocoBundleLoader } from '../../../core/i18n';
import { ARTWORK_REVIEWS_PAGE_SIZE, ArtworkDetailStore } from './artwork-detail.store';

describe('ArtworkDetailStore (FE-07)', () => {
  let store: ArtworkDetailStore;
  let httpMock: HttpTestingController;

  const multiCopyArtwork: PublicArtworkDetailDto = {
    id: 'art-multi-1',
    slug: 'cairo-dusk',
    title: 'Cairo Dusk',
    description: 'Archival giclée edition.',
    categoryId: 'cat-1',
    categoryName: 'Landscapes',
    categorySlug: 'landscapes',
    mediumId: 'med-1',
    mediumName: 'Archival Print',
    widthCm: 40,
    heightCm: 60,
    editionType: EditionType.MultiCopy,
    basePrice: 3200,
    framingMode: FramingMode.Both,
    framingSurcharge: 600,
    availability: ArtworkAvailability.Available,
    isAvailableForPurchase: true,
    isSoldOriginal: false,
    isFeaturedHero: false,
    isHighlight: false,
    ratingAverage: 4.8,
    ratingCount: 12,
    variants: [
      {
        id: 'var-oos',
        label: 'Small (Sold Out)',
        widthCm: 30,
        heightCm: 40,
        price: 2500,
        framingSurcharge: 400,
        stock: 0,
        inStock: false,
      },
      {
        id: 'var-md',
        label: 'Medium',
        widthCm: 50,
        heightCm: 70,
        price: 4200,
        framingSurcharge: 750,
        stock: 5,
        inStock: true,
      },
      {
        id: 'var-lg',
        label: 'Large',
        widthCm: 80,
        heightCm: 100,
        price: 7800,
        framingSurcharge: 1200,
        stock: 2,
        inStock: true,
      },
    ],
    media: [],
    createdAtUtc: '2026-12-01T10:00:00Z',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTransloco({
          config: {
            availableLangs: [...SUPPORTED_LANGUAGES],
            defaultLang: DEFAULT_LANGUAGE,
            fallbackLang: DEFAULT_LANGUAGE,
          },
          loader: TranslocoBundleLoader,
        }),
        ArtworkDetailStore,
      ],
    });

    store = TestBed.inject(ArtworkDetailStore);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('auto-selects first in-stock variant, calculates live price across variant & framing toggles, and loads paginated reviews', () => {
    store.loadBySlug('cairo-dusk');

    httpMock.expectOne('/api/v1/artworks/cairo-dusk').flush(multiCopyArtwork);

    const revReq1 = httpMock.expectOne(
      (r) =>
        r.url === '/api/v1/artworks/art-multi-1/reviews' &&
        r.params.get('page') === '1' &&
        r.params.get('pageSize') === String(ARTWORK_REVIEWS_PAGE_SIZE),
    );
    revReq1.flush({
      items: [
        {
          id: 'rev-1',
          artworkId: 'art-multi-1',
          reviewerName: 'Nadia Hassan',
          rating: 5,
          text: 'Exquisite color depth.',
          createdAtUtc: '2026-12-05T14:00:00Z',
          updatedAtUtc: '2026-12-05T14:00:00Z',
        },
      ],
      page: 1,
      pageSize: 10,
      totalCount: 12,
    });

    // Skips out-of-stock variant and selects Medium (4200 EGP)
    expect(store.activeVariant()?.id).toBe('var-md');
    expect(store.effectiveWidthCm()).toBe(50);
    expect(store.effectiveHeightCm()).toBe(70);
    expect(store.isFramed()).toBe(false);
    expect(store.livePrice()).toBe(4200);
    expect(store.reviews().length).toBe(1);
    expect(store.reviewsTotalCount()).toBe(12);

    // Out-of-stock variant cannot be selected
    store.selectVariant('var-oos');
    expect(store.activeVariant()?.id).toBe('var-md');

    // Toggle framed -> adds Medium surcharge (+750)
    store.setFramed(true);
    expect(store.livePrice()).toBe(4950);

    // Switch to Large -> price 7800 + surcharge 1200 = 9000, dimensions 80 × 100
    store.selectVariant('var-lg');
    expect(store.effectiveWidthCm()).toBe(80);
    expect(store.effectiveHeightCm()).toBe(100);
    expect(store.livePrice()).toBe(9000);

    // Unframe Large -> 7800
    store.setFramed(false);
    expect(store.livePrice()).toBe(7800);

    // Load page 2 of reviews
    store.loadReviews('art-multi-1', 2);
    const revReq2 = httpMock.expectOne(
      (r) => r.url === '/api/v1/artworks/art-multi-1/reviews' && r.params.get('page') === '2',
    );
    revReq2.flush({ items: [], page: 2, pageSize: 10, totalCount: 12 });
    expect(store.reviewsPage()).toBe(2);
  });

  it('exposes Sold Original (BR-35) and Reserved Original states cleanly', () => {
    const soldOriginal: PublicArtworkDetailDto = {
      ...multiCopyArtwork,
      id: 'art-sold',
      slug: 'nile-sold',
      editionType: EditionType.Original,
      availability: ArtworkAvailability.Sold,
      isAvailableForPurchase: false,
      isSoldOriginal: true,
      framingMode: FramingMode.Framed,
      basePrice: 15000,
      framingSurcharge: 1000,
      variants: [],
    };

    store.loadBySlug('nile-sold');
    httpMock.expectOne('/api/v1/artworks/nile-sold').flush(soldOriginal);
    httpMock
      .expectOne((r) => r.url === '/api/v1/artworks/art-sold/reviews')
      .flush({ items: [], page: 1, pageSize: 10, totalCount: 0 });

    expect(store.isSoldOriginal()).toBe(true);
    expect(store.isReservedOriginal()).toBe(false);
    expect(store.canPurchase()).toBe(false);
    expect(store.isFramed()).toBe(true);
    expect(store.livePrice()).toBe(16000);

    // Reserved Original
    const reservedOriginal: PublicArtworkDetailDto = {
      ...soldOriginal,
      id: 'art-res',
      slug: 'nile-reserved',
      availability: ArtworkAvailability.Reserved,
      isSoldOriginal: false,
    };

    store.loadBySlug('nile-reserved');
    httpMock.expectOne('/api/v1/artworks/nile-reserved').flush(reservedOriginal);
    httpMock
      .expectOne((r) => r.url === '/api/v1/artworks/art-res/reviews')
      .flush({ items: [], page: 1, pageSize: 10, totalCount: 0 });

    expect(store.isSoldOriginal()).toBe(false);
    expect(store.isReservedOriginal()).toBe(true);
    expect(store.canPurchase()).toBe(false);
  });

  it('handles 404 unknown slug gracefully without throwing', () => {
    store.loadBySlug('non-existent-slug');

    httpMock
      .expectOne('/api/v1/artworks/non-existent-slug')
      .flush({ code: 'ARTWORK_NOT_FOUND', status: 404 }, { status: 404, statusText: 'Not Found' });

    expect(store.notFound()).toBe(true);
    expect(store.artwork()).toBeNull();
    expect(store.error()).toBeNull();
    expect(store.loading()).toBe(false);
  });
});
