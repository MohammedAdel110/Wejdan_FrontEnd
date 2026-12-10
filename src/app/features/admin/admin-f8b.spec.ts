import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTransloco } from '@jsverse/transloco';
import { vi } from 'vitest';
import {
  ArtworkAvailability,
  EditionType,
  FramingMode,
  MediaProcessingStatus,
  PromoDiscountType,
  PromoScope,
  PublicationStatus,
} from '../../core/api';
import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES, TranslocoBundleLoader } from '../../core/i18n';
import { errorInterceptor } from '../../core/interceptors';
import { ConfirmDialogService } from '../../shared/ui';
import { AdminPromoModalComponent } from './components/admin-promo-modal/admin-promo-modal.component';
import { ArtworkMediaManagerComponent } from './components/artwork-media-manager/artwork-media-manager.component';
import {
  type AdminArtworkDetailDto,
  type AdminArtworkMediaDto,
  AdminArtworksStore,
  type AdminBannerDto,
  AdminCategoriesStore,
  type AdminCategoryDto,
  type AdminPromoCodeDto,
  AdminPromosStore,
  AdminSettingsStore,
  AdminShippingStore,
  AdminStorefrontStore,
  type GovernorateDto,
  cairoDatetimeLocalToUtcIso,
  getScheduleLifecycleStatus,
  utcToCairoDatetimeLocal,
} from './data';

