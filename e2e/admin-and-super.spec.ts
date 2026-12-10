import { expect, test } from '@playwright/test';
import {
  MOCK_CUSTOMER_USER,
  MOCK_STORE_ADMIN_USER,
  MOCK_SUPER_ADMIN_USER,
  SAMPLE_ARTWORK_ID,
  SAMPLE_AUDIT_ID,
  SAMPLE_BLACKLIST_ID,
  SAMPLE_CUSTOMER_ID,
  SAMPLE_ORDER_ID,
  SAMPLE_REVIEW_ID,
  SAMPLE_STAFF_ID,
  assertNoHorizontalOverflow,
  jsonRoute,
  setupBaselineApiMocks,
  trackPageErrors,
} from './fixtures';

test.describe('Role Isolation, Store Admin & Super Admin Governance Flows (Desktop & 360px Mobile)', () => {
  test('RBAC isolation: Customer blocked from /admin & /super; StoreAdmin blocked from /super', async ({
    page,
  }) => {
    await setupBaselineApiMocks(page, { user: MOCK_CUSTOMER_USER });
    const assertNoErrors = trackPageErrors(page);

    await page.goto('/en/admin', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/en\/forbidden/);

    await page.goto('/en/super', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/en\/forbidden/);

    assertNoErrors();
  });

  test('RBAC isolation: StoreAdmin visiting /en/super lands on /en/forbidden', async ({ page }) => {
    await setupBaselineApiMocks(page, { user: MOCK_STORE_ADMIN_USER });
    const assertNoErrors = trackPageErrors(page);

    await page.goto('/en/super', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/en\/forbidden/);

    assertNoErrors();
  });

  test('StoreAdmin Dashboard, Sound Toggle, Orders State Machine & Artworks Studio (1280px & 360px)', async ({
    page,
  }) => {
    await setupBaselineApiMocks(page, { user: MOCK_STORE_ADMIN_USER });
    const assertNoErrors = trackPageErrors(page);

    await page.route('**/api/v1/admin/dashboard', (route) =>
      jsonRoute(route, {
        newOrdersCount: 4,
        inProgressOrdersCount: 2,
        pendingQuotesCount: 3,
        revenueToday: 18500,
        revenue7Days: 64000,
        revenue30Days: 192000,
        computedAtUtc: '2026-12-10T10:00:00Z',
      }),
    );

    const unpaidOnlineOrder = {
      id: SAMPLE_ORDER_ID,
      orderNumber: 'WJD-2026-0042',
      type: 0,
      status: 0, // Pending
      paymentStatus: 1, // AwaitingPayment (unpaid online order!)
      paymentMethod: 0, // Online
      customerId: SAMPLE_CUSTOMER_ID,
      customerName: 'Layla Mansour',
      customerEmail: 'collector@wejdan.art',
      customerPhone: '01012345678',
      phone: '01012345678',
      governorateNameEn: 'Cairo',
      governorateNameAr: 'القاهرة',
      addressText: '14 26th of July St, Zamalek, Cairo',
      language: 'en',
      subtotal: 12000,
      discountAmount: 0,
      shippingFee: 150,
      total: 12150,
      amountPaid: 0,
      balanceDue: 12150,
      remainingBalance: 12150,
      itemsCount: 1,
      createdAtUtc: '2026-12-10T09:00:00Z',
      updatedAtUtc: '2026-12-10T09:00:00Z',
      items: [],
      statusHistory: [],
      payments: [],
    };

    await page.route('**/api/v1/admin/orders?*', (route) =>
      jsonRoute(route, { items: [unpaidOnlineOrder], totalCount: 1, page: 1, pageSize: 25 }),
    );
    await page.route('**/api/v1/admin/orders', (route) =>
      jsonRoute(route, { items: [unpaidOnlineOrder], totalCount: 1, page: 1, pageSize: 25 }),
    );
    await page.route(`**/api/v1/admin/orders/${SAMPLE_ORDER_ID}`, (route) =>
      jsonRoute(route, unpaidOnlineOrder),
    );
    await page.route('**/api/v1/admin/payments/anomalies**', (route) =>
      jsonRoute(route, { items: [], totalCount: 0, page: 1, pageSize: 10 }),
    );
    await page.route('**/api/v1/admin/artworks**', (route) =>
      jsonRoute(route, {
        items: [
          {
            id: SAMPLE_ARTWORK_ID,
            slug: 'nile-dusk-original',
            titleEn: 'Nile at Dusk',
            titleAr: 'النيل عند الغسق',
            categoryId: 'cat-1',
            categoryNameEn: 'Abstract Landscapes',
            categoryNameAr: 'مناظر تجريدية',
            mediumId: 'med-1',
            mediumNameEn: 'Oil on Linen',
            mediumNameAr: 'زيت على كتان',
            editionType: 0,
            basePrice: 12000,
            publicationStatus: 1,
            availability: 0,
            coverThumbUrl: '/brand/wejdan-logo.png',
            mediaCount: 1,
            createdAtUtc: '2026-12-01T10:00:00Z',
            updatedAtUtc: '2026-12-01T10:00:00Z',
          },
        ],
        totalCount: 1,
        page: 1,
        pageSize: 25,
      }),
    );

    // Desktop 1280px
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/en/admin', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main')).toContainText('18,500');

    // Sound Toggle starts OFF and toggles ON on click
    const soundBtn = page.locator('.studio-sound-btn');
    await expect(soundBtn).toHaveAttribute('aria-pressed', 'false');
    await soundBtn.click();
    await expect(soundBtn).toHaveAttribute('aria-pressed', 'true');
    await assertNoHorizontalOverflow(page, '/en/admin (1280px)');

    // Orders Queue & Order Detail: Confirm must be disabled on unpaid online order
    await page.goto(`/en/admin/orders/${SAMPLE_ORDER_ID}`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1')).toContainText('WJD-2026-0042');
    const confirmAdvanceBtn = page.locator('.aod-action-controls ui-button button').first();
    await expect(confirmAdvanceBtn).toBeVisible();
    await expect(confirmAdvanceBtn).toBeDisabled();
    await assertNoHorizontalOverflow(page, '/en/admin/orders/:id (1280px)');

    // Artworks list at 360px mobile with zero overflow
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/en/admin/artworks', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main')).toContainText('Nile at Dusk');
    await assertNoHorizontalOverflow(page, '/en/admin/artworks (360px)');

    assertNoErrors();
  });

  test('SuperAdmin complete governance flows (Staff Invite, Customer Ban, Blacklist, Reviews Hide/Restore, Audit Inspect) in EN & AR with zero overflow', async ({
    page,
  }) => {
    await setupBaselineApiMocks(page, { user: MOCK_SUPER_ADMIN_USER });
    const assertNoErrors = trackPageErrors(page);

    const staffList = [
      {
        id: SAMPLE_STAFF_ID,
        email: 'nadia@wejdan.art',
        fullName: 'Nadia Studio Admin',
        preferredLanguage: 'en',
        status: 0,
        totpEnabled: true,
        hasPendingInvite: false,
        inviteExpiresAtUtc: null,
        lastTwoFactorLoginAtUtc: '2026-12-09T12:00:00Z',
        createdAtUtc: '2026-11-01T10:00:00Z',
      },
    ];

    const customers = [
      {
        id: SAMPLE_CUSTOMER_ID,
        email: 'collector@wejdan.art',
        fullName: 'Layla Mansour',
        phone: '01012345678',
        preferredLanguage: 'en',
        status: 0,
        isFlagged: true,
        codBlocked: false,
        openFlagsCount: 1,
        totalOrdersCount: 4,
        openOrdersCount: 1,
        createdAtUtc: '2026-10-01T10:00:00Z',
      },
    ];

    const blacklist = [
      {
        id: SAMPLE_BLACKLIST_ID,
        type: 0,
        normalizedValue: 'fraud@example.com',
        reason: 'Fake orders',
        sourceUserId: null,
        createdById: MOCK_SUPER_ADMIN_USER.id,
        createdAtUtc: '2026-12-08T10:00:00Z',
        removedAtUtc: null,
      },
    ];

    const reviews = [
      {
        id: SAMPLE_REVIEW_ID,
        artworkId: SAMPLE_ARTWORK_ID,
        artworkSlug: 'nile-dusk-original',
        artworkTitleEn: 'Nile at Dusk',
        artworkTitleAr: 'النيل عند الغسق',
        customerId: SAMPLE_CUSTOMER_ID,
        customerName: 'Layla Mansour',
        customerEmail: 'collector@wejdan.art',
        orderItemId: 'oi-1',
        rating: 4,
        text: 'Stunning textures and warm tones.',
        visibility: 0, // Visible
        moderatedById: null,
        moderationReason: null,
        moderatedAtUtc: null,
        createdAtUtc: '2026-12-05T10:00:00Z',
        updatedAtUtc: '2026-12-05T10:00:00Z',
      },
    ];

    const auditLogs = [
      {
        id: SAMPLE_AUDIT_ID,
        actorId: MOCK_SUPER_ADMIN_USER.id,
        actorRole: 'SuperAdmin',
        action: 'CustomerBanned',
        targetType: 'User',
        targetId: SAMPLE_CUSTOMER_ID,
        reason: 'Repeated COD refusals',
        dataJson: '{"openOrdersCount":1,"addedBlacklistTypes":["Email","Phone"]}',
        ip: '197.55.12.4',
        correlationId: 'corr-abc123456789',
        createdAtUtc: '2026-12-09T14:22:31Z',
      },
    ];

    await page.route('**/api/v1/super/store-admins', async (route) => {
      if (route.request().method() === 'POST') {
        const body = route.request().postDataJSON() as { email: string; fullName: string };
        return jsonRoute(
          route,
          {
            id: 'new-staff-id',
            email: body.email,
            fullName: body.fullName,
            preferredLanguage: 'en',
            status: 0,
            totpEnabled: false,
            hasPendingInvite: true,
            inviteExpiresAtUtc: '2026-12-11T10:00:00Z',
            lastTwoFactorLoginAtUtc: null,
            createdAtUtc: '2026-12-10T10:00:00Z',
            inviteToken: 'e2e-invite-token-xyz',
          },
          201,
        );
      }
      return jsonRoute(route, staffList);
    });

    await page.route('**/api/v1/super/customers**', async (route) => {
      if (route.request().url().endsWith('/ban') && route.request().method() === 'POST') {
        customers[0] = { ...customers[0], status: 1 };
        return jsonRoute(route, {
          ...customers[0],
          profileCompletedAtUtc: null,
          openOrders: [],
          orders: [],
          flags: [],
          addresses: [],
        });
      }
      return jsonRoute(route, { items: customers, totalCount: customers.length, page: 1, pageSize: 25 });
    });

    await page.route('**/api/v1/super/blacklist**', async (route) => {
      if (route.request().method() === 'POST') {
        const body = route.request().postDataJSON() as { type: number; value: string; reason: string };
        const created = {
          id: 'bl-new-1',
          type: body.type,
          normalizedValue: body.value,
          reason: body.reason,
          sourceUserId: null,
          createdById: MOCK_SUPER_ADMIN_USER.id,
          createdAtUtc: '2026-12-10T10:00:00Z',
          removedAtUtc: null,
        };
        blacklist.unshift(created);
        return jsonRoute(route, created, 201);
      }
      return jsonRoute(route, { items: blacklist, totalCount: blacklist.length, page: 1, pageSize: 25 });
    });

    await page.route('**/api/v1/super/reviews**', async (route) => {
      if (route.request().url().endsWith('/hide') && route.request().method() === 'POST') {
        reviews[0] = { ...reviews[0], visibility: 1, moderationReason: 'Off-topic' };
        return jsonRoute(route, reviews[0]);
      }
      if (route.request().url().endsWith('/restore') && route.request().method() === 'POST') {
        reviews[0] = { ...reviews[0], visibility: 0, moderationReason: null };
        return jsonRoute(route, reviews[0]);
      }
      return jsonRoute(route, { items: reviews, totalCount: reviews.length, page: 1, pageSize: 25 });
    });

    await page.route('**/api/v1/super/audit-logs**', (route) =>
      jsonRoute(route, { items: auditLogs, totalCount: auditLogs.length, page: 1, pageSize: 25 }),
    );

    // 1. Overview (EN, Desktop 1280px)
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/en/super', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1')).toContainText('Governance Overview');
    await expect(page.locator('main')).toContainText('CustomerBanned');
    await assertNoHorizontalOverflow(page, '/en/super (1280px)');

    // 2. Staff Invite modal -> generates copyable invite link
    await page.goto('/en/super/staff', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Invite Store Admin/i }).click();
    const inviteModal = page.locator('[role="dialog"]');
    await expect(inviteModal).toBeVisible();
    await inviteModal.locator('input').nth(0).fill('Salma Operator');
    await inviteModal.locator('input').nth(1).fill('salma@wejdan.art');
    await inviteModal.getByRole('button', { name: /Send Invitation/i }).click();
    await expect(inviteModal).toContainText('/en/staff/accept-invite?token=e2e-invite-token-xyz');
    await inviteModal.getByRole('button', { name: /Done/i }).click();

    // 3. Customers Ban Modal -> shows open-orders warning & bans customer
    await page.goto('/en/super/customers', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main')).toContainText('Layla Mansour');
    await page.getByRole('button', { name: /^Ban$/i }).click();
    const banModal = page.locator('[role="dialog"]');
    await expect(banModal).toContainText('customer.bannedWithOpenOrders');
    await banModal.locator('textarea').fill('Repeated fake COD orders');
    await banModal.getByRole('button', { name: /Ban Customer Permanently/i }).click();
    await expect(banModal).toBeHidden();
    await expect(page.locator('main')).toContainText('Banned');

    // 4. Blacklist -> add Phone entry (BR-01)
    await page.goto('/en/super/blacklist', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Add to Blacklist/i }).click();
    const blModal = page.locator('[role="dialog"]');
    await blModal.locator('select').selectOption('1');
    await blModal.locator('input[type="tel"]').fill('01112345678');
    await blModal.locator('textarea').fill('Abusive phone number');
    await blModal.getByRole('button', { name: /Add Entry/i }).click();
    await expect(blModal).toBeHidden();
    await expect(page.locator('main')).toContainText('01112345678');

    // 5. Reviews Moderation -> Hide then Restore
    await page.goto('/en/super/reviews', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /^Hide$/i }).click();
    const hideModal = page.locator('[role="dialog"]');
    await hideModal.locator('textarea').fill('Off-topic');
    await hideModal.getByRole('button', { name: /Hide Review/i }).click();
    await expect(hideModal).toBeHidden();
    await expect(page.locator('main')).toContainText('Hidden');

    await page.getByRole('button', { name: /^Restore$/i }).click();
    const confirmDialog = page.locator('[role="dialog"], [role="alertdialog"]');
    await confirmDialog.getByRole('button', { name: /Restore Review/i }).click();
    await expect(page.locator('main')).toContainText('Visible');

    // 6. Audit Log -> Inspect read-only JSON modal (EN 1280px & AR 360px)
    await page.goto('/en/super/audit', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Inspect Details/i }).click();
    const auditModal = page.locator('[role="dialog"]');
    await expect(auditModal).toBeVisible();
    await expect(auditModal.locator('pre')).toContainText('"openOrdersCount": 1');
    await auditModal.getByRole('button', { name: /Close/i }).first().click();

    // 7. Arabic RTL Mobile (360px) zero-overflow check across Super Admin routes
    await page.setViewportSize({ width: 360, height: 800 });
    for (const arRoute of [
      '/ar/super',
      '/ar/super/staff',
      '/ar/super/customers',
      '/ar/super/blacklist',
      '/ar/super/reviews',
      '/ar/super/audit',
    ]) {
      await page.goto(arRoute, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
      await assertNoHorizontalOverflow(page, `${arRoute} (360px AR)`);
    }

    assertNoErrors();
  });
});
