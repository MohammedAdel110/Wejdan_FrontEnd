import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideTransloco } from '@jsverse/transloco';
import { BehaviorSubject, Subject } from 'rxjs';
import { vi } from 'vitest';
import {
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentStatus,
  ReviewVisibility,
} from '../../../core/api';
import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES, TranslocoBundleLoader } from '../../../core/i18n';
import { errorInterceptor } from '../../../core/interceptors';
import {
  type OrderStatusChangedEvent,
  type PaymentConfirmedEvent,
  RealtimeService,
} from '../../../core/signalr';
import { ConfirmDialogService } from '../../../shared/ui';
import { BROWSER_REDIRECT_FN } from '../../checkout/data/checkout.store';
import { type OrderDetailDto, OrdersStore, PENDING_PAYMENT_ORDER_STORAGE_KEY } from './data';
import { OrderDetailPageComponent } from './pages/order-detail/order-detail.page';

describe('OrdersStore & OrderDetailPageComponent (FE-09: FR-ORD-01, FR-COM-08, FR-INV-01, FR-REV-01)', () => {
  const ORDER_ID = '44444444-4444-4444-8444-444444444444';

  let httpMock: HttpTestingController;
  let redirectSpy: ReturnType<typeof vi.fn<(url: string) => void>>;
  let confirmSpy: ReturnType<typeof vi.fn>;
  let orderStatusChanged$: Subject<OrderStatusChangedEvent>;
  let paymentConfirmed$: Subject<PaymentConfirmedEvent>;
  let reconnected$: Subject<string | undefined>;
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  const makeOrder = (overrides: Partial<OrderDetailDto> = {}): OrderDetailDto => ({
    id: ORDER_ID,
    orderNumber: 'WJ-2026-00105',
    customerId: 'cust-1',
    type: OrderType.Standard,
    status: OrderStatus.Pending,
    paymentStatus: PaymentStatus.Unpaid,
    paymentMethod: PaymentMethod.Cod,
    subtotal: 9500,
    discountAmount: 0,
    promoCodeText: null,
    shippingFee: 120,
    total: 9620,
    depositAmount: null,
    amountPaid: 0,
    balanceDue: 9620,
    customerName: 'Nadia Karim',
    phone: '01012345678',
    governorateId: 'gov-cairo',
    governorateNameEn: 'Cairo',
    governorateNameAr: 'القاهرة',
    addressText: 'Zamalek, Street 26',
    language: 'en',
    reservationExpiresAtUtc: null,
    cancelReasonCode: null,
    cancelledById: null,
    items: [
      {
        id: 'oi-1',
        artworkId: 'art-1',
        variantId: null,
        titleEn: 'Nile Dusk',
        titleAr: 'غسق النيل',
        widthCm: 50,
        heightCm: 70,
        mediumEn: 'Oil on Canvas',
        mediumAr: 'زيت على كانفس',
        isFramed: true,
        unitPrice: 9500,
        framingSurcharge: 500,
        quantity: 1,
        lineDiscount: 0,
        lineTotal: 9500,
        imageUrl: null,
      },
    ],
    statusHistory: [
      {
        id: 'h-1',
        fromStatus: null,
        toStatus: OrderStatus.Pending,
        actorId: 'cust-1',
        note: 'Order placed',
        createdAtUtc: '2026-12-10T08:00:00Z',
      },
    ],
    createdAtUtc: '2026-12-10T08:00:00Z',
    updatedAtUtc: '2026-12-10T08:00:00Z',
    checkoutUrl: null,
    paymentTransactionId: null,
    paymentExpiresAtUtc: null,
    payments: [],
    ...overrides,
  });

  const flushMicrotasks = async () => {
    for (let i = 0; i < 8; i++) {
      await Promise.resolve();
    }
  };

  beforeEach(() => {
    sessionStorage.removeItem(PENDING_PAYMENT_ORDER_STORAGE_KEY);
    redirectSpy = vi.fn<(url: string) => void>();
    confirmSpy = vi.fn().mockResolvedValue(true);
    orderStatusChanged$ = new Subject<OrderStatusChangedEvent>();
    paymentConfirmed$ = new Subject<PaymentConfirmedEvent>();
    reconnected$ = new Subject<string | undefined>();
    paramMap$ = new BehaviorSubject(convertToParamMap({ id: ORDER_ID }));

    TestBed.configureTestingModule({
      imports: [OrderDetailPageComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTransloco({
          config: {
            availableLangs: [...SUPPORTED_LANGUAGES],
            defaultLang: DEFAULT_LANGUAGE,
            reRenderOnLangChange: true,
            prodMode: true,
          },
          loader: TranslocoBundleLoader,
        }),
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$.asObservable() } },
        { provide: BROWSER_REDIRECT_FN, useValue: redirectSpy },
        { provide: ConfirmDialogService, useValue: { confirm: confirmSpy } },
        {
          provide: RealtimeService,
          useValue: {
            orderStatusChanged$: orderStatusChanged$.asObservable(),
            paymentConfirmed$: paymentConfirmed$.asObservable(),
            reconnected$: reconnected$.asObservable(),
          },
        },
      ],
    });

    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('renders timeline, allows cancel on Pending/Confirmed, hides cancel on InProgress/Shipped, and refreshes live on SignalR orderStatusChanged', async () => {
    const fixture = TestBed.createComponent(OrderDetailPageComponent);
    fixture.detectChanges();

    const loadReq = httpMock.expectOne(`/api/v1/me/orders/${ORDER_ID}`);
    loadReq.flush(makeOrder({ status: OrderStatus.Confirmed }));
    await flushMicrotasks();
    fixture.detectChanges();

    // Timeline rendered & Cancel button visible on Confirmed
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('app-order-timeline')).not.toBeNull();
    expect(el.querySelector('.od-card--danger')).not.toBeNull();

    // SignalR orderStatusChanged triggers live refetch to InProgress -> Cancel hides immediately
    orderStatusChanged$.next({
      orderId: ORDER_ID,
      status: 'InProgress',
      paymentStatus: 'Unpaid',
    });
    const refreshReq = httpMock.expectOne(`/api/v1/me/orders/${ORDER_ID}`);
    refreshReq.flush(
      makeOrder({
        status: OrderStatus.InProgress,
        statusHistory: [
          {
            id: 'h-1',
            fromStatus: null,
            toStatus: OrderStatus.Pending,
            actorId: 'cust-1',
            note: 'Order placed',
            createdAtUtc: '2026-12-10T08:00:00Z',
          },
          {
            id: 'h-2',
            fromStatus: OrderStatus.Confirmed,
            toStatus: OrderStatus.InProgress,
            actorId: 'admin-1',
            note: 'Framing in progress',
            createdAtUtc: '2026-12-10T09:00:00Z',
          },
        ],
      }),
    );
    await flushMicrotasks();
    fixture.detectChanges();

    expect(el.querySelector('.od-card--danger')).toBeNull();
    expect(el.textContent).toContain('Framing in progress');

    fixture.destroy();
  });

  it('supports Pay Commission Balance when Ready with balanceDue > 0 and triggers invoice PDF download', async () => {
    const fixture = TestBed.createComponent(OrderDetailPageComponent);
    const store = TestBed.inject(OrdersStore);
    fixture.detectChanges();

    const loadReq = httpMock.expectOne(`/api/v1/me/orders/${ORDER_ID}`);
    loadReq.flush(
      makeOrder({
        type: OrderType.Commission,
        paymentMethod: PaymentMethod.Online,
        status: OrderStatus.Ready,
        paymentStatus: PaymentStatus.PartiallyPaid,
        total: 15150,
        depositAmount: 5000,
        amountPaid: 5000,
        balanceDue: 10150,
      }),
    );
    await flushMicrotasks();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.od-callout--accent')).not.toBeNull();

    // Pay balance online
    const payPromise = store.initiateOnlinePayment(ORDER_ID);
    const payReq = httpMock.expectOne(`/api/v1/me/orders/${ORDER_ID}/payments`);
    expect(payReq.request.method).toBe('POST');
    payReq.flush({
      paymentTransactionId: 'tx-1',
      orderId: ORDER_ID,
      merchantReference: 'WJ-2026-00105-P2',
      amount: 10150,
      currency: 'EGP',
      checkoutUrl: 'https://accept.paymob.com/unifiedcheckout/?clientSecret=balance',
      expiresAtUtc: new Date(Date.now() + 900_000).toISOString(),
    });
    const ok = await payPromise;
    expect(ok).toBe(true);
    expect(sessionStorage.getItem(PENDING_PAYMENT_ORDER_STORAGE_KEY)).toBe(ORDER_ID);
    expect(redirectSpy).toHaveBeenCalledWith(
      'https://accept.paymob.com/unifiedcheckout/?clientSecret=balance',
    );

    // Download invoice PDF
    const dlPromise = store.downloadInvoice(ORDER_ID, 'WJ-2026-00105', 'ar');
    const dlReq = httpMock.expectOne(`/api/v1/me/orders/${ORDER_ID}/invoice?lang=ar`);
    expect(dlReq.request.responseType).toBe('blob');
    dlReq.flush(new Blob(['%PDF-1.4'], { type: 'application/pdf' }));
    const dlOk = await dlPromise;
    expect(dlOk).toBe(true);

    fixture.destroy();
  });

  it('shows Verified Review actions ONLY on Delivered Standard orders and submits POST then PUT reviews', async () => {
    const fixture = TestBed.createComponent(OrderDetailPageComponent);
    const store = TestBed.inject(OrdersStore);
    fixture.detectChanges();

    const loadReq = httpMock.expectOne(`/api/v1/me/orders/${ORDER_ID}`);
    loadReq.flush(
      makeOrder({
        type: OrderType.Standard,
        status: OrderStatus.Delivered,
        paymentStatus: PaymentStatus.Paid,
        amountPaid: 9620,
        balanceDue: 0,
      }),
    );
    await flushMicrotasks();

    // Auto-fetches customer's existing reviews
    const reviewsReq = httpMock.expectOne('/api/v1/me/reviews?page=1&pageSize=100');
    reviewsReq.flush({ items: [], totalCount: 0, page: 1, pageSize: 100 });
    await flushMicrotasks();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.od-item__review-row')).not.toBeNull();

    // Submit new verified review (POST /api/v1/me/reviews)
    const submitPromise = store.submitVerifiedReview({
      artworkId: 'art-1',
      orderId: ORDER_ID,
      titleEn: 'Nile Dusk',
      titleAr: 'غسق النيل',
      rating: 5,
      text: 'Stunning impasto texture and archival framing.',
    });
    const postReq = httpMock.expectOne('/api/v1/me/reviews');
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body).toEqual({
      artworkId: 'art-1',
      orderId: ORDER_ID,
      rating: 5,
      text: 'Stunning impasto texture and archival framing.',
    });
    postReq.flush({
      id: 'rev-1',
      artworkId: 'art-1',
      orderItemId: 'oi-1',
      rating: 5,
      text: 'Stunning impasto texture and archival framing.',
      visibility: ReviewVisibility.Visible,
      artworkRatingAverage: 5,
      artworkRatingCount: 1,
      createdAtUtc: '2026-12-10T10:00:00Z',
      updatedAtUtc: '2026-12-10T10:00:00Z',
    });
    const created = await submitPromise;
    expect(created.ok).toBe(true);
    expect(store.reviewForArtwork('art-1')?.id).toBe('rev-1');

    // Edit existing review (PUT /api/v1/me/reviews/rev-1)
    const editPromise = store.editVerifiedReview({
      reviewId: 'rev-1',
      rating: 4,
      text: 'Updated thoughts after hanging in natural light.',
    });
    const putReq = httpMock.expectOne('/api/v1/me/reviews/rev-1');
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body).toEqual({
      rating: 4,
      text: 'Updated thoughts after hanging in natural light.',
    });
    putReq.flush({
      id: 'rev-1',
      artworkId: 'art-1',
      orderItemId: 'oi-1',
      rating: 4,
      text: 'Updated thoughts after hanging in natural light.',
      visibility: ReviewVisibility.Visible,
      artworkRatingAverage: 4,
      artworkRatingCount: 1,
      createdAtUtc: '2026-12-10T10:00:00Z',
      updatedAtUtc: '2026-12-10T10:05:00Z',
    });
    const updated = await editPromise;
    expect(updated.ok).toBe(true);
    expect(store.reviewForArtwork('art-1')?.rating).toBe(4);

    fixture.destroy();
  });
});
