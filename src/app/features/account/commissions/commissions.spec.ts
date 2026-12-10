import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom, Subject } from 'rxjs';
import { vi } from 'vitest';
import {
  ArtworkAvailability,
  CustomQuoteStatus,
  CustomRequestStatus,
  EditionType,
  FramingMode,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentStatus,
} from '../../../core/api';
import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES, TranslocoBundleLoader } from '../../../core/i18n';
import { errorInterceptor } from '../../../core/interceptors';
import { type QuoteReceivedEvent, RealtimeService } from '../../../core/signalr';
import { PENDING_PAYMENT_ORDER_STORAGE_KEY } from '../../checkout/data/checkout.models';
import { BROWSER_REDIRECT_FN } from '../../checkout/data/checkout.store';
import {
  IMAGE_DIMENSION_READER,
  ReferenceImageDropzoneComponent,
} from '../../commission/components/reference-image-dropzone/reference-image-dropzone.component';
import { NewCommissionPageComponent } from '../../commission/pages/new-commission/new-commission.page';
import {
  COMMISSION_LIMITS,
  CommissionsStore,
  type CustomRequestDetailDto,
  findPayableActiveQuote,
} from './data';

describe('CommissionsStore, NewCommissionPageComponent & ReferenceImageDropzone (FE-09: FR-COM-01..07)', () => {
  const REQUEST_ID = '55555555-5555-4555-8555-555555555555';
  const ORDER_ID = '66666666-6666-4666-8666-666666666666';

  let httpMock: HttpTestingController;
  let redirectSpy: ReturnType<typeof vi.fn<(url: string) => void>>;
  let quoteReceived$: Subject<QuoteReceivedEvent>;
  let reconnected$: Subject<string | undefined>;

  const makeDetail = (overrides: Partial<CustomRequestDetailDto> = {}): CustomRequestDetailDto => ({
    id: REQUEST_ID,
    customerId: 'cust-1',
    mediumId: 'med-oil',
    mediumNameEn: 'Oil on Canvas',
    mediumNameAr: 'زيت على كانفس',
    widthCm: 60,
    heightCm: 80,
    wantsFrame: true,
    notes: 'Warm Cairo twilight tones',
    status: CustomRequestStatus.Quoted,
    declineReason: null,
    orderId: null,
    referenceImageUrl: 'https://storage.local/private/ref.webp?sig=abc',
    quotes: [
      {
        id: 'q-1',
        version: 1,
        totalPrice: 12000,
        depositPercent: 30,
        depositAmount: 3600,
        durationDays: 14,
        message: 'Initial estimate',
        validUntilUtc: new Date(Date.now() + 86_400_000).toISOString(),
        status: CustomQuoteStatus.Superseded,
        createdAtUtc: '2026-12-08T10:00:00Z',
      },
      {
        id: 'q-2',
        version: 2,
        totalPrice: 14000,
        depositPercent: 40,
        depositAmount: 5600,
        durationDays: 18,
        message: 'Revised with archival frame',
        validUntilUtc: new Date(Date.now() + 3 * 86_400_000).toISOString(),
        status: CustomQuoteStatus.Active,
        createdAtUtc: '2026-12-09T10:00:00Z',
      },
    ],
    createdAtUtc: '2026-12-08T09:00:00Z',
    updatedAtUtc: '2026-12-09T10:00:00Z',
    ...overrides,
  });

  const flushMicrotasks = async () => {
    for (let i = 0; i < 8; i++) {
      await Promise.resolve();
    }
  };

  function setupTestBed(
    inspiredBySlug: string | null = null,
    mockDims = { width: 2000, height: 1500 },
  ) {
    sessionStorage.removeItem(PENDING_PAYMENT_ORDER_STORAGE_KEY);
    redirectSpy = vi.fn<(url: string) => void>();
    quoteReceived$ = new Subject<QuoteReceivedEvent>();
    reconnected$ = new Subject<string | undefined>();

    TestBed.configureTestingModule({
      imports: [NewCommissionPageComponent, ReferenceImageDropzoneComponent],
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
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap(
                inspiredBySlug ? { inspiredBy: inspiredBySlug } : {},
              ),
            },
          },
        },
        { provide: BROWSER_REDIRECT_FN, useValue: redirectSpy },
        { provide: IMAGE_DIMENSION_READER, useValue: vi.fn().mockResolvedValue(mockDims) },
        {
          provide: RealtimeService,
          useValue: {
            quoteReceived$: quoteReceived$.asObservable(),
            reconnected$: reconnected$.asObservable(),
          },
        },
      ],
    });

    httpMock = TestBed.inject(HttpTestingController);
  }

  afterEach(() => {
    httpMock.verify();
  });

  it('prefills ?inspiredBy artwork specs and enforces 10-300 cm custom dimension bounds', async () => {
    setupTestBed('golden-desert');
    await firstValueFrom(TestBed.inject(TranslocoService).load('en'));
    const fixture = TestBed.createComponent(NewCommissionPageComponent);
    fixture.detectChanges();

    const mediumsReq = httpMock.expectOne('/api/v1/mediums');
    mediumsReq.flush([
      { id: 'med-oil', name: 'Oil on Canvas', sortOrder: 1 },
      { id: 'med-acrylic', name: 'Acrylic', sortOrder: 2 },
    ]);
    await flushMicrotasks();

    const artReq = httpMock.expectOne('/api/v1/artworks/golden-desert');
    artReq.flush({
      id: 'art-sold',
      slug: 'golden-desert',
      title: 'Golden Desert',
      description: 'Warm sand dunes',
      categoryId: 'cat-1',
      categoryName: 'Landscapes',
      categorySlug: 'landscapes',
      mediumId: 'med-acrylic',
      mediumName: 'Acrylic',
      widthCm: 75,
      heightCm: 95,
      editionType: EditionType.Original,
      basePrice: 18000,
      framingMode: FramingMode.Framed,
      framingSurcharge: 1000,
      availability: ArtworkAvailability.Sold,
      isAvailableForPurchase: false,
      isSoldOriginal: true,
      isFeaturedHero: false,
      isHighlight: false,
      ratingAverage: 5,
      ratingCount: 2,
      variants: [],
      media: [],
      createdAtUtc: '2026-10-01T10:00:00Z',
    });
    await flushMicrotasks();
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      form: {
        controls: {
          widthCm: { value: number; valid: boolean; setValue: (v: number) => void };
          heightCm: { value: number; valid: boolean; setValue: (v: number) => void };
          mediumId: { value: string };
          wantsFrame: { value: boolean };
          notes: { value: string };
        };
      };
    };

    expect(cmp.form.controls.widthCm.value).toBe(75);
    expect(cmp.form.controls.heightCm.value).toBe(95);
    expect(cmp.form.controls.mediumId.value).toBe('med-acrylic');
    expect(cmp.form.controls.wantsFrame.value).toBe(true);
    expect(cmp.form.controls.notes.value).toContain('Golden Desert');

    // Enforce 10-300 cm bounds strictly
    cmp.form.controls.widthCm.setValue(9);
    expect(cmp.form.controls.widthCm.valid).toBe(false);
    cmp.form.controls.widthCm.setValue(301);
    expect(cmp.form.controls.widthCm.valid).toBe(false);
    cmp.form.controls.widthCm.setValue(120);
    expect(cmp.form.controls.widthCm.valid).toBe(true);

    fixture.destroy();
  });

  it('rejects non-image, >10 MB, and >40 MP files in ReferenceImageDropzoneComponent', async () => {
    setupTestBed(null, { width: 8000, height: 6000 }); // 48 MP
    const fixture = TestBed.createComponent(ReferenceImageDropzoneComponent);
    const dropzone = fixture.componentInstance;
    const errors: string[] = [];
    dropzone.validationFailed.subscribe((code) => errors.push(code));

    // 1. Non-image MIME
    const pdfFile = new File(['%PDF'], 'brief.pdf', { type: 'application/pdf' });
    expect(await dropzone.handleCandidateFile(pdfFile)).toBe(false);
    expect(errors.at(-1)).toBe('IMAGE_UNSUPPORTED_FORMAT');

    // 2. Oversized (> 10 MB)
    const bigFile = new File(['x'], 'huge.jpg', { type: 'image/jpeg' });
    Object.defineProperty(bigFile, 'size', { value: COMMISSION_LIMITS.maxBytes + 1 });
    expect(await dropzone.handleCandidateFile(bigFile)).toBe(false);
    expect(errors.at(-1)).toBe('IMAGE_TOO_LARGE');

    // 3. Exceeds 40 megapixels (8000 x 6000 = 48 MP)
    const hugeMpFile = new File(['img-bytes'], '48mp.png', { type: 'image/png' });
    expect(await dropzone.handleCandidateFile(hugeMpFile)).toBe(false);
    expect(errors.at(-1)).toBe('IMAGE_MEGAPIXELS_EXCEEDED');

    fixture.destroy();
  });

  it('selects only the latest valid quote as payable, approves with Paymob redirect, and supports reject/withdraw', async () => {
    setupTestBed();
    const store = TestBed.inject(CommissionsStore);

    // Latest valid active quote selection
    const detail = makeDetail();
    const payable = findPayableActiveQuote(detail, Date.now());
    expect(payable?.version).toBe(2);
    expect(payable?.depositAmount).toBe(5600);

    // Expired quote is NOT payable
    const expiredDetail = makeDetail({
      quotes: [
        {
          ...detail.quotes[1]!,
          validUntilUtc: new Date(Date.now() - 60_000).toISOString(),
        },
      ],
    });
    expect(findPayableActiveQuote(expiredDetail, Date.now())).toBeNull();

    // Approve quote -> POST /approve -> saves orderId in sessionStorage -> Paymob redirect
    const approvePromise = store.approveQuoteAndPayDeposit(REQUEST_ID, 'addr-1', 2);
    const approveReq = httpMock.expectOne(`/api/v1/me/commissions/${REQUEST_ID}/approve`);
    expect(approveReq.request.method).toBe('POST');
    expect(approveReq.request.body).toEqual({ addressId: 'addr-1', quoteVersion: 2 });
    approveReq.flush({
      id: ORDER_ID,
      orderNumber: 'WJ-2026-00201',
      customerId: 'cust-1',
      type: OrderType.Commission,
      status: OrderStatus.Pending,
      paymentStatus: PaymentStatus.AwaitingPayment,
      paymentMethod: PaymentMethod.Online,
      subtotal: 14000,
      discountAmount: 0,
      promoCodeText: null,
      shippingFee: 150,
      total: 14150,
      depositAmount: 5600,
      amountPaid: 0,
      balanceDue: 14150,
      customerName: 'Nadia Karim',
      phone: '01012345678',
      governorateId: 'gov-cairo',
      governorateNameEn: 'Cairo',
      governorateNameAr: 'القاهرة',
      addressText: 'Maadi',
      language: 'en',
      reservationExpiresAtUtc: new Date(Date.now() + 1800_000).toISOString(),
      cancelReasonCode: null,
      cancelledById: null,
      items: [],
      statusHistory: [],
      createdAtUtc: '2026-12-10T10:00:00Z',
      updatedAtUtc: '2026-12-10T10:00:00Z',
      checkoutUrl: 'https://accept.paymob.com/unifiedcheckout/?clientSecret=deposit',
      paymentTransactionId: 'tx-dep',
      paymentExpiresAtUtc: null,
      payments: [],
    });

    const outcome = await approvePromise;
    expect(outcome.kind).toBe('redirected');
    expect(sessionStorage.getItem(PENDING_PAYMENT_ORDER_STORAGE_KEY)).toBe(ORDER_ID);
    expect(redirectSpy).toHaveBeenCalledWith(
      'https://accept.paymob.com/unifiedcheckout/?clientSecret=deposit',
    );

    // Reject quote
    const rejectPromise = store.rejectQuote(REQUEST_ID);
    const rejectReq = httpMock.expectOne(`/api/v1/me/commissions/${REQUEST_ID}/reject`);
    expect(rejectReq.request.method).toBe('POST');
    rejectReq.flush(makeDetail({ status: CustomRequestStatus.QuoteRejected }));
    expect(await rejectPromise).toBe(true);
    expect(store.selectedCommission()?.status).toBe(CustomRequestStatus.QuoteRejected);

    // Withdraw request
    const withdrawPromise = store.withdrawCommission(REQUEST_ID);
    const withdrawReq = httpMock.expectOne(`/api/v1/me/commissions/${REQUEST_ID}/withdraw`);
    expect(withdrawReq.request.method).toBe('POST');
    withdrawReq.flush(makeDetail({ status: CustomRequestStatus.Withdrawn }));
    expect(await withdrawPromise).toBe(true);
    expect(store.selectedCommission()?.status).toBe(CustomRequestStatus.Withdrawn);
  });
});
