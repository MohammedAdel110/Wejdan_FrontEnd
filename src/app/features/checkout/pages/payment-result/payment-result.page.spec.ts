import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom, Subject } from 'rxjs';
import { vi } from 'vitest';
import { OrderStatus, OrderType, PaymentMethod, PaymentStatus } from '../../../../core/api';
import {
  DEFAULT_LANGUAGE,
  LanguageService,
  SUPPORTED_LANGUAGES,
  TranslocoBundleLoader,
} from '../../../../core/i18n';
import { errorInterceptor } from '../../../../core/interceptors';
import {
  OrderStatusChangedEvent,
  PaymentAnomalyEvent,
  PaymentConfirmedEvent,
  RealtimeService,
} from '../../../../core/signalr';
import { BROWSER_REDIRECT_FN, OrderDetailDto, PENDING_PAYMENT_ORDER_STORAGE_KEY } from '../../data';
import { PAYMENT_RESULT_POLL_CONFIG, PaymentResultPageComponent } from './payment-result.page';

describe('PaymentResultPageComponent (FE-08: FR-CHK-04 Anti-Spoofing, SignalR & FR-CHK-05 Retry)', () => {
  const ORDER_ID = '22222222-2222-4222-8222-222222222222';

  let httpMock: HttpTestingController;
  let redirectSpy: ReturnType<typeof vi.fn<(url: string) => void>>;
  let paymentConfirmed$: Subject<PaymentConfirmedEvent>;
  let orderStatusChanged$: Subject<OrderStatusChangedEvent>;
  let paymentAnomaly$: Subject<PaymentAnomalyEvent>;
  let reconnected$: Subject<string | undefined>;

  const makeOrder = (overrides: Partial<OrderDetailDto> = {}): OrderDetailDto => ({
    id: ORDER_ID,
    orderNumber: 'WJ-2026-00077',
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
    customerName: 'Nadia Karim',
    phone: '01012345678',
    governorateId: 'gov-cairo',
    governorateNameEn: 'Cairo',
    governorateNameAr: 'القاهرة',
    addressText: 'Maadi, Road 9, Bldg 7',
    language: 'en',
    reservationExpiresAtUtc: new Date(Date.now() + 25 * 60_000).toISOString(),
    cancelReasonCode: null,
    cancelledById: null,
    items: [
      {
        id: 'oi-1',
        artworkId: 'art-1',
        variantId: null,
        titleEn: 'Cairo Twilight',
        titleAr: 'شفق القاهرة',
        widthCm: 60,
        heightCm: 80,
        mediumEn: 'Oil on Canvas',
        mediumAr: 'زيت على كانفس',
        isFramed: true,
        unitPrice: 12000,
        framingSurcharge: 800,
        quantity: 1,
        lineDiscount: 0,
        lineTotal: 12000,
        imageUrl: null,
      },
    ],
    statusHistory: [],
    createdAtUtc: new Date().toISOString(),
    updatedAtUtc: new Date().toISOString(),
    checkoutUrl: null,
    paymentTransactionId: null,
    paymentExpiresAtUtc: null,
    payments: [],
    ...overrides,
  });

  const flushMicrotasks = async () => {
    for (let i = 0; i < 6; i++) {
      await Promise.resolve();
    }
  };

  async function setup(queryParams: Record<string, string>) {
    sessionStorage.removeItem(PENDING_PAYMENT_ORDER_STORAGE_KEY);
    redirectSpy = vi.fn<(url: string) => void>();
    paymentConfirmed$ = new Subject<PaymentConfirmedEvent>();
    orderStatusChanged$ = new Subject<OrderStatusChangedEvent>();
    paymentAnomaly$ = new Subject<PaymentAnomalyEvent>();
    reconnected$ = new Subject<string | undefined>();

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
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap(queryParams),
            },
          },
        },
        {
          provide: RealtimeService,
          useValue: {
            paymentConfirmed$: paymentConfirmed$.asObservable(),
            orderStatusChanged$: orderStatusChanged$.asObservable(),
            paymentAnomaly$: paymentAnomaly$.asObservable(),
            reconnected$: reconnected$.asObservable(),
          },
        },
        { provide: BROWSER_REDIRECT_FN, useValue: redirectSpy },
        {
          provide: PAYMENT_RESULT_POLL_CONFIG,
          useValue: {
            fastIntervalMs: 60_000,
            slowIntervalMs: 60_000,
            fastTickCount: 1,
            maxElapsedMs: 120_000,
            countdownTickMs: 60_000,
          },
        },
      ],
    });

    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load('en'));
    const language = TestBed.inject(LanguageService);
    language.applyLanguage('en', false);

    httpMock = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(PaymentResultPageComponent);
    fixture.detectChanges();
    return fixture;
  }

  afterEach(() => {
    sessionStorage.removeItem(PENDING_PAYMENT_ORDER_STORAGE_KEY);
    httpMock.verify();
  });

  it('NEVER trusts forged ?success=true query params while backend returns AwaitingPayment, and transitions to Paid on SignalR paymentConfirmed refetch', async () => {
    const fixture = await setup({
      orderId: ORDER_ID,
      success: 'true',
      pending: 'false',
      txn_response_code: 'APPROVED',
    });

    // Authoritative GET /api/v1/me/orders/{id} still returns AwaitingPayment
    const initReq = httpMock.expectOne(`/api/v1/me/orders/${ORDER_ID}`);
    initReq.flush(makeOrder({ paymentStatus: PaymentStatus.AwaitingPayment }));
    await flushMicrotasks();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Verifying Your Payment');
    expect(el.textContent).not.toContain('Thank You for Your Acquisition');
    expect(el.textContent).not.toContain('Download Invoice');

    // Now webhook commits and SignalR emits paymentConfirmed -> triggers authoritative refetch
    paymentConfirmed$.next({ orderId: ORDER_ID });
    await flushMicrotasks();

    const refetchReq = httpMock.expectOne(`/api/v1/me/orders/${ORDER_ID}`);
    refetchReq.flush(
      makeOrder({
        status: OrderStatus.Confirmed,
        paymentStatus: PaymentStatus.Paid,
        amountPaid: 12150,
        balanceDue: 0,
      }),
    );
    await flushMicrotasks();
    fixture.detectChanges();

    expect(el.textContent).toContain('Thank You for Your Acquisition');
    expect(el.textContent).toContain('WJ-2026-00077');
    expect(el.textContent).toContain('Download Invoice (PDF)');
    fixture.destroy();
  });

  it('supports FR-CHK-05 Retry Online Payment by calling POST /api/v1/me/orders/{id}/payments and redirecting to Paymob', async () => {
    const fixture = await setup({
      orderId: ORDER_ID,
      initFailed: '1',
    });

    httpMock
      .expectOne(`/api/v1/me/orders/${ORDER_ID}`)
      .flush(makeOrder({ paymentStatus: PaymentStatus.AwaitingPayment }));
    await flushMicrotasks();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Payment Has Not Completed Yet');

    const retryBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Retry Online Payment'),
    );
    expect(retryBtn).toBeTruthy();
    retryBtn!.click();

    const retryReq = httpMock.expectOne(`/api/v1/me/orders/${ORDER_ID}/payments`);
    expect(retryReq.request.method).toBe('POST');
    retryReq.flush({
      paymentTransactionId: 'tx-2',
      orderId: ORDER_ID,
      merchantReference: 'WJ-2026-00077-P2-ABCDEF',
      amount: 12150,
      currency: 'EGP',
      checkoutUrl: 'https://accept.paymob.com/unifiedcheckout/?publicKey=pk&clientSecret=cs2',
      expiresAtUtc: new Date(Date.now() + 20 * 60_000).toISOString(),
    });
    await flushMicrotasks();

    expect(redirectSpy).toHaveBeenCalledWith(
      'https://accept.paymob.com/unifiedcheckout/?publicKey=pk&clientSecret=cs2',
    );
    fixture.destroy();
  });

  it('renders Expired state cleanly when reservation expired', async () => {
    const fixture = await setup({ orderId: ORDER_ID });

    httpMock.expectOne(`/api/v1/me/orders/${ORDER_ID}`).flush(
      makeOrder({
        status: OrderStatus.Cancelled,
        paymentStatus: PaymentStatus.Expired,
      }),
    );
    await flushMicrotasks();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('30-Minute Reservation Elapsed');
    expect(el.textContent).toContain('WJ-2026-00077');
    fixture.destroy();
  });

  it('renders Payment Anomaly / RefundPending state cleanly', async () => {
    const fixture = await setup({ orderId: ORDER_ID });

    httpMock.expectOne(`/api/v1/me/orders/${ORDER_ID}`).flush(
      makeOrder({
        status: OrderStatus.Cancelled,
        paymentStatus: PaymentStatus.RefundPending,
      }),
    );
    await flushMicrotasks();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Transaction Under Gallery Review');
    expect(el.textContent).toContain('WJ-2026-00077');
    expect(el.textContent).toContain('Refund Pending');
    fixture.destroy();
  });
});
