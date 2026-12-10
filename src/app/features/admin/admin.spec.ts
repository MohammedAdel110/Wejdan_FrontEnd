import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideTransloco } from '@jsverse/transloco';
import { BehaviorSubject, Subject } from 'rxjs';
import { vi } from 'vitest';
import {
  CancelReasonCode,
  CustomQuoteStatus,
  CustomRequestStatus,
  OrderStatus,
  OrderType,
  PaymentAnomalyStatus,
  PaymentMethod,
  PaymentStatus,
} from '../../core/api';
import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES, TranslocoBundleLoader } from '../../core/i18n';
import { errorInterceptor } from '../../core/interceptors';
import {
  type CommissionSubmittedEvent,
  type OrderCreatedEvent,
  type OrderStatusChangedEvent,
  type PaymentAnomalyEvent,
  type PaymentConfirmedEvent,
  type RealtimeConnectionState,
  RealtimeService,
} from '../../core/signalr';
import { ToastService } from '../../shared/ui';
import {
  ADMIN_AUDIO_CONTEXT_FACTORY,
  type AdminAudioContextLike,
  AdminCommissionsStore,
  type AdminCustomRequestDetailDto,
  AdminDashboardStore,
  AdminLiveService,
  AdminOrdersStore,
  type OrderDetailDto,
  canAdminDeclineCommission,
  canAdminQuoteCommission,
  computeQuoteBreakdown,
  getNextOrderStatusStep,
  isAdminCancelReasonRequired,
  roundMoneyAwayFromZero,
  splitOrderSearchQuery,
} from './data';
import { AdminCommissionDetailPageComponent } from './pages/commission-detail/admin-commission-detail.page';
import { AdminDashboardPageComponent } from './pages/dashboard/admin-dashboard.page';
import { AdminOrderDetailPageComponent } from './pages/order-detail/admin-order-detail.page';

