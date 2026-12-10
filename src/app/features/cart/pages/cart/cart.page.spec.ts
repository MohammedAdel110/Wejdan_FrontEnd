import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { EditionType, RoleNames } from '../../../../core/api';
import { AuthStore } from '../../../../core/auth';
import {
  DEFAULT_LANGUAGE,
  LanguageService,
  SUPPORTED_LANGUAGES,
  TranslocoBundleLoader,
} from '../../../../core/i18n';
import { errorInterceptor } from '../../../../core/interceptors';
import { APPLIED_PROMO_STORAGE_KEY, CartDto, CartStore, GUEST_CART_STORAGE_KEY } from '../../data';
import { CartPageComponent } from './cart.page';

describe('CartPageComponent (FE-08: FR-CART-01, FR-CART-02, FR-CART-03, BR-30)', () => {
  let authStore: AuthStore;
  let cartStore: CartStore;
  let httpMock: HttpTestingController;

  const sampleCustomer = {
    id: 'cust-1',
    email: 'collector@wejdan.art',
    fullName: 'Layla Mansour',
    phone: '01012345678',
    role: RoleNames.Customer,
    preferredLanguage: 'en',
    profileCompleted: true,
    needsOnboarding: false,
    codBlocked: false,
    isFlagged: false,
  } as const;

  const revalidatedCartWithWarnings: CartDto = {
    cartId: 'cart-1',
    items: [
      {
        id: 'item-orig-1',
        artworkId: 'art-orig-1',
        slug: 'nile-dusk',
        title: 'Nile Dusk',
        titleEn: 'Nile Dusk',
        titleAr: 'غسق النيل',
        editionType: EditionType.Original,
        variantId: null,
        variantLabel: null,
        widthCm: 60,
        heightCm: 80,
        isFramed: true,
        quantity: 1,
        priceWhenAdded: 12000,
        currentUnitPrice: 13500,
        lineSubtotal: 13500,
        priceChanged: true,
        isAvailable: true,
        availableStock: 1,
        coverThumbUrl: '/media/nile-dusk.webp',
      },
      {
        id: 'item-mc-1',
        artworkId: 'art-mc-1',
        slug: 'cairo-lines',
        title: 'Cairo Lines',
        titleEn: 'Cairo Lines',
        titleAr: 'خطوط القاهرة',
        editionType: EditionType.MultiCopy,
        variantId: 'var-1',
        variantLabel: 'Medium 50×70',
        widthCm: 50,
        heightCm: 70,
        isFramed: false,
        quantity: 2,
        priceWhenAdded: 2500,
        currentUnitPrice: 2500,
        lineSubtotal: 5000,
        priceChanged: false,
        isAvailable: true,
        availableStock: 5,
        coverThumbUrl: null,
      },
    ],
    subtotal: 18500,
    totalQuantity: 3,
    hasWarnings: true,
    warnings: [
      {
        cartItemId: 'item-orig-1',
        artworkId: 'art-orig-1',
        code: 'PRICE_CHANGED',
        message: 'Price updated from 12000.00 EGP to 13500.00 EGP.',
        oldPrice: 12000,
        newPrice: 13500,
        availableStock: 1,
      },
    ],
  };

  const flushMicrotasks = async () => {
    for (let i = 0; i < 6; i++) {
      await Promise.resolve();
    }
  };

  beforeEach(async () => {
    localStorage.removeItem(GUEST_CART_STORAGE_KEY);
    sessionStorage.removeItem(APPLIED_PROMO_STORAGE_KEY);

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
          },
          loader: TranslocoBundleLoader,
        }),
      ],
    });

    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load('en'));
    const language = TestBed.inject(LanguageService);
    language.applyLanguage('en', false);

    authStore = TestBed.inject(AuthStore);
    cartStore = TestBed.inject(CartStore);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    localStorage.removeItem(GUEST_CART_STORAGE_KEY);
    sessionStorage.removeItem(APPLIED_PROMO_STORAGE_KEY);
    httpMock.verify();
  });

  it('revalidates server cart on load, renders warnings banner, enforces BR-30 original qty=1 lock, and handles promo apply/error/remove', async () => {
    authStore.setAuthenticatedUser(sampleCustomer);
    TestBed.flushEffects();
    httpMock.expectOne('/api/v1/me/cart').flush(revalidatedCartWithWarnings);

    const fixture = TestBed.createComponent(CartPageComponent);
    fixture.detectChanges();

    // CartPage triggers authoritative GET /api/v1/me/cart on load
    const getCartReq = httpMock.expectOne('/api/v1/me/cart');
    getCartReq.flush(revalidatedCartWithWarnings);

    await flushMicrotasks();

    // Flush silent public artwork framing-mode lookups for available slugs
    httpMock
      .match((req) => req.url.startsWith('/api/v1/artworks/'))
      .forEach((req) => {
        req.flush({
          id: 'art-orig-1',
          slug: 'nile-dusk',
          title: 'Nile Dusk',
          description: '',
          categoryId: 'cat-1',
          categoryName: 'Abstract',
          categorySlug: 'abstract',
          mediumId: 'med-1',
          mediumName: 'Oil',
          widthCm: 60,
          heightCm: 80,
          editionType: EditionType.Original,
          basePrice: 12700,
          framingMode: 2,
          framingSurcharge: 800,
          availability: 0,
          isAvailableForPurchase: true,
          isSoldOriginal: false,
          isFeaturedHero: false,
          isHighlight: false,
          ratingAverage: 0,
          ratingCount: 0,
          variants: [],
          media: [],
          createdAtUtc: '2026-12-01T00:00:00Z',
        });
      });

    await flushMicrotasks();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Nile Dusk');
    expect(el.textContent).toContain('EGP 18,500');
    expect(el.querySelector('.cart-warnings')?.textContent).toContain('EGP 12,000');
    expect(el.querySelector('.cart-warnings')?.textContent).toContain('EGP 13,500');

    // BR-30: Original row has locked qty=1 indicator instead of stepper
    expect(el.querySelector('.cart-qty-locked')?.textContent).toContain('1');
    // Multi-copy row has stepper controls
    expect(el.querySelectorAll('.cart-stepper').length).toBe(1);

    // Apply expired promo code -> maps specific rule error PROMO_EXPIRED
    const failedPromoPromise = cartStore.applyPromoCode('OLD2025');
    const quoteFailReq = httpMock.expectOne('/api/v1/me/checkout/quote');
    expect(quoteFailReq.request.body).toEqual({
      addressId: null,
      governorateId: null,
      promoCode: 'OLD2025',
    });
    quoteFailReq.flush({
      governorateId: 'gov-1',
      governorateNameEn: 'Cairo',
      governorateNameAr: 'القاهرة',
      estimatedDays: 3,
      lines: [],
      subtotal: 18500,
      discountAmount: 0,
      shippingFee: 150,
      total: 18650,
      promo: {
        applied: false,
        code: 'OLD2025',
        errorCode: 'PROMO_EXPIRED',
        errorMessage: 'Promo code has expired.',
        eligibleSubtotal: 18500,
        discountAmount: 0,
      },
      codEligibility: { isEligible: true, reasonCodes: [], primaryReasonCode: null },
      isOnlineEligible: true,
    });
    const failedRes = await failedPromoPromise;
    expect(failedRes.ok).toBe(false);
    expect(failedRes.errorCode).toBe('PROMO_EXPIRED');
    fixture.detectChanges();
    expect(el.querySelector('.cart-promo__error')?.textContent).toContain('expired');

    // Apply valid promo code -> renders chip + persists for checkout + remove clears it
    const okPromoPromise = cartStore.applyPromoCode('wejdan10');
    const quoteOkReq = httpMock.expectOne('/api/v1/me/checkout/quote');
    expect(quoteOkReq.request.body.promoCode).toBe('WEJDAN10');
    quoteOkReq.flush({
      governorateId: 'gov-1',
      governorateNameEn: 'Cairo',
      governorateNameAr: 'القاهرة',
      estimatedDays: 3,
      lines: [],
      subtotal: 18500,
      discountAmount: 1850,
      shippingFee: 150,
      total: 16800,
      promo: {
        applied: true,
        code: 'WEJDAN10',
        errorCode: null,
        errorMessage: null,
        eligibleSubtotal: 18500,
        discountAmount: 1850,
      },
      codEligibility: { isEligible: true, reasonCodes: [], primaryReasonCode: null },
      isOnlineEligible: true,
    });
    const okRes = await okPromoPromise;
    expect(okRes.ok).toBe(true);
    expect(cartStore.appliedPromoCode()).toBe('WEJDAN10');
    expect(sessionStorage.getItem(APPLIED_PROMO_STORAGE_KEY)).toBe('WEJDAN10');
    fixture.detectChanges();
    expect(el.querySelector('.cart-promo-chip')?.textContent).toContain('WEJDAN10');
    expect(el.textContent).toContain('EGP 16,650');

    cartStore.removePromoCode();
    fixture.detectChanges();
    expect(cartStore.appliedPromoCode()).toBeNull();
    expect(el.querySelector('.cart-promo-chip')).toBeNull();
  });

  it('renders guest cart with Sign In to Checkout link carrying returnUrl=/en/checkout', async () => {
    await cartStore.addItem({
      artworkId: 'orig-guest-1',
      slug: 'desert-dawn',
      title: 'Desert Dawn',
      editionType: EditionType.Original,
      variantId: null,
      variantLabel: null,
      widthCm: 50,
      heightCm: 70,
      isFramed: false,
      unitPrice: 9000,
      availableStock: 1,
      coverThumbUrl: null,
    });

    const fixture = TestBed.createComponent(CartPageComponent);
    fixture.detectChanges();

    const artworkReq = httpMock.expectOne('/api/v1/artworks/desert-dawn');
    artworkReq.flush({
      id: 'orig-guest-1',
      slug: 'desert-dawn',
      title: 'Desert Dawn',
      description: '',
      categoryId: 'cat-1',
      categoryName: 'Landscape',
      categorySlug: 'landscape',
      mediumId: 'med-1',
      mediumName: 'Acrylic',
      widthCm: 50,
      heightCm: 70,
      editionType: EditionType.Original,
      basePrice: 9000,
      framingMode: 0,
      framingSurcharge: 0,
      availability: 0,
      isAvailableForPurchase: true,
      isSoldOriginal: false,
      isFeaturedHero: false,
      isHighlight: false,
      ratingAverage: 0,
      ratingCount: 0,
      variants: [],
      media: [],
      createdAtUtc: '2026-12-01T00:00:00Z',
    });

    await flushMicrotasks();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const signInCta = el.querySelector('a.cart-checkout-link') as HTMLAnchorElement;
    expect(signInCta).toBeTruthy();
    expect(signInCta.getAttribute('href')).toContain('/en/sign-in');
    expect(decodeURIComponent(signInCta.getAttribute('href') || '')).toContain(
      'returnUrl=/en/checkout',
    );
  });
});
