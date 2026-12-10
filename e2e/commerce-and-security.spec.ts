import { expect, test } from '@playwright/test';
import {
  MOCK_ARTWORK_CARD,
  MOCK_CUSTOMER_USER,
  SAMPLE_ADDRESS_ID,
  SAMPLE_ARTWORK_ID,
  SAMPLE_GOV_ID,
  SAMPLE_ORDER_ID,
  assertNoHorizontalOverflow,
  jsonRoute,
  setupBaselineApiMocks,
  trackPageErrors,
} from './fixtures';

test.describe('Commerce Flows, Auth Guards, Open-Redirect Defense & Anti-Spoofing Payment Result', () => {
  test('Unauthenticated access to protected routes redirects to sign-in with safe returnUrl', async ({
    page,
  }) => {
    await setupBaselineApiMocks(page, { user: null });
    const assertNoErrors = trackPageErrors(page);

    for (const protectedPath of [
      '/en/account/profile',
      '/en/checkout',
      '/en/admin',
      '/en/super',
    ]) {
      await page.goto(protectedPath, { waitUntil: 'domcontentloaded' });
      await expect(page).toHaveURL(/\/en\/(sign-in|staff\/sign-in)/);
      const url = new URL(page.url());
      const returnUrl = url.searchParams.get('returnUrl');
      expect(returnUrl).toBeTruthy();
      expect(returnUrl?.startsWith('/')).toBe(true);
      expect(returnUrl?.startsWith('//')).toBe(false);
    }

    assertNoErrors();
  });

  test('Open-redirect defense: malicious returnUrl never navigates off-origin after sign-in', async ({
    page,
  }) => {
    await setupBaselineApiMocks(page, { user: MOCK_CUSTOMER_USER });
    const assertNoErrors = trackPageErrors(page);

    for (const evilTarget of ['//evil.com', 'https://evil.com/phish']) {
      await page.goto(`/en/sign-in?returnUrl=${encodeURIComponent(evilTarget)}`, {
        waitUntil: 'domcontentloaded',
      });
      await expect(page).not.toHaveURL(/evil\.com/);
      await expect(page).toHaveURL(/^http:\/\/localhost:4317\/en\//);
    }

    assertNoErrors();
  });

  test('Checkout shows server quote, disabled COD reason, and recovers from 409 PRICE_CHANGED with rotated Idempotency-Key', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await setupBaselineApiMocks(page, { user: MOCK_CUSTOMER_USER });
    const assertNoErrors = trackPageErrors(page);

    let quotePrice = 12000;
    const seenIdempotencyKeys: string[] = [];
    let orderAttempts = 0;

    await page.route('**/api/v1/me/cart', (route) =>
      jsonRoute(route, {
        items: [
          {
            id: 'cart-item-1',
            artworkId: SAMPLE_ARTWORK_ID,
            slug: MOCK_ARTWORK_CARD.slug,
            title: MOCK_ARTWORK_CARD.title,
            titleEn: MOCK_ARTWORK_CARD.title,
            titleAr: 'النيل عند الغسق',
            editionType: 0,
            variantId: null,
            variantLabel: null,
            widthCm: 80,
            heightCm: 100,
            isFramed: false,
            quantity: 1,
            priceWhenAdded: quotePrice,
            currentUnitPrice: quotePrice,
            lineSubtotal: quotePrice,
            priceChanged: false,
            isAvailable: true,
            availableStock: null,
            coverThumbUrl: '/brand/wejdan-logo.png',
          },
        ],
        warnings: [],
        subtotal: quotePrice,
        totalItems: 1,
      }),
    );

    await page.route('**/api/v1/me/addresses', (route) =>
      jsonRoute(route, [
        {
          id: SAMPLE_ADDRESS_ID,
          governorateId: SAMPLE_GOV_ID,
          governorateNameEn: 'Cairo',
          governorateNameAr: 'القاهرة',
          city: 'Zamalek',
          street: '26th of July',
          building: '14',
          floor: '3',
          apartment: '7',
          landmark: null,
          isDefault: true,
        },
      ]),
    );

    await page.route('**/api/v1/governorates', (route) =>
      jsonRoute(route, [
        {
          id: SAMPLE_GOV_ID,
          nameEn: 'Cairo',
          nameAr: 'القاهرة',
          shippingFee: 150,
          estimatedDays: 3,
          isDeliveryEnabled: true,
          isCodEnabled: true,
        },
      ]),
    );

    await page.route('**/api/v1/me/checkout/quote', (route) =>
      jsonRoute(route, {
        governorateId: SAMPLE_GOV_ID,
        governorateNameEn: 'Cairo',
        governorateNameAr: 'القاهرة',
        estimatedDays: 3,
        lines: [
          {
            artworkId: SAMPLE_ARTWORK_ID,
            titleEn: 'Nile at Dusk',
            titleAr: 'النيل عند الغسق',
            variantId: null,
            variantLabelEn: null,
            variantLabelAr: null,
            isFramed: false,
            baseOrVariantPrice: quotePrice,
            framingSurcharge: 0,
            unitPrice: quotePrice,
            quantity: 1,
            lineSubtotal: quotePrice,
            isPromoEligible: false,
            lineDiscount: 0,
            lineTotal: quotePrice,
          },
        ],
        subtotal: quotePrice,
        discountAmount: 0,
        shippingFee: 150,
        total: quotePrice + 150,
        promo: null,
        codEligibility: {
          isEligible: false,
          reasonCodes: ['COD_CEILING_EXCEEDED'],
          primaryReasonCode: 'COD_CEILING_EXCEEDED',
        },
        isOnlineEligible: true,
      }),
    );

    await page.route('**/api/v1/me/orders', async (route) => {
      if (route.request().method() !== 'POST') {
        return jsonRoute(route, { items: [], totalCount: 0, page: 1, pageSize: 25 });
      }
      orderAttempts += 1;
      const key = route.request().headers()['idempotency-key'] ?? '';
      seenIdempotencyKeys.push(key);

      if (orderAttempts === 1) {
        quotePrice = 12500;
        return jsonRoute(
          route,
          {
            type: 'about:blank',
            title: 'Price Changed',
            status: 409,
            code: 'PRICE_CHANGED',
            detail: 'Artwork price changed since your quote was computed.',
            currentTotal: 12650,
          },
          409,
        );
      }

      return jsonRoute(
        route,
        {
          id: SAMPLE_ORDER_ID,
          orderNumber: 'WJD-2026-0099',
          type: 0,
          status: 0,
          paymentStatus: 1, // AwaitingPayment
          paymentMethod: 0, // Online
          subtotal: 12500,
          discountAmount: 0,
          shippingFee: 150,
          total: 12650,
          amountPaid: 0,
          remainingBalance: 12650,
          reservationExpiresAtUtc: '2026-12-10T13:00:00Z',
          createdAtUtc: '2026-12-10T12:00:00Z',
          items: [],
          statusHistory: [],
        },
        201,
      );
    });

    await page.route(`**/api/v1/me/orders/${SAMPLE_ORDER_ID}/payments`, (route) =>
      jsonRoute(route, {
        orderId: SAMPLE_ORDER_ID,
        transactionId: 'tx-1',
        gateway: 0,
        checkoutUrl: '/en/payment/result?orderId=' + SAMPLE_ORDER_ID,
        expiresAtUtc: '2026-12-10T13:00:00Z',
      }),
    );

    await page.route(`**/api/v1/me/orders/${SAMPLE_ORDER_ID}`, (route) =>
      jsonRoute(route, {
        id: SAMPLE_ORDER_ID,
        orderNumber: 'WJD-2026-0099',
        type: 0,
        status: 0,
        paymentStatus: 1, // AwaitingPayment
        paymentMethod: 0,
        subtotal: 12500,
        discountAmount: 0,
        shippingFee: 150,
        total: 12650,
        amountPaid: 0,
        remainingBalance: 12650,
        reservationExpiresAtUtc: '2026-12-10T13:00:00Z',
        createdAtUtc: '2026-12-10T12:00:00Z',
        items: [],
        statusHistory: [],
      }),
    );

    await page.goto('/en/checkout', { waitUntil: 'domcontentloaded' });

    // Server quote renders total & shows explicit COD unavailable badge/reason
    const summaryAside = page.getByRole('complementary', { name: /Checkout order summary/i });
    await expect(summaryAside).toContainText('12,150');
    await expect(page.locator('main')).toContainText(/Unavailable/i);
    await assertNoHorizontalOverflow(page, '/en/checkout');

    // Submit order -> triggers 409 PRICE_CHANGED modal
    const placeBtn = page.getByRole('button', { name: /Proceed to Secure Payment/i });
    await placeBtn.click();

    const modal = page.locator('[role="dialog"]');
    await expect(modal).toBeVisible();
    await expect(modal).toContainText('12,650');

    // Accept updated total -> retries POST with a rotated Idempotency-Key
    const acceptBtn = modal.locator('button', { hasText: /Accept|Place|Continue/i }).last();
    await acceptBtn.click();

    await expect.poll(() => seenIdempotencyKeys.length).toBe(2);
    expect(seenIdempotencyKeys[0]).toBeTruthy();
    expect(seenIdempotencyKeys[1]).toBeTruthy();
    expect(seenIdempotencyKeys[1]).not.toBe(seenIdempotencyKeys[0]);

    assertNoErrors();
  });

  test('Anti-Spoofing Acceptance Test (FR-CHK-04): spoofed success=true query params never show Paid while order is AwaitingPayment', async ({
    page,
  }) => {
    await setupBaselineApiMocks(page, { user: MOCK_CUSTOMER_USER });
    const assertNoErrors = trackPageErrors(page);

    await page.route(`**/api/v1/me/orders/${SAMPLE_ORDER_ID}`, (route) =>
      jsonRoute(route, {
        id: SAMPLE_ORDER_ID,
        orderNumber: 'WJD-2026-0105',
        type: 0,
        status: 0, // Pending
        paymentStatus: 1, // AwaitingPayment (NOT Paid!)
        paymentMethod: 0, // Online
        subtotal: 12000,
        discountAmount: 0,
        shippingFee: 150,
        total: 12150,
        amountPaid: 0,
        remainingBalance: 12150,
        reservationExpiresAtUtc: '2026-12-10T14:00:00Z',
        createdAtUtc: '2026-12-10T12:00:00Z',
        items: [],
        statusHistory: [],
        payments: [],
      }),
    );

    await page.goto(
      `/en/payment/result?orderId=${SAMPLE_ORDER_ID}&success=true&txn_response_code=APPROVED`,
      { waitUntil: 'domcontentloaded' },
    );

    await expect(page.locator('main')).toBeVisible();
    // MUST NOT show confirmed/paid messaging
    await expect(page.locator('main')).not.toContainText(/Payment Confirmed|Order Confirmed/i);
    // MUST show verifying / awaiting confirmation state
    await expect(page.locator('main')).toContainText(/Verifying|Confirming|Awaiting/i);

    assertNoErrors();
  });
});