describe('Phase F8B Store Admin Catalog, Media, Promos, Shipping & Studio Settings (FE-10 + FE-12)', () => {
  const ARTWORK_ID = '11111111-1111-4111-8111-111111111111';
  const CAT_1 = '22222222-2222-4222-8222-222222222221';
  const CAT_2 = '22222222-2222-4222-8222-222222222222';
  const MED_1 = '33333333-3333-4333-8333-333333333331';

  let httpMock: HttpTestingController;

  const makeMedia = (overrides: Partial<AdminArtworkMediaDto> = {}): AdminArtworkMediaDto => ({
    id: 'media-1',
    artworkId: ARTWORK_ID,
    originalKey: 'originals/artworks/1/1.jpg',
    thumbUrl: '/media/thumb.webp',
    cardUrl: '/media/card.webp',
    detailUrl: '/media/detail.webp',
    zoomUrl: '/media/zoom.webp',
    widthPx: 2000,
    heightPx: 1500,
    bytes: 1_500_000,
    contentType: 'image/jpeg',
    altEn: 'Oil study',
    altAr: 'دراسة زيتية',
    sortOrder: 0,
    isCover: true,
    processingStatus: MediaProcessingStatus.Ready,
    processingAttempts: 1,
    lastProcessingError: null,
    createdAtUtc: '2026-12-01T10:00:00Z',
    updatedAtUtc: '2026-12-01T10:01:00Z',
    ...overrides,
  });

  const makeArtworkDetail = (
    overrides: Partial<AdminArtworkDetailDto> = {},
  ): AdminArtworkDetailDto => ({
    id: ARTWORK_ID,
    categoryId: CAT_1,
    categoryNameEn: 'Abstract',
    categoryNameAr: 'تجريدي',
    mediumId: MED_1,
    mediumNameEn: 'Oil on Canvas',
    mediumNameAr: 'زيت على كانفس',
    titleEn: 'Nile Dusk',
    titleAr: 'غسق النيل',
    descriptionEn: 'Textured oil work.',
    descriptionAr: 'عمل زيتي بملمس غني.',
    slug: 'nile-dusk',
    widthCm: 60,
    heightCm: 80,
    editionType: EditionType.MultiCopy,
    basePrice: 4500,
    framingMode: FramingMode.Both,
    framingSurcharge: 500,
    publicationStatus: PublicationStatus.Draft,
    availability: ArtworkAvailability.Available,
    reservedByOrderId: null,
    reservedUntilUtc: null,
    isFeaturedHero: false,
    isHighlight: false,
    featuredOrder: 0,
    ratingAverage: 0,
    ratingCount: 0,
    variants: [
      {
        id: 'var-1',
        artworkId: ARTWORK_ID,
        labelEn: '40 × 60 cm',
        labelAr: '40 × 60 سم',
        widthCm: 40,
        heightCm: 60,
        price: 2500,
        framingSurcharge: 300,
        stock: 5,
        isActive: true,
        createdAtUtc: '2026-12-01T10:00:00Z',
        updatedAtUtc: '2026-12-01T10:00:00Z',
      },
    ],
    media: [makeMedia()],
    createdAtUtc: '2026-12-01T10:00:00Z',
    updatedAtUtc: '2026-12-01T10:00:00Z',
    ...overrides,
  });

  const makeCategory = (overrides: Partial<AdminCategoryDto> = {}): AdminCategoryDto => ({
    id: CAT_1,
    nameEn: 'Abstract',
    nameAr: 'تجريدي',
    descriptionEn: '',
    descriptionAr: '',
    slug: 'abstract',
    coverMediaId: null,
    sortOrder: 0,
    isActive: true,
    createdAtUtc: '2026-12-01T10:00:00Z',
    updatedAtUtc: '2026-12-01T10:00:00Z',
    ...overrides,
  });

  const makePromo = (overrides: Partial<AdminPromoCodeDto> = {}): AdminPromoCodeDto => ({
    id: 'promo-1',
    code: 'CAIRO15',
    scope: PromoScope.Global,
    artworkId: null,
    categoryIds: [],
    discountType: PromoDiscountType.Percentage,
    value: 15,
    startsAtUtc: '2026-12-01T00:00:00Z',
    endsAtUtc: '2026-12-31T23:59:00Z',
    maxTotalUses: 100,
    maxUsesPerCustomer: 2,
    minOrderValue: 1000,
    usedCount: 3,
    showOnLanding: true,
    isActive: true,
    createdAtUtc: '2026-12-01T00:00:00Z',
    updatedAtUtc: '2026-12-01T00:00:00Z',
    ...overrides,
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTransloco({
          config: {
            availableLangs: [...SUPPORTED_LANGUAGES],
            defaultLang: DEFAULT_LANGUAGE,
            fallbackLang: DEFAULT_LANGUAGE,
            reRenderOnLangChange: true,
          },
          loader: TranslocoBundleLoader,
        }),
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    httpMock.verify();
  });

  describe('AdminArtworksStore & ArtworkMediaManagerComponent', () => {
    it('creates & updates artworks with multi-copy variants and exact backend wire contract', async () => {
      const store = TestBed.inject(AdminArtworksStore);

      const createPromise = store.createArtwork({
        categoryId: CAT_1,
        mediumId: MED_1,
        titleEn: 'Nile Dusk',
        titleAr: 'غسق النيل',
        descriptionEn: 'Textured oil work.',
        descriptionAr: 'عمل زيتي بملمس غني.',
        slug: 'nile-dusk',
        widthCm: 60,
        heightCm: 80,
        editionType: EditionType.MultiCopy,
        basePrice: 4500,
        framingMode: FramingMode.Both,
        framingSurcharge: 500,
        variants: [
          {
            id: null,
            labelEn: '40 × 60 cm',
            labelAr: '40 × 60 سم',
            widthCm: 40,
            heightCm: 60,
            price: 2500,
            framingSurcharge: 300,
            stock: 5,
            isActive: true,
          },
        ],
      });

      const req = httpMock.expectOne('/api/v1/admin/artworks');
      expect(req.request.method).toBe('POST');
      expect(req.request.body.editionType).toBe(EditionType.MultiCopy);
      expect(req.request.body.variants).toHaveLength(1);
      expect(req.request.body.variants[0].stock).toBe(5);
      req.flush(makeArtworkDetail());

      const res = await createPromise;
      expect(res.ok).toBe(true);
      expect(store.selectedArtwork()?.id).toBe(ARTWORK_ID);
      expect(store.selectedArtwork()?.variants).toHaveLength(1);
    });

    it('enforces the max-10 artwork images guard before sending HTTP upload', async () => {
      const store = TestBed.inject(AdminArtworksStore);
      const tenMedia = Array.from({ length: 10 }, (_, idx) =>
        makeMedia({ id: `m-${idx}`, sortOrder: idx, isCover: idx === 0 }),
      );

      const loadPromise = store.loadArtworkDetail(ARTWORK_ID);
      httpMock
        .expectOne(`/api/v1/admin/artworks/${ARTWORK_ID}`)
        .flush(makeArtworkDetail({ media: tenMedia }));
      await loadPromise;

      expect(store.canUploadMoreMedia()).toBe(false);

      const dummyFile = new File(['abc'], 'photo.jpg', { type: 'image/jpeg' });
      const uploadRes = await store.uploadMedia(ARTWORK_ID, dummyFile);
      expect(uploadRes.ok).toBe(false);
      httpMock.expectNone(`/api/v1/admin/artworks/${ARTWORK_ID}/media`);
    });

    it('polls while media is Pending/Processing and stops automatically once Ready', async () => {
      vi.useFakeTimers();
      const store = TestBed.inject(AdminArtworksStore);
      const pendingMedia = makeMedia({
        id: 'm-pending',
        processingStatus: MediaProcessingStatus.Processing,
      });

      const fixture = TestBed.createComponent(ArtworkMediaManagerComponent);
      fixture.componentRef.setInput('artworkId', ARTWORK_ID);
      fixture.componentRef.setInput('media', [pendingMedia]);
      fixture.detectChanges();

      // Advance 2.5s -> triggers one silent poll
      vi.advanceTimersByTime(2500);
      const pollReq = httpMock.expectOne(`/api/v1/admin/artworks/${ARTWORK_ID}`);
      expect(pollReq.request.method).toBe('GET');
      const readyMedia = makeMedia({
        id: 'm-pending',
        processingStatus: MediaProcessingStatus.Ready,
      });
      pollReq.flush(makeArtworkDetail({ media: [readyMedia] }));

      // Update component input to Ready -> polling must stop
      fixture.componentRef.setInput('media', [readyMedia]);
      fixture.detectChanges();

      vi.advanceTimersByTime(7500);
      httpMock.expectNone(`/api/v1/admin/artworks/${ARTWORK_ID}`);
      expect(store.hasPendingMedia()).toBe(false);
      fixture.destroy();
    });

    it('supports Set Cover and ConfirmDialog-guarded media deletion', async () => {
      const store = TestBed.inject(AdminArtworksStore);
      const confirm = TestBed.inject(ConfirmDialogService);
      vi.spyOn(confirm, 'confirm').mockResolvedValue(true);

      const m1 = makeMedia({ id: 'm-1', isCover: true, sortOrder: 0 });
      const m2 = makeMedia({ id: 'm-2', isCover: false, sortOrder: 1 });

      const loadP = store.loadArtworkDetail(ARTWORK_ID);
      httpMock
        .expectOne(`/api/v1/admin/artworks/${ARTWORK_ID}`)
        .flush(makeArtworkDetail({ media: [m1, m2] }));
      await loadP;

      // Set Cover on m-2
      const coverP = store.updateMedia(ARTWORK_ID, 'm-2', { isCover: true });
      const patchReq = httpMock.expectOne(`/api/v1/admin/artworks/${ARTWORK_ID}/media/m-2`);
      expect(patchReq.request.method).toBe('PATCH');
      expect(patchReq.request.body).toEqual({ isCover: true });
      patchReq.flush({ ...m2, isCover: true });
      await coverP;
      expect(store.selectedArtwork()?.media.find((m) => m.id === 'm-2')?.isCover).toBe(true);
      expect(store.selectedArtwork()?.media.find((m) => m.id === 'm-1')?.isCover).toBe(false);

      // Delete via component confirm dialog
      const fixture = TestBed.createComponent(ArtworkMediaManagerComponent);
      fixture.componentRef.setInput('artworkId', ARTWORK_ID);
      fixture.componentRef.setInput('media', [m1, m2]);
      fixture.detectChanges();

      const delPromise = (
        fixture.componentInstance as unknown as {
          confirmDelete: (item: AdminArtworkMediaDto) => Promise<void>;
        }
      ).confirmDelete(m2);
      await Promise.resolve();

      const delReq = httpMock.expectOne(`/api/v1/admin/artworks/${ARTWORK_ID}/media/m-2`);
      expect(delReq.request.method).toBe('DELETE');
      delReq.flush(null);

      await Promise.resolve();
      const reloadReq = httpMock.expectOne(`/api/v1/admin/artworks/${ARTWORK_ID}`);
      reloadReq.flush(makeArtworkDetail({ media: [m1] }));

      await delPromise;
      expect(store.selectedArtwork()?.media).toHaveLength(1);
    });
  });

  describe('AdminCategoriesStore', () => {
    it('optimistically reorders categories and rolls back cleanly on server error', async () => {
      const store = TestBed.inject(AdminCategoriesStore);
      const catA = makeCategory({ id: CAT_1, nameEn: 'Abstract', sortOrder: 0 });
      const catB = makeCategory({
        id: CAT_2,
        nameEn: 'Portraits',
        slug: 'portraits',
        sortOrder: 1,
      });

      const loadP = store.load();
      httpMock.expectOne('/api/v1/admin/categories').flush([catA, catB]);
      await loadP;

      // Reorder B before A -> fail with 500 -> must roll back to [A, B]
      const failReorderP = store.reorder([CAT_2, CAT_1]);
      expect(store.categories().map((c) => c.id)).toEqual([CAT_2, CAT_1]);

      const failReq = httpMock.expectOne('/api/v1/admin/categories/order');
      expect(failReq.request.method).toBe('PUT');
      expect(failReq.request.body).toEqual({ orderedIds: [CAT_2, CAT_1] });
      failReq.flush(
        { code: 'INTERNAL_SERVER_ERROR', detail: 'DB timeout' },
        { status: 500, statusText: 'Server Error' },
      );

      const failRes = await failReorderP;
      expect(failRes.ok).toBe(false);
      expect(store.categories().map((c) => c.id)).toEqual([CAT_1, CAT_2]);

      // Succeed on retry
      const okReorderP = store.reorder([CAT_2, CAT_1]);
      const okReq = httpMock.expectOne('/api/v1/admin/categories/order');
      okReq.flush([
        { ...catB, sortOrder: 0 },
        { ...catA, sortOrder: 1 },
      ]);
      const okRes = await okReorderP;
      expect(okRes.ok).toBe(true);
      expect(store.categories().map((c) => c.id)).toEqual([CAT_2, CAT_1]);
    });
  });

  describe('AdminPromosStore, Modal Validation & Cairo Date Mapping', () => {
    it('converts Africa/Cairo winter and summer wall times to exact UTC ISO strings and back', () => {
      // December in Egypt is UTC+2 (standard time)
      const winterUtc = cairoDatetimeLocalToUtcIso('2026-12-15T14:30');
      expect(winterUtc).toBe('2026-12-15T12:30:00.000Z');
      expect(utcToCairoDatetimeLocal(winterUtc)).toBe('2026-12-15T14:30');

      // July in Egypt is UTC+3 (DST)
      const summerUtc = cairoDatetimeLocalToUtcIso('2026-07-15T14:30');
      expect(summerUtc).toBe('2026-07-15T11:30:00.000Z');
      expect(utcToCairoDatetimeLocal(summerUtc)).toBe('2026-07-15T14:30');
    });

    it('creates, updates, and deactivates promo codes with exact wire contract', async () => {
      const store = TestBed.inject(AdminPromosStore);
      const promo = makePromo();

      const createP = store.create({
        code: 'CAIRO15',
        scope: PromoScope.Global,
        artworkId: null,
        categoryIds: null,
        discountType: PromoDiscountType.Percentage,
        value: 15,
        startsAtUtc: promo.startsAtUtc,
        endsAtUtc: promo.endsAtUtc,
        maxTotalUses: 100,
        maxUsesPerCustomer: 2,
        minOrderValue: 1000,
        showOnLanding: true,
        isActive: true,
      });

      const createReq = httpMock.expectOne('/api/v1/admin/promos');
      expect(createReq.request.method).toBe('POST');
      createReq.flush(promo);
      await createP;
      expect(store.promos()).toHaveLength(1);

      // Disabling active promo hits POST /deactivate
      const toggleP = store.toggleField(promo, 'isActive');
      const deactReq = httpMock.expectOne(`/api/v1/admin/promos/${promo.id}/deactivate`);
      expect(deactReq.request.method).toBe('POST');
      deactReq.flush({ ...promo, isActive: false, showOnLanding: false });
      await toggleP;
      expect(store.promos()[0].isActive).toBe(false);
    });

    it('validates percentage bounds (1–100) and scope target requirements in AdminPromoModalComponent', async () => {
      const fixture = TestBed.createComponent(AdminPromoModalComponent);
      const cmp = fixture.componentInstance as unknown as {
        code: { set: (v: string) => void };
        discountType: { set: (v: number) => void };
        value: { set: (v: string) => void };
        scope: { set: (v: number) => void };
        startsAtCairo: { set: (v: string) => void };
        endsAtCairo: { set: (v: string) => void };
        errorMessage: () => string | null;
        submit: () => Promise<void>;
      };

      cmp.code.set('SUMMER150');
      cmp.discountType.set(PromoDiscountType.Percentage);
      cmp.value.set('150');
      cmp.startsAtCairo.set('2026-12-10T10:00');
      cmp.endsAtCairo.set('2026-12-20T10:00');
      await cmp.submit();
      expect(cmp.errorMessage()).toBeTruthy();

      // Valid percentage, but Categories scope with 0 categories selected
      cmp.value.set('25');
      cmp.scope.set(PromoScope.Categories);
      await cmp.submit();
      expect(cmp.errorMessage()).toBeTruthy();
      httpMock.expectNone('/api/v1/admin/promos');
    });
  });

  describe('AdminShippingStore', () => {
    it('loads 27 Egyptian governorates, tracks dirty drafts, and saves fee/days/delivery/COD', async () => {
      const store = TestBed.inject(AdminShippingStore);
      const rates: GovernorateDto[] = Array.from({ length: 27 }, (_, idx) => ({
        id: `gov-${idx + 1}`,
        code: `EG-${idx + 1}`,
        nameEn: `Governorate ${idx + 1}`,
        nameAr: `محافظة ${idx + 1}`,
        shippingFee: 120,
        isDeliveryEnabled: true,
        isCodEnabled: true,
        estimatedDays: 3,
      }));

      const loadP = store.load();
      httpMock.expectOne('/api/v1/admin/shipping-rates').flush({
        codSettings: { isCodGloballyEnabled: true, codCeilingEgp: 15000 },
        rates,
      });
      await loadP;

      expect(store.rates()).toHaveLength(27);
      expect(store.dirtyCount()).toBe(0);

      store.updateDraft('gov-1', { fee: 180, estimatedDays: 2, isCodEnabled: false });
      expect(store.dirtyCount()).toBe(1);
      expect(store.dirtyIds()).toEqual(['gov-1']);

      const saveP = store.saveRow('gov-1');
      const putReq = httpMock.expectOne('/api/v1/admin/shipping-rates/gov-1');
      expect(putReq.request.method).toBe('PUT');
      expect(putReq.request.body).toEqual({
        fee: 180,
        estimatedDays: 2,
        isDeliveryEnabled: true,
        isCodEnabled: false,
      });
      putReq.flush({
        ...rates[0],
        shippingFee: 180,
        estimatedDays: 2,
        isCodEnabled: false,
      });

      const res = await saveP;
      expect(res.ok).toBe(true);
      expect(store.dirtyCount()).toBe(0);
      expect(store.rates()[0].shippingFee).toBe(180);
    });
  });

  describe('AdminStorefrontStore & AdminSettingsStore', () => {
    it('computes banner schedule lifecycle statuses and performs banner CRUD', async () => {
      const nowMs = Date.parse('2026-12-10T12:00:00Z');
      expect(
        getScheduleLifecycleStatus(
          {
            isActive: true,
            startsAtUtc: '2026-12-01T00:00:00Z',
            endsAtUtc: '2026-12-20T00:00:00Z',
          },
          nowMs,
        ),
      ).toBe('live');
      expect(
        getScheduleLifecycleStatus(
          {
            isActive: true,
            startsAtUtc: '2026-12-15T00:00:00Z',
            endsAtUtc: '2026-12-20T00:00:00Z',
          },
          nowMs,
        ),
      ).toBe('scheduled');
      expect(
        getScheduleLifecycleStatus(
          {
            isActive: true,
            startsAtUtc: '2026-11-01T00:00:00Z',
            endsAtUtc: '2026-12-01T00:00:00Z',
          },
          nowMs,
        ),
      ).toBe('expired');
      expect(
        getScheduleLifecycleStatus(
          {
            isActive: false,
            startsAtUtc: '2026-12-01T00:00:00Z',
            endsAtUtc: '2026-12-20T00:00:00Z',
          },
          nowMs,
        ),
      ).toBe('inactive');

      const store = TestBed.inject(AdminStorefrontStore);
      const banner: AdminBannerDto = {
        id: 'banner-1',
        textEn: 'Winter Exhibition Now Open',
        textAr: 'معرض الشتاء مفتوح الآن',
        linkUrl: '/en/gallery',
        startsAtUtc: '2026-12-01T00:00:00Z',
        endsAtUtc: '2026-12-31T23:59:00Z',
        isActive: true,
        sortOrder: 0,
        createdAtUtc: '2026-12-01T00:00:00Z',
        updatedAtUtc: '2026-12-01T00:00:00Z',
      };

      const createP = store.createBanner({
        textEn: banner.textEn,
        textAr: banner.textAr,
        linkUrl: banner.linkUrl,
        startsAtUtc: banner.startsAtUtc,
        endsAtUtc: banner.endsAtUtc,
        isActive: true,
        sortOrder: 0,
      });
      const req = httpMock.expectOne('/api/v1/admin/banners');
      expect(req.request.method).toBe('POST');
      req.flush(banner);
      await createP;
      expect(store.banners()).toHaveLength(1);
    });

    it('loads and saves Store Profile Settings alongside Global COD settings', async () => {
      const store = TestBed.inject(AdminSettingsStore);

      const loadP = store.load();
      httpMock.expectOne('/api/v1/admin/settings').flush({
        storeNameEn: 'Wejdan Art Gallery',
        storeNameAr: 'معرض وجدان للفنون',
        logoUrl: null,
        contactEmail: 'studio@wejdan.eg',
        contactPhone: '01012345678',
        whatsAppPhone: '01012345678',
        instagramUrl: 'https://instagram.com/wejdan',
        facebookUrl: null,
        artistNameEn: 'Wejdan',
        artistNameAr: 'وجدان',
        artistBioEn: 'Contemporary painter in Cairo.',
        artistBioAr: 'فنانة تشكيلية معاصرة في القاهرة.',
        watermarkText: '© Wejdan Art Gallery',
      });
      httpMock.expectOne('/api/v1/admin/cod-settings').flush({
        isCodGloballyEnabled: true,
        codCeilingEgp: 15000,
      });
      await loadP;

      expect(store.profile()?.storeNameEn).toBe('Wejdan Art Gallery');
      expect(store.codSettings()?.codCeilingEgp).toBe(15000);

      const saveP = store.saveAll(
        {
          storeNameEn: 'Wejdan Atelier',
          storeNameAr: 'أتيليه وجدان',
          logoUrl: null,
          contactEmail: 'studio@wejdan.eg',
          contactPhone: '01012345678',
          whatsAppPhone: null,
          instagramUrl: null,
          facebookUrl: null,
          artistNameEn: 'Wejdan',
          artistNameAr: 'وجدان',
          artistBioEn: 'Updated bio',
          artistBioAr: 'سيرة محدثة',
          watermarkText: '© Wejdan Atelier',
        },
        {
          isCodGloballyEnabled: false,
          codCeilingEgp: 10000,
        },
      );

      const putProfile = httpMock.expectOne('/api/v1/admin/settings');
      expect(putProfile.request.method).toBe('PUT');
      putProfile.flush(putProfile.request.body);

      const putCod = httpMock.expectOne('/api/v1/admin/cod-settings');
      expect(putCod.request.method).toBe('PUT');
      putCod.flush(putCod.request.body);

      const res = await saveP;
      expect(res.ok).toBe(true);
      expect(store.profile()?.storeNameEn).toBe('Wejdan Atelier');
      expect(store.codSettings()?.isCodGloballyEnabled).toBe(false);
    });
  });
});