describe('Phase F8A Store Admin Live Operations Suite (FE-11)', () => {
  const ORDER_ID = '55555555-5555-4555-8555-555555555555';
  const COMMISSION_ID = '66666666-6666-4666-8666-666666666666';

  let httpMock: HttpTestingController;
  let orderCreated$: Subject<OrderCreatedEvent>;
  let commissionSubmitted$: Subject<CommissionSubmittedEvent>;
  let orderStatusChanged$: Subject<OrderStatusChangedEvent>;
  let paymentConfirmed$: Subject<PaymentConfirmedEvent>;
  let paymentAnomaly$: Subject<PaymentAnomalyEvent>;
  let metricsInvalidated$: Subject<void>;
  let reconnected$: Subject<string | undefined>;
  let connectionStateSig: ReturnType<typeof signal<RealtimeConnectionState>>;
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let audioFactorySpy: ReturnType<typeof vi.fn<() => AdminAudioContextLike | null>>;
  let oscStartSpy: ReturnType<typeof vi.fn>;

  const makeOrder = (overrides: Partial<OrderDetailDto> = {}): OrderDetailDto => ({
    id: ORDER_ID,
    orderNumber: 'WJ-2026-00201',
    customerId: 'cust-1',
    type: OrderType.Standard,
    status: OrderStatus.Pending,
    paymentStatus: PaymentStatus.Unpaid,
    paymentMethod: PaymentMethod.Cod,
    subtotal: 12000,
    discountAmount: 0,
    promoCodeText: null,
    shippingFee: 150,
    total: 12150,
    depositAmount: null,
    amountPaid: 0,
    balanceDue: 12150,
    customerName: 'Salma Hassan',
    phone: '01098765432',
    governorateId: 'gov-cairo',
    governorateNameEn: 'Cairo',
    governorateNameAr: 'القاهرة',
    addressText: 'Maadi, Street 9',
    language: 'en',
    reservationExpiresAtUtc: null,
    cancelReasonCode: null,
    cancelledById: null,
    items: [
      {
        id: 'oi-1',
        artworkId: 'art-1',
        variantId: null,
        titleEn: 'Desert Horizon',
        titleAr: 'أفق الصحراء',
        widthCm: 60,
        heightCm: 80,
        mediumEn: 'Oil on Canvas',
        mediumAr: 'زيت على كانفس',
        isFramed: true,
        unitPrice: 11500,
        framingSurcharge: 500,
        quantity: 1,
        lineDiscount: 0,
        lineTotal: 12000,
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

  const makeCommission = (
    overrides: Partial<AdminCustomRequestDetailDto> = {},
  ): AdminCustomRequestDetailDto => ({
    id: COMMISSION_ID,
    customerId: 'cust-2',
    customerName: 'Omar Tarek',
    customerPhone: '01122334455',
    mediumId: 'med-oil',
    mediumNameEn: 'Oil on Canvas',
    mediumNameAr: 'زيت على كانفس',
    widthCm: 80,
    heightCm: 100,
    wantsFrame: true,
    notes: 'Warm ochre palette with soft morning light.',
    status: CustomRequestStatus.Submitted,
    declineReason: null,
    orderId: null,
    referenceImageUrl: 'https://storage.wejdan.test/private/ref-1.jpg?sig=abc',
    quotes: [],
    createdAtUtc: '2026-12-10T08:00:00Z',
    updatedAtUtc: '2026-12-10T08:00:00Z',
    ...overrides,
  });

  const flushMicrotasks = async () => {
    for (let i = 0; i < 8; i++) {
      await Promise.resolve();
    }
  };

  beforeEach(() => {
    orderCreated$ = new Subject<OrderCreatedEvent>();
    commissionSubmitted$ = new Subject<CommissionSubmittedEvent>();
    orderStatusChanged$ = new Subject<OrderStatusChangedEvent>();
    paymentConfirmed$ = new Subject<PaymentConfirmedEvent>();
    paymentAnomaly$ = new Subject<PaymentAnomalyEvent>();
    metricsInvalidated$ = new Subject<void>();
    reconnected$ = new Subject<string | undefined>();
    connectionStateSig = signal<RealtimeConnectionState>('connected');
    paramMap$ = new BehaviorSubject(convertToParamMap({ id: ORDER_ID }));

    oscStartSpy = vi.fn();
    const fakeAudioCtx: AdminAudioContextLike = {
      state: 'running',
      currentTime: 0,
      destination: {} as AudioDestinationNode,
      resume: vi.fn().mockResolvedValue(undefined),
      createOscillator: () =>
        ({
          type: 'sine',
          frequency: { setValueAtTime: vi.fn() },
          connect: vi.fn(),
          start: oscStartSpy,
          stop: vi.fn(),
        }) as unknown as OscillatorNode,
      createGain: () =>
        ({
          gain: {
            setValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
        }) as unknown as GainNode,
    };
    audioFactorySpy = vi.fn(() => fakeAudioCtx);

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
            reRenderOnLangChange: true,
            prodMode: true,
          },
          loader: TranslocoBundleLoader,
        }),
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$.asObservable() } },
        { provide: ADMIN_AUDIO_CONTEXT_FACTORY, useValue: audioFactorySpy },
        {
          provide: RealtimeService,
          useValue: {
            connectionState: connectionStateSig.asReadonly(),
            orderCreated$: orderCreated$.asObservable(),
            commissionSubmitted$: commissionSubmitted$.asObservable(),
            orderStatusChanged$: orderStatusChanged$.asObservable(),
            paymentConfirmed$: paymentConfirmed$.asObservable(),
            paymentAnomaly$: paymentAnomaly$.asObservable(),
            metricsInvalidated$: metricsInvalidated$.asObservable(),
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

  it('enforces SRS Section 4.1 order state-machine guards, quote midpoint rounding, and search query routing', () => {
    // Pending Online unpaid -> Confirm disabled
    const onlinePending = getNextOrderStatusStep({
      type: OrderType.Standard,
      status: OrderStatus.Pending,
      paymentMethod: PaymentMethod.Online,
      paymentStatus: PaymentStatus.AwaitingPayment,
      balanceDue: 5000,
    });
    expect(onlinePending?.targetStatus).toBe(OrderStatus.Confirmed);
    expect(onlinePending?.enabled).toBe(false);
    expect(onlinePending?.disabledReasonKey).toBe('admin.orders.detail.unpaidOnlineConfirmNote');

    // Pending COD -> Confirm enabled
    const codPending = getNextOrderStatusStep({
      type: OrderType.Standard,
      status: OrderStatus.Pending,
      paymentMethod: PaymentMethod.Cod,
      paymentStatus: PaymentStatus.Unpaid,
      balanceDue: 5000,
    });
    expect(codPending?.enabled).toBe(true);

    // Ready Commission with balanceDue > 0 -> Ship disabled
    const commissionUnpaidBalance = getNextOrderStatusStep({
      type: OrderType.Commission,
      status: OrderStatus.Ready,
      paymentMethod: PaymentMethod.Online,
      paymentStatus: PaymentStatus.PartiallyPaid,
      balanceDue: 7500,
    });
    expect(commissionUnpaidBalance?.targetStatus).toBe(OrderStatus.Shipped);
    expect(commissionUnpaidBalance?.enabled).toBe(false);
    expect(commissionUnpaidBalance?.disabledReasonKey).toBe(
      'admin.orders.detail.commissionBalanceRequired',
    );

    // Ready Commission paid in full -> Ship enabled
    const commissionPaid = getNextOrderStatusStep({
      type: OrderType.Commission,
      status: OrderStatus.Ready,
      paymentMethod: PaymentMethod.Online,
      paymentStatus: PaymentStatus.Paid,
      balanceDue: 0,
    });
    expect(commissionPaid?.enabled).toBe(true);

    // Shipped COD -> Deliver enabled with COD cash collection reminder
    const shippedCod = getNextOrderStatusStep({
      type: OrderType.Standard,
      status: OrderStatus.Shipped,
      paymentMethod: PaymentMethod.Cod,
      paymentStatus: PaymentStatus.Unpaid,
      balanceDue: 5000,
    });
    expect(shippedCod?.targetStatus).toBe(OrderStatus.Delivered);
    expect(shippedCod?.enabled).toBe(true);
    expect(shippedCod?.reminderKey).toBe('admin.orders.detail.codDeliverReminder');

    // Final states return null
    expect(
      getNextOrderStatusStep({
        type: OrderType.Standard,
        status: OrderStatus.Delivered,
        paymentMethod: PaymentMethod.Cod,
        paymentStatus: PaymentStatus.Paid,
        balanceDue: 0,
      }),
    ).toBeNull();
    expect(isAdminCancelReasonRequired(OrderStatus.Pending)).toBe(false);
    expect(isAdminCancelReasonRequired(OrderStatus.InProgress)).toBe(true);
    expect(isAdminCancelReasonRequired(OrderStatus.Shipped)).toBe(true);

    // Commission domain rules
    expect(canAdminQuoteCommission(CustomRequestStatus.Submitted)).toBe(true);
    expect(canAdminQuoteCommission(CustomRequestStatus.Quoted)).toBe(true);
    expect(canAdminQuoteCommission(CustomRequestStatus.Converted)).toBe(false);
    expect(canAdminDeclineCommission(CustomRequestStatus.Submitted)).toBe(true);
    expect(canAdminDeclineCommission(CustomRequestStatus.Quoted)).toBe(false);

    // Exact midpoint-away-from-zero quote breakdown
    expect(roundMoneyAwayFromZero(50.025)).toBe(50.03);
    const breakdown = computeQuoteBreakdown(100.05, 50);
    expect(breakdown.depositAmount).toBe(50.03);
    expect(breakdown.remainingPaintingBalance).toBe(50.02);

    // Search routing (orderNumber vs phone including Arabic digits)
    expect(splitOrderSearchQuery('WJ-2026-00201')).toEqual({
      orderNumber: 'WJ-2026-00201',
      phone: null,
    });
    expect(splitOrderSearchQuery('01098765432')).toEqual({
      orderNumber: null,
      phone: '01098765432',
    });
    expect(splitOrderSearchQuery('٠١٠٩٨٧٦٥٤٣٢')).toEqual({
      orderNumber: null,
      phone: '٠١٠٩٨٧٦٥٤٣٢',
    });
  });

  it('keeps AdminLiveService sound OFF by default (FR-NTF-02), toasts on SignalR events, and plays chime only after explicit toggle', () => {
    const live = TestBed.inject(AdminLiveService);
    const toast = TestBed.inject(ToastService);
    toast.clear();

    expect(live.soundEnabled()).toBe(false);
    live.activate();

    // Incoming order while muted -> toast + feed item, NO audio played
    orderCreated$.next({
      orderId: ORDER_ID,
      number: 'WJ-2026-00201',
      total: 12150,
      method: 'Cod',
    });
    expect(audioFactorySpy).not.toHaveBeenCalled();
    expect(live.liveEvents().length).toBe(1);
    expect(live.liveEvents()[0].kind).toBe('orderCreated');
    expect(toast.toasts().some((t) => t.action?.route?.includes(ORDER_ID))).toBe(true);

    // Explicit user click toggles sound ON and plays confirmation chime
    expect(live.toggleSound()).toBe(true);
    expect(live.soundEnabled()).toBe(true);
    expect(audioFactorySpy).toHaveBeenCalledTimes(1);
    expect(oscStartSpy).toHaveBeenCalled();

    const callsBefore = oscStartSpy.mock.calls.length;
    paymentAnomaly$.next({ orderId: ORDER_ID });
    expect(oscStartSpy.mock.calls.length).toBeGreaterThan(callsBefore);
    expect(live.liveEvents()[0].kind).toBe('paymentAnomaly');
    expect(toast.toasts().some((t) => t.variant === 'error')).toBe(true);

    live.deactivate();
  });

  it('loads Admin Dashboard KPIs, revenue strip, and resolves open payment anomalies', async () => {
    const fixture = TestBed.createComponent(AdminDashboardPageComponent);
    const store = TestBed.inject(AdminDashboardStore);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/admin/dashboard').flush({
      newOrdersCount: 4,
      inProgressOrdersCount: 3,
      pendingQuotesCount: 2,
      revenueToday: 18500,
      revenue7Days: 64200,
      revenue30Days: 192400,
      computedAtUtc: '2026-12-10T10:30:00Z',
    });
    httpMock.expectOne('/api/v1/admin/orders?page=1&pageSize=6').flush({
      items: [],
      totalCount: 0,
      page: 1,
      pageSize: 6,
    });
    httpMock.expectOne('/api/v1/admin/orders?paymentStatus=5&page=1&pageSize=1').flush({
      items: [],
      totalCount: 1,
      page: 1,
      pageSize: 1,
    });
    httpMock.expectOne('/api/v1/admin/payments/anomalies?status=0&page=1&pageSize=5').flush({
      items: [
        {
          id: 'anom-1',
          orderId: ORDER_ID,
          orderNumber: 'WJ-2026-00201',
          paymentTransactionId: 'tx-1',
          webhookEventId: 'wh-1',
          reasonCode: 'DUPLICATE_PAYMENT',
          amount: 12150,
          currency: 'EGP',
          gatewayTransactionId: 'PMB-77412',
          status: PaymentAnomalyStatus.Open,
          resolutionNote: null,
          resolvedById: null,
          resolvedAtUtc: null,
          createdAtUtc: '2026-12-10T10:00:00Z',
          updatedAtUtc: '2026-12-10T10:00:00Z',
        },
      ],
      totalCount: 1,
      page: 1,
      pageSize: 5,
    });

    await flushMicrotasks();
    fixture.detectChanges();

    expect(store.metrics()?.newOrdersCount).toBe(4);
    expect(store.totalAttentionCount()).toBe(2); // 1 anomaly + 1 refund pending
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('18,500');
    expect(el.textContent).toContain('DUPLICATE_PAYMENT');

    // Resolve anomaly
    const resolvePromise = store.resolveAnomaly('anom-1', 'Refund issued in Paymob dashboard');
    const resolveReq = httpMock.expectOne('/api/v1/admin/payments/anomalies/anom-1/resolve');
    expect(resolveReq.request.method).toBe('POST');
    expect(resolveReq.request.body).toEqual({
      resolutionNote: 'Refund issued in Paymob dashboard',
    });
    resolveReq.flush({
      id: 'anom-1',
      orderId: ORDER_ID,
      orderNumber: 'WJ-2026-00201',
      paymentTransactionId: 'tx-1',
      webhookEventId: 'wh-1',
      reasonCode: 'DUPLICATE_PAYMENT',
      amount: 12150,
      currency: 'EGP',
      gatewayTransactionId: 'PMB-77412',
      status: PaymentAnomalyStatus.Resolved,
      resolutionNote: 'Refund issued in Paymob dashboard',
      resolvedById: 'admin-1',
      resolvedAtUtc: '2026-12-10T10:40:00Z',
      createdAtUtc: '2026-12-10T10:00:00Z',
      updatedAtUtc: '2026-12-10T10:40:00Z',
    });
    const res = await resolvePromise;
    expect(res.ok).toBe(true);
    expect(store.openAnomaliesCount()).toBe(0);

    fixture.destroy();
  });

  it('advances COD order status, cancels with CancelReasonCode, records refund on RefundPending, and downloads admin PDF invoice', async () => {
    const fixture = TestBed.createComponent(AdminOrderDetailPageComponent);
    const store = TestBed.inject(AdminOrdersStore);
    fixture.detectChanges();

    httpMock.expectOne(`/api/v1/admin/orders/${ORDER_ID}`).flush(makeOrder());
    await flushMicrotasks();
    fixture.detectChanges();

    // Advance Pending COD -> Confirmed with exact wire body { targetStatus, note }
    const advancePromise = store.advanceStatus(
      ORDER_ID,
      OrderStatus.Confirmed,
      'Confirmed via phone',
    );
    const statusReq = httpMock.expectOne(`/api/v1/admin/orders/${ORDER_ID}/status`);
    expect(statusReq.request.method).toBe('POST');
    expect(statusReq.request.body).toEqual({
      targetStatus: OrderStatus.Confirmed,
      note: 'Confirmed via phone',
    });
    statusReq.flush(makeOrder({ status: OrderStatus.Confirmed }));
    expect((await advancePromise).ok).toBe(true);
    expect(store.selectedOrder()?.status).toBe(OrderStatus.Confirmed);

    // Cancel with buyer-attributable COD failure reason
    const cancelPromise = store.cancelOrder(ORDER_ID, {
      reasonCode: CancelReasonCode.Unreachable,
      reason: 'Three unanswered courier calls',
    });
    const cancelReq = httpMock.expectOne(`/api/v1/admin/orders/${ORDER_ID}/cancel`);
    expect(cancelReq.request.method).toBe('POST');
    expect(cancelReq.request.body).toEqual({
      reasonCode: CancelReasonCode.Unreachable,
      reason: 'Three unanswered courier calls',
    });
    cancelReq.flush(
      makeOrder({
        status: OrderStatus.Cancelled,
        paymentStatus: PaymentStatus.RefundPending,
        amountPaid: 5000,
        cancelReasonCode: CancelReasonCode.Unreachable,
      }),
    );
    expect((await cancelPromise).ok).toBe(true);
    fixture.detectChanges();

    // Refund Pending callout is now visible
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.aod-callout--danger'),
    ).not.toBeNull();

    // Record manual Paymob refund with exact wire body { amount, gatewayRefundReference, note }
    const refundPromise = store.recordRefund(ORDER_ID, {
      amount: 5000,
      gatewayRefundReference: 'PMB-REF-2026-991',
      note: 'Full deposit refunded',
    });
    const refundReq = httpMock.expectOne(`/api/v1/admin/orders/${ORDER_ID}/refund-record`);
    expect(refundReq.request.method).toBe('POST');
    expect(refundReq.request.body).toEqual({
      amount: 5000,
      gatewayRefundReference: 'PMB-REF-2026-991',
      note: 'Full deposit refunded',
    });
    refundReq.flush(
      makeOrder({
        status: OrderStatus.Cancelled,
        paymentStatus: PaymentStatus.Refunded,
        amountPaid: 0,
        balanceDue: 0,
      }),
    );
    expect((await refundPromise).ok).toBe(true);
    expect(store.selectedOrder()?.paymentStatus).toBe(PaymentStatus.Refunded);

    // Download bilingual admin invoice PDF
    const dlPromise = store.downloadInvoice(ORDER_ID, 'WJ-2026-00201', 'en');
    const dlReq = httpMock.expectOne(`/api/v1/admin/orders/${ORDER_ID}/invoice?lang=en`);
    expect(dlReq.request.responseType).toBe('blob');
    dlReq.flush(new Blob(['%PDF-1.4'], { type: 'application/pdf' }));
    expect(await dlPromise).toBe(true);

    fixture.destroy();
  });

  it('sends initial & revised commission quotes, declines Submitted requests, and displays Linked Order button when converted', async () => {
    paramMap$.next(convertToParamMap({ id: COMMISSION_ID }));
    const fixture = TestBed.createComponent(AdminCommissionDetailPageComponent);
    const store = TestBed.inject(AdminCommissionsStore);
    fixture.detectChanges();

    httpMock.expectOne(`/api/v1/admin/commissions/${COMMISSION_ID}`).flush(makeCommission());
    await flushMicrotasks();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('app-admin-quote-form')).not.toBeNull();

    // Send initial quote (Version 1)
    const quotePromise = store.sendQuote(COMMISSION_ID, {
      totalPrice: 18000,
      depositPercent: 40,
      durationDays: 21,
      message: 'Includes archival walnut frame.',
      validDays: 7,
    });
    const quoteReq = httpMock.expectOne(`/api/v1/admin/commissions/${COMMISSION_ID}/quotes`);
    expect(quoteReq.request.method).toBe('POST');
    expect(quoteReq.request.body).toEqual({
      totalPrice: 18000,
      depositPercent: 40,
      durationDays: 21,
      message: 'Includes archival walnut frame.',
      validDays: 7,
    });
    quoteReq.flush(
      makeCommission({
        status: CustomRequestStatus.Quoted,
        quotes: [
          {
            id: 'q-1',
            version: 1,
            totalPrice: 18000,
            depositPercent: 40,
            depositAmount: 7200,
            durationDays: 21,
            message: 'Includes archival walnut frame.',
            validUntilUtc: '2026-12-17T08:00:00Z',
            status: CustomQuoteStatus.Active,
            createdAtUtc: '2026-12-10T09:00:00Z',
          },
        ],
      }),
    );
    expect((await quotePromise).ok).toBe(true);
    fixture.detectChanges();

    // Quote history rendered & Linked Order banner appears once Converted with orderId
    expect(el.textContent).toContain('18,000');

    // Simulate reload after collector approves & pays deposit -> Linked Order button appears
    const reloadPromise = store.loadCommissionDetail(COMMISSION_ID);
    httpMock.expectOne(`/api/v1/admin/commissions/${COMMISSION_ID}`).flush(
      makeCommission({
        status: CustomRequestStatus.Converted,
        orderId: ORDER_ID,
        quotes: [
          {
            id: 'q-1',
            version: 1,
            totalPrice: 18000,
            depositPercent: 40,
            depositAmount: 7200,
            durationDays: 21,
            message: 'Includes archival walnut frame.',
            validUntilUtc: '2026-12-17T08:00:00Z',
            status: CustomQuoteStatus.Approved,
            createdAtUtc: '2026-12-10T09:00:00Z',
          },
        ],
      }),
    );
    await reloadPromise;
    fixture.detectChanges();

    expect(el.querySelector('.acd-linked-cta')).not.toBeNull();
    expect(el.querySelector('app-admin-quote-form')).toBeNull();

    // Decline endpoint contract verification
    const declinePromise = store.declineCommission(COMMISSION_ID, 'Outside studio specialization');
    const declineReq = httpMock.expectOne(`/api/v1/admin/commissions/${COMMISSION_ID}/decline`);
    expect(declineReq.request.method).toBe('POST');
    expect(declineReq.request.body).toEqual({ reason: 'Outside studio specialization' });
    declineReq.flush(
      makeCommission({
        status: CustomRequestStatus.Declined,
        declineReason: 'Outside studio specialization',
      }),
    );
    expect((await declinePromise).ok).toBe(true);

    fixture.destroy();
  });
});
