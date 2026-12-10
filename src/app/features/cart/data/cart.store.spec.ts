import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { EditionType, RoleNames } from '../../../core/api';
import { AuthStore } from '../../../core/auth';
import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES, TranslocoBundleLoader } from '../../../core/i18n';
import { errorInterceptor } from '../../../core/interceptors';
import { APPLIED_PROMO_STORAGE_KEY, CartStore, GUEST_CART_STORAGE_KEY } from './cart.store';

describe('CartStore Guest & Customer Bridge (BR-30 & FR-CART-03)', () => {
  let cartStore: CartStore;
  let authStore: AuthStore;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    localStorage.removeItem(GUEST_CART_STORAGE_KEY);
    sessionStorage.removeItem(APPLIED_PROMO_STORAGE_KEY);

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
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

    authStore = TestBed.inject(AuthStore);
    cartStore = TestBed.inject(CartStore);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    localStorage.removeItem(GUEST_CART_STORAGE_KEY);
    sessionStorage.removeItem(APPLIED_PROMO_STORAGE_KEY);
    httpMock.verify();
  });

  it('adds guest original to localStorage, updates itemCount badge, and enforces BR-30 duplicate prevention', async () => {
    expect(cartStore.itemCount()).toBe(0);

    const first = await cartStore.addItem({
      artworkId: 'orig-1',
      slug: 'nile-sunset',
      title: 'Nile Sunset',
      editionType: EditionType.Original,
      variantId: null,
      variantLabel: null,
      widthCm: 60,
      heightCm: 80,
      isFramed: true,
      unitPrice: 13300,
      availableStock: 1,
      coverThumbUrl: '/media/thumb.webp',
    });

    expect(first.ok).toBe(true);
    expect(cartStore.itemCount()).toBe(1);
    expect(cartStore.hasOriginalInBag('orig-1')).toBe(true);

    const persisted = JSON.parse(localStorage.getItem(GUEST_CART_STORAGE_KEY) || '[]');
    expect(persisted.length).toBe(1);
    expect(persisted[0].artworkId).toBe('orig-1');
    expect(persisted[0].isFramed).toBe(true);
    expect(persisted[0].quantity).toBe(1);

    // Attempting to add the same original a second time is rejected (BR-30)
    const duplicate = await cartStore.addItem({
      artworkId: 'orig-1',
      slug: 'nile-sunset',
      title: 'Nile Sunset',
      editionType: EditionType.Original,
      variantId: null,
      variantLabel: null,
      widthCm: 60,
      heightCm: 80,
      isFramed: false,
      unitPrice: 12500,
      availableStock: 1,
      coverThumbUrl: null,
    });

    expect(duplicate.ok).toBe(false);
    expect(duplicate.reason).toBe('ORIGINAL_ALREADY_IN_CART');
    expect(cartStore.itemCount()).toBe(1);
  });

  it('enforces multi-copy variant stock ceiling across framed/unframed guest lines', async () => {
    const res1 = await cartStore.addItem({
      artworkId: 'mc-1',
      slug: 'edition-1',
      title: 'Edition 1',
      editionType: EditionType.MultiCopy,
      variantId: 'var-1',
      variantLabel: 'Medium',
      widthCm: 50,
      heightCm: 70,
      isFramed: false,
      quantity: 2,
      unitPrice: 3000,
      availableStock: 2,
      coverThumbUrl: null,
    });
    expect(res1.ok).toBe(true);
    expect(cartStore.itemCount()).toBe(2);

    const res2 = await cartStore.addItem({
      artworkId: 'mc-1',
      slug: 'edition-1',
      title: 'Edition 1',
      editionType: EditionType.MultiCopy,
      variantId: 'var-1',
      variantLabel: 'Medium',
      widthCm: 50,
      heightCm: 70,
      isFramed: true,
      quantity: 1,
      unitPrice: 3500,
      availableStock: 2,
      coverThumbUrl: null,
    });
    expect(res2.ok).toBe(false);
    expect(res2.reason).toBe('OUT_OF_STOCK');
    expect(cartStore.itemCount()).toBe(2);
  });

  it('calls POST /api/v1/me/cart/items for authenticated Customer and blocks StoreAdmin accounts', async () => {
    authStore.setAuthenticatedUser({
      id: 'cust-1',
      email: 'collector@wejdan.art',
      fullName: 'Layla',
      phone: '01012345678',
      role: RoleNames.Customer,
      preferredLanguage: 'en',
      profileCompleted: true,
      needsOnboarding: false,
      codBlocked: false,
      isFlagged: false,
    });
    TestBed.flushEffects();

    // Initial server cart sync triggered by customer auth effect
    httpMock.expectOne('/api/v1/me/cart').flush({
      cartId: 'c1',
      items: [],
      subtotal: 0,
      totalQuantity: 0,
      hasWarnings: false,
      warnings: [],
    });

    const addPromise = cartStore.addItem({
      artworkId: 'orig-9',
      slug: 'nile-blue',
      title: 'Nile Blue',
      editionType: EditionType.Original,
      variantId: null,
      variantLabel: null,
      widthCm: 60,
      heightCm: 80,
      isFramed: true,
      unitPrice: 9500,
      availableStock: 1,
      coverThumbUrl: null,
    });

    const postReq = httpMock.expectOne('/api/v1/me/cart/items');
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body).toEqual({
      artworkId: 'orig-9',
      variantId: null,
      isFramed: true,
      quantity: 1,
    });
    postReq.flush({
      cartId: 'c1',
      items: [],
      subtotal: 9500,
      totalQuantity: 3,
      hasWarnings: false,
      warnings: [],
    });

    const result = await addPromise;
    expect(result.ok).toBe(true);
    expect(cartStore.itemCount()).toBe(3);

    // Staff account cannot purchase
    authStore.setAuthenticatedUser({
      id: 'admin-1',
      email: 'admin@wejdan.art',
      fullName: 'Admin',
      phone: null,
      role: RoleNames.StoreAdmin,
      preferredLanguage: 'en',
      profileCompleted: true,
      needsOnboarding: false,
      codBlocked: false,
      isFlagged: false,
    });
    TestBed.flushEffects();

    const staffRes = await cartStore.addItem({
      artworkId: 'orig-9',
      slug: 'nile-blue',
      title: 'Nile Blue',
      editionType: EditionType.Original,
      variantId: null,
      variantLabel: null,
      widthCm: 60,
      heightCm: 80,
      isFramed: false,
      unitPrice: 9500,
      availableStock: 1,
      coverThumbUrl: null,
    });
    expect(staffRes.ok).toBe(false);
    expect(staffRes.reason).toBe('STAFF_FORBIDDEN');
    expect(cartStore.itemCount()).toBe(0);
  });
});
