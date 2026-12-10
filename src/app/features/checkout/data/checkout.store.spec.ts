import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';
import {
  EditionType,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentStatus,
  RoleNames,
} from '../../../core/api';
import { AuthStore } from '../../../core/auth';
import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES, TranslocoBundleLoader } from '../../../core/i18n';
import { errorInterceptor } from '../../../core/interceptors';
import { AddressDto, GovernorateDto } from '../../account/data';
import { APPLIED_PROMO_STORAGE_KEY, CartDto, CartStore } from '../../cart/data';
import {
  BROWSER_REDIRECT_FN,
  CheckoutQuoteDto,
  CheckoutStore,
  OrderDetailDto,
  PENDING_PAYMENT_ORDER_STORAGE_KEY,
} from './index';

describe('CheckoutStore (FE-08: FR-CHK-01, FR-CHK-02, FR-CHK-03, BR-16, BR-17)', () => {
  let store: CheckoutStore;
  let authStore: AuthStore;
  let cartStore: CartStore;
  let httpMock: HttpTestingController;
  let redirectSpy: ReturnType<typeof vi.fn<(url: string) => void>>;

  const govCairo: GovernorateDto = {
    id: 'gov-cairo',
    code: 'CAI',
    nameEn: 'Cairo',
    nameAr: 'القاهرة',
    shippingFee: 150,
    isDeliveryEnabled: true,
    isCodEnabled: true,
    estimatedDays: 3,
  };

  const govRemoteDisabled: GovernorateDto = {
    id: 'gov-sinai',
    code: 'NSI',
    nameEn: 'North Sinai',
    nameAr: 'شمال سيناء',
    shippingFee: 300,
    isDeliveryEnabled: false,
    isCodEnabled: false,
    estimatedDays: 7,
  };

  const addrCairo: AddressDto = {
    id: 'addr-1',
    governorateId: 'gov-cairo',
    governorateNameEn: 'Cairo',
    governorateNameAr: 'القاهرة',
    city: 'Zamalek',
    street: '26 July St',
    building: '14',
    floor: '3',
    apartment: '9',
    landmark: null,
    isDefault: true,
  };

  const addrDisabledGov: AddressDto = {
    id: 'addr-2',
    governorateId: 'gov-sinai',
    governorateNameEn: 'North Sinai',
    governorateNameAr: 'شمال سيناء',
    city: 'Arish',
    street: 'Sea Road',
    building: '4',
    floor: null,
    apartment: null,
    landmark: null,
    isDefault: false,
  };

  const cartFixture: CartDto = {
    cartId: 'cart-1',
    items: [
      {
        id: 'ci-1',
        artworkId: 'art-1',
        slug: 'nile-blue',
        title: 'Nile Blue',
        titleEn: 'Nile Blue',
        titleAr: 'أزرق النيل',
        editionType: EditionType.Original,
        variantId: null,
        variantLabel: null,
        widthCm: 60,
        heightCm: 80,
        isFramed: true,
        quantity: 1,
        priceWhenAdded: 12000,
        currentUnitPrice: 12000,
        lineSubtotal: 12000,
        priceChanged: false,
        isAvailable: true,
        availableStock: 1,
        coverThumbUrl: '/media/nile-blue.webp',
      },
    ],
    subtotal: 12000,
    totalQuantity: 1,
    hasWarnings: false,
    warnings: [],
  };

  const quoteFixture: CheckoutQuoteDto = {
    governorateId: 'gov-cairo',
    governorateNameEn: 'Cairo',
    governorateNameAr: 'القاهرة',
    estimatedDays: 3,
    lines: [
      {
        artworkId: 'art-1',
        titleEn: 'Nile Blue',
        titleAr: 'أزرق النيل',
        variantId: null,
        variantLabelEn: null,
        variantLabelAr: null,
        isFramed: true,
        baseOrVariantPrice: 11200,
        framingSurcharge: 800,
        unitPrice: 12000,
        quantity: 1,
        lineSubtotal: 12000,
        isPromoEligible: true,
        lineDiscount: 0,
        lineTotal: 12000,
      },
    ],
    subtotal: 12000,
    discountAmount: 0,
    shippingFee: 150,
    total: 12150,
    promo: null,
    codEligibility: {
      isEligible: true,
      reasonCodes: [],
      primaryReasonCode: null,
    },
    isOnlineEligible: true,
  };

  const sampleOrder = (overrides: Partial<OrderDetailDto> = {}): OrderDetailDto => ({
    id: '11111111-1111-4111-8111-111111111111',
    orderNumber: 'WJ-2026-00042',
    customerId: 'cust-1',
    type: OrderType.Standard,
    status: OrderStatus.Pending,
    paymentStatus: PaymentStatus.AwaitingPayment,
    paymentMethod: PaymentMethod.Online,
    subtotal: 12000,
    discountAmount: 0,
    promoCodeText: null,
    shippingFee: 150,
    total: 12150,
    depositAmount: null,
    amountPaid: 0,
    balanceDue: 12150,
    customerName: 'Layla Mansour',
    phone: '01012345678',
    governorateId: 'gov-cairo',
    governorateNameEn: 'Cairo',
    governorateNameAr: 'القاهرة',
    addressText: 'Zamalek, 26 July St, Bldg 14',
    language: 'en',
    reservationExpiresAtUtc: new Date(Date.now() + 28 * 60_000).toISOString(),
    cancelReasonCode: null,
    cancelledById: null,
    items: [],
    statusHistory: [],
    createdAtUtc: new Date().toISOString(),
    updatedAtUtc: new Date().toISOString(),
    checkoutUrl: 'https://accept.paymob.com/unifiedcheckout/?publicKey=pk&clientSecret=cs',
    paymentTransactionId: 'tx-1',
    paymentExpiresAtUtc: new Date(Date.now() + 25 * 60_000).toISOString(),
    payments: [],
    ...overrides,
  });

  const flushMicrotasks = async () => {
    for (let i = 0; i < 6; i++) {
      await Promise.resolve();
    }
  };

  async function loadDefaultCheckout(quote: CheckoutQuoteDto = quoteFixture): Promise<void> {
    const loadPromise = store.loadInitialData();
    httpMock.expectOne('/api/v1/me/cart').flush(cartFixture);
    httpMock.expectOne('/api/v1/me/addresses').flush([addrCairo, addrDisabledGov]);
    httpMock.expectOne('/api/v1/governorates').flush([govCairo, govRemoteDisabled]);
    await flushMicrotasks();
    httpMock.expectOne('/api/v1/me/checkout/quote').flush(quote);
    await loadPromise;
  }

  beforeEach(async () => {
    sessionStorage.removeItem(APPLIED_PROMO_STORAGE_KEY);
    sessionStorage.removeItem(PENDING_PAYMENT_ORDER_STORAGE_KEY);
    redirectSpy = vi.fn<(url: string) => void>();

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
        { provide: BROWSER_REDIRECT_FN, useValue: redirectSpy },
        CheckoutStore,
      ],
    });

    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load('en'));

    authStore = TestBed.inject(AuthStore);
    cartStore = TestBed.inject(CartStore);
    store = TestBed.inject(CheckoutStore);
    httpMock = TestBed.inject(HttpTestingController);

    authStore.setAuthenticatedUser({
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
    });
    TestBed.flushEffects();
    httpMock.expectOne('/api/v1/me/cart').flush(cartFixture);
  });

  afterEach(() => {
    sessionStorage.removeItem(APPLIED_PROMO_STORAGE_KEY);
    sessionStorage.removeItem(PENDING_PAYMENT_ORDER_STORAGE_KEY);
    httpMock.verify();
  });

  it('refreshes quote on address/promo change, blocks disabled governorate (BR-16), and exposes COD disabled reason codes', async () => {
    await loadDefaultCheckout({
      ...quoteFixture,
      codEligibility: {
        isEligible: false,
        reasonCodes: ['COD_CEILING_EXCEEDED', 'COD_CUSTOMER_FLAGGED'],
        primaryReasonCode: 'COD_CEILING_EXCEEDED',
      },
    });

    expect(store.selectedAddressId()).toBe('addr-1');
    expect(store.isCodEligible()).toBe(false);
    expect(store.codDisabledReasonMessages().length).toBe(2);
    expect(store.codDisabledReasonMessages()[0]).toContain('maximum amount');
    expect(store.codDisabledReasonMessages()[1]).toContain('temporarily unavailable');
    expect(store.canPlaceOrder()).toBe(true);

    // Selecting disabled governorate address blocks Place Order (BR-16) without issuing a doomed quote call
    await store.selectAddress('addr-2');
    expect(store.isDeliveryDisabledForSelectedAddress()).toBe(true);
    expect(store.canPlaceOrder()).toBe(false);

    // Switching back to Cairo refreshes live quote
    const switchBack = store.selectAddress('addr-1');
    const qReq = httpMock.expectOne('/api/v1/me/checkout/quote');
    expect(qReq.request.body).toEqual({
      addressId: 'addr-1',
      governorateId: null,
      promoCode: null,
    });
    qReq.flush(quoteFixture);
    await switchBack;
    expect(store.isDeliveryDisabledForSelectedAddress()).toBe(false);
    expect(store.isCodEligible()).toBe(true);
  });

  it('reuses stable Idempotency-Key across retry of identical state and rotates when state changes', async () => {
    await loadDefaultCheckout();

    const firstKey = store.getOrCreateIdempotencyKey();
    expect(store.getOrCreateIdempotencyKey()).toBe(firstKey);

    // Transient 500 error MUST preserve the same Idempotency-Key for safe retry
    const attempt1 = store.placeOrder();
    const req1 = httpMock.expectOne('/api/v1/me/orders');
    expect(req1.request.headers.get('Idempotency-Key')).toBe(firstKey);
    req1.flush(
      { status: 500, code: 'INTERNAL_SERVER_ERROR', detail: 'Temporary failure' },
      { status: 500, statusText: 'Server Error' },
    );
    const out1 = await attempt1;
    expect(out1.kind).toBe('error');
    expect(store.getOrCreateIdempotencyKey()).toBe(firstKey);

    // Changing payment method to COD MUST rotate Idempotency-Key
    store.selectPaymentMethod(PaymentMethod.Cod);
    const rotatedKey = store.getOrCreateIdempotencyKey();
    expect(rotatedKey).not.toBe(firstKey);

    // Placing COD order sends rotated key, clears cart, and returns COD outcome
    const attempt2 = store.placeOrder();
    const req2 = httpMock.expectOne('/api/v1/me/orders');
    expect(req2.request.headers.get('Idempotency-Key')).toBe(rotatedKey);
    expect(req2.request.body.paymentMethod).toBe(PaymentMethod.Cod);
    req2.flush(
      sampleOrder({
        paymentMethod: PaymentMethod.Cod,
        status: OrderStatus.Confirmed,
        paymentStatus: PaymentStatus.Unpaid,
        checkoutUrl: null,
      }),
    );
    const out2 = await attempt2;
    expect(out2.kind).toBe('cod');
    expect(cartStore.itemCount()).toBe(0);
  });

  it('recovers from 409 PRICE_CHANGED by presenting comparison and rotating Idempotency-Key on acceptance, then redirects to Paymob', async () => {
    await loadDefaultCheckout();
    const initialKey = store.getOrCreateIdempotencyKey();

    const updatedQuote: CheckoutQuoteDto = {
      ...quoteFixture,
      subtotal: 12500,
      total: 12650,
    };

    const firstPlace = store.placeOrder();
    const req1 = httpMock.expectOne('/api/v1/me/orders');
    expect(req1.request.headers.get('Idempotency-Key')).toBe(initialKey);
    req1.flush(
      {
        status: 409,
        code: 'PRICE_CHANGED',
        detail: 'Order total changed',
        expectedTotal: 12150,
        currentTotal: 12650,
        quote: updatedQuote,
      },
      { status: 409, statusText: 'Conflict' },
    );

    const out1 = await firstPlace;
    expect(out1.kind).toBe('conflict_handled');
    expect(store.priceChangedConflict()?.previousTotal).toBe(12150);
    expect(store.priceChangedConflict()?.currentTotal).toBe(12650);

    // Accepting updated price rotates key and succeeds with Paymob redirect
    const acceptPromise = store.acceptPriceChangeAndPlaceOrder();
    const req2 = httpMock.expectOne('/api/v1/me/orders');
    const newKey = req2.request.headers.get('Idempotency-Key');
    expect(newKey).toBeTruthy();
    expect(newKey).not.toBe(initialKey);
    expect(req2.request.body.expectedTotal).toBe(12650);

    const createdOrder = sampleOrder({ total: 12650, balanceDue: 12650 });
    req2.flush(createdOrder);

    const out2 = await acceptPromise;
    expect(out2.kind).toBe('online_redirect');
    expect(redirectSpy).toHaveBeenCalledWith(createdOrder.checkoutUrl);
    expect(sessionStorage.getItem(PENDING_PAYMENT_ORDER_STORAGE_KEY)).toBe(createdOrder.id);
    expect(cartStore.itemCount()).toBe(0);
  });

  it('handles 409 ARTWORK_UNAVAILABLE cleanly by showing conflict state and refreshing cart', async () => {
    await loadDefaultCheckout();

    const placePromise = store.placeOrder();
    const req = httpMock.expectOne('/api/v1/me/orders');
    req.flush(
      {
        status: 409,
        code: 'ARTWORK_UNAVAILABLE',
        detail: 'Original artwork is no longer available.',
      },
      { status: 409, statusText: 'Conflict' },
    );

    const outcome = await placePromise;
    expect(outcome.kind).toBe('conflict_handled');
    expect(store.availabilityConflict()?.code).toBe('ARTWORK_UNAVAILABLE');
    expect(store.canPlaceOrder()).toBe(false);

    // Background cart refresh triggered by availability conflict
    httpMock
      .expectOne('/api/v1/me/cart')
      .flush({ ...cartFixture, items: [], subtotal: 0, totalQuantity: 0 });
  });
});
