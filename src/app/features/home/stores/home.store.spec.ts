import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';
import {
  HomeResponseDto,
  PromoDiscountType,
  PromoScope,
  PublicCategoryDto,
} from '../../../core/api';
import { TranslocoBundleLoader } from '../../../core/i18n';
import { ToastService } from '../../../shared/ui';
import { HomeStore } from './home.store';

describe('HomeStore (FE-06)', () => {
  let store: HomeStore;
  let httpMock: HttpTestingController;
  let toast: ToastService;

  const mockHome: HomeResponseDto = {
    heroArtworks: [],
    highlights: [],
    banners: [
      { id: 'b2', text: 'Second Notice', linkUrl: null, sortOrder: 2 },
      { id: 'b1', text: 'Cairo Autumn Salon', linkUrl: '/store', sortOrder: 1 },
    ],
    storeIntro: {
      storeName: 'Wejdan Gallery',
      logoUrl: null,
      contactEmail: 'studio@wejdan.art',
      contactPhone: '+20 100 000 0000',
      whatsAppPhone: null,
      instagramUrl: null,
      facebookUrl: null,
      artistName: 'Wejdan',
      artistBio: 'Handmade Egyptian paintings.',
    },
    promotedCodes: [
      {
        code: 'CAIRO15',
        description: '15% off on orders of 2000 EGP+',
        discountType: PromoDiscountType.Percentage,
        value: 15,
        scope: PromoScope.Global,
        minOrderValue: 2000,
        endsAtUtc: '2026-12-31T21:59:59Z',
      },
    ],
  };

  const mockCategories: PublicCategoryDto[] = [
    {
      id: 'c2',
      name: 'Portraits',
      description: '',
      slug: 'portraits',
      coverMediaId: null,
      sortOrder: 2,
    },
    {
      id: 'c1',
      name: 'Abstract',
      description: '',
      slug: 'abstract',
      coverMediaId: null,
      sortOrder: 1,
    },
  ];

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTransloco({
          config: { availableLangs: ['en', 'ar'], defaultLang: 'en' },
          loader: TranslocoBundleLoader,
        }),
      ],
    });

    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load('en'));

    store = TestBed.inject(HomeStore);
    httpMock = TestBed.inject(HttpTestingController);
    toast = TestBed.inject(ToastService);
    toast.clear();
  });

  afterEach(() => {
    httpMock.verify();
    vi.restoreAllMocks();
  });

  it('loads /api/v1/home and /api/v1/categories, sorting banners and categories by sortOrder', () => {
    store.load(true);
    expect(store.loading()).toBe(true);

    httpMock.expectOne('/api/v1/home').flush(mockHome);
    httpMock.expectOne('/api/v1/categories').flush(mockCategories);

    expect(store.loading()).toBe(false);
    expect(store.loaded()).toBe(true);
    expect(store.error()).toBeNull();
    expect(store.activeBanner()?.id).toBe('b1');
    expect(store.categories().map((c) => c.slug)).toEqual(['abstract', 'portraits']);
    expect(store.promotedCodes().length).toBe(1);
    expect(store.storeIntro()?.artistName).toBe('Wejdan');
    expect(store.heroArtworks().length).toBe(0);
    expect(store.highlights().length).toBe(0);
  });

  it('handles empty / error states cleanly and recovers on reload()', () => {
    store.load(true);

    httpMock
      .expectOne('/api/v1/home')
      .flush(
        { code: 'INTERNAL_SERVER_ERROR', detail: 'Backend unavailable' },
        { status: 503, statusText: 'Service Unavailable' },
      );
    const catReq = httpMock.expectOne('/api/v1/categories');
    expect(catReq.cancelled).toBe(true);

    expect(store.loading()).toBe(false);
    expect(store.error()).toBeTruthy();

    store.reload();
    httpMock.expectOne('/api/v1/home').flush(mockHome);
    httpMock.expectOne('/api/v1/categories').flush([]);

    expect(store.error()).toBeNull();
    expect(store.loaded()).toBe(true);
  });

  it('copies promoted code to clipboard, sets copiedCode state, and fires a toast', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const ok = await store.copyPromoCode('CAIRO15');

    expect(ok).toBe(true);
    expect(writeText).toHaveBeenCalledWith('CAIRO15');
    expect(store.copiedCode()).toBe('CAIRO15');
    expect(toast.toasts().length).toBe(1);
    expect(toast.toasts()[0]?.message).toContain('CAIRO15');
  });
});
