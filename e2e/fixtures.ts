import { expect, type Page, type Route } from '@playwright/test';

export const SAMPLE_ARTWORK_ID = '11111111-1111-4111-8111-111111111111';
export const SAMPLE_ARTWORK_SLUG = 'nile-dusk-original';
export const SAMPLE_ORDER_ID = '22222222-2222-4222-8222-222222222222';
export const SAMPLE_ADDRESS_ID = '33333333-3333-4333-8333-333333333333';
export const SAMPLE_GOV_ID = '44444444-4444-4444-8444-444444444444';
export const SAMPLE_STAFF_ID = '55555555-5555-4555-8555-555555555555';
export const SAMPLE_CUSTOMER_ID = '66666666-6666-4666-8666-666666666666';
export const SAMPLE_REVIEW_ID = '77777777-7777-4777-8777-777777777777';
export const SAMPLE_BLACKLIST_ID = '88888888-8888-4888-8888-888888888888';
export const SAMPLE_AUDIT_ID = '99999999-9999-4999-8999-999999999999';

export interface MockUser {
  readonly id: string;
  readonly email: string;
  readonly fullName: string;
  readonly phone: string | null;
  readonly role: 'Customer' | 'StoreAdmin' | 'SuperAdmin';
  readonly preferredLanguage: string;
  readonly profileCompleted: boolean;
  readonly needsOnboarding: boolean;
  readonly isFlagged: boolean;
  readonly codBlocked: boolean;
}

export const MOCK_CUSTOMER_USER: MockUser = {
  id: SAMPLE_CUSTOMER_ID,
  email: 'collector@wejdan.art',
  fullName: 'Layla Mansour',
  phone: '01012345678',
  role: 'Customer',
  preferredLanguage: 'en',
  profileCompleted: true,
  needsOnboarding: false,
  isFlagged: false,
  codBlocked: false,
};

export const MOCK_STORE_ADMIN_USER: MockUser = {
  id: SAMPLE_STAFF_ID,
  email: 'studio@wejdan.art',
  fullName: 'Nadia Studio Admin',
  phone: null,
  role: 'StoreAdmin',
  preferredLanguage: 'en',
  profileCompleted: true,
  needsOnboarding: false,
  isFlagged: false,
  codBlocked: false,
};

export const MOCK_SUPER_ADMIN_USER: MockUser = {
  id: 'aaaa1111-1111-4111-8111-111111111111',
  email: 'governance@wejdan.art',
  fullName: 'Wejdan Super Admin',
  phone: null,
  role: 'SuperAdmin',
  preferredLanguage: 'en',
  profileCompleted: true,
  needsOnboarding: false,
  isFlagged: false,
  codBlocked: false,
};

export const MOCK_CATEGORIES = [
  {
    id: 'cat-1',
    name: 'Abstract Landscapes',
    description: 'Contemporary horizons',
    slug: 'abstract-landscapes',
    coverMediaId: null,
    sortOrder: 0,
  },
];

export const MOCK_MEDIUMS = [
  {
    id: 'med-1',
    name: 'Oil on Linen',
    sortOrder: 0,
  },
];

export const MOCK_ARTWORK_CARD = {
  id: SAMPLE_ARTWORK_ID,
  slug: SAMPLE_ARTWORK_SLUG,
  title: 'Nile at Dusk',
  categoryId: 'cat-1',
  categoryName: 'Abstract Landscapes',
  categorySlug: 'abstract-landscapes',
  mediumId: 'med-1',
  mediumName: 'Oil on Linen',
  widthCm: 80,
  heightCm: 100,
  editionType: 0, // Original
  basePrice: 12000,
  framingMode: 2, // Both
  framingSurcharge: 1500,
  availability: 0, // Available
  isAvailableForPurchase: true,
  isSoldOriginal: false,
  ratingAverage: 4.8,
  ratingCount: 3,
  coverImage: {
    id: 'med-img-1',
    thumbUrl: '/brand/wejdan-logo.png',
    cardUrl: '/brand/wejdan-logo.png',
    detailUrl: '/brand/wejdan-logo.png',
    zoomUrl: '/brand/wejdan-logo.png',
    widthPx: 1200,
    heightPx: 1500,
    alt: 'Nile at Dusk oil painting',
    sortOrder: 0,
    isCover: true,
  },
  createdAtUtc: '2026-12-01T10:00:00Z',
};

export const MOCK_ARTWORK_DETAIL = {
  ...MOCK_ARTWORK_CARD,
  description: 'A luminous oil-on-linen composition capturing twilight over the Nile.',
  isFeaturedHero: true,
  isHighlight: true,
  variants: [],
  media: [MOCK_ARTWORK_CARD.coverImage],
};

export const MOCK_HOME = {
  heroArtworks: [MOCK_ARTWORK_CARD],
  highlights: [MOCK_ARTWORK_CARD],
  banners: [
    {
      id: 'ban-1',
      text: 'Private Winter Exhibition — Cairo Atelier',
      linkUrl: '/en/store',
      sortOrder: 0,
    },
  ],
  storeIntro: {
    storeName: 'Wejdan Art Gallery',
    logoUrl: null,
    contactEmail: 'atelier@wejdan.art',
    contactPhone: '01012345678',
    whatsAppPhone: '01012345678',
    instagramUrl: null,
    facebookUrl: null,
    artistName: 'Wejdan',
    artistBio: 'Contemporary Egyptian painter based in Cairo.',
  },
  promotedCodes: [],
};

export async function jsonRoute(route: Route, body: unknown, status = 200): Promise<void> {
  await route.fulfill({
    status,
    contentType: status >= 400 ? 'application/problem+json' : 'application/json',
    body: JSON.stringify(body),
  });
}

export function trackPageErrors(page: Page): () => void {
  const errors: string[] = [];

  page.on('pageerror', (err) => {
    errors.push(`pageerror: ${err.message}`);
  });

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      // Ignore intentional HTTP status logs produced by browsers when mocked endpoints return 401/409/503
      if (
        text.includes('Failed to load resource: the server responded with a status of 401') ||
        text.includes('Failed to load resource: the server responded with a status of 403') ||
        text.includes('Failed to load resource: the server responded with a status of 409') ||
        text.includes('Failed to load resource: the server responded with a status of 503') ||
        text.includes('Failed to load resource: net::ERR_') ||
        text.includes('Failed to complete negotiation with the server') ||
        text.includes('Failed to start the connection') ||
        text.includes('SignalR')
      ) {
        return;
      }
      errors.push(`console.error: ${text}`);
    }
  });

  return () => {
    expect(errors, `Unexpected runtime/console errors:\n${errors.join('\n')}`).toEqual([]);
  };
}

export async function assertNoHorizontalOverflow(page: Page, contextLabel: string): Promise<void> {
  const dims = await page.evaluate(() => {
    const vw = window.innerWidth;
    const offenders: string[] = [];
    for (const el of Array.from(document.querySelectorAll('*'))) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && (rect.right > vw + 1 || rect.left < -1)) {
        offenders.push(
          `${el.tagName.toLowerCase()}.${Array.from(el.classList).join('.')} [L:${Math.round(rect.left)}, R:${Math.round(rect.right)}, W:${Math.round(rect.width)}]`,
        );
        if (offenders.length >= 6) break;
      }
    }
    return {
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: vw,
      offenders,
    };
  });
  expect(
    dims.scrollWidth,
    `Horizontal overflow detected on ${contextLabel}: scrollWidth=${dims.scrollWidth} > innerWidth=${dims.innerWidth}. Offenders: ${dims.offenders.join(' | ')}`,
  ).toBeLessThanOrEqual(dims.innerWidth + 1);
}

/**
 * Registers deterministic baseline API stubs so browser tests run cleanly
 * without an external SQL Server / ASP.NET API process.
 */
export async function setupBaselineApiMocks(
  page: Page,
  options: { readonly user?: MockUser | null } = {},
): Promise<void> {
  const user = options.user ?? null;

  // Prevent SignalR background retries from interfering with networkidle/console
  await page.route('**/hubs/**', (route) => route.abort());

  await page.route('**/api/v1/auth/csrf', (route) =>
    jsonRoute(route, { token: 'e2e-xsrf-token' }),
  );

  await page.route('**/api/v1/auth/me', (route) => {
    if (user) {
      return jsonRoute(route, user);
    }
    return jsonRoute(
      route,
      {
        type: 'about:blank',
        title: 'Unauthorized',
        status: 401,
        code: 'UNAUTHORIZED',
        detail: 'Authentication required.',
      },
      401,
    );
  });

  await page.route('**/api/v1/me/notifications**', (route) =>
    jsonRoute(route, { items: [], totalCount: 0, page: 1, pageSize: 20, unreadCount: 0 }),
  );

  await page.route('**/api/v1/me/cart', (route) =>
    jsonRoute(route, { items: [], subtotal: 0, totalItems: 0 }),
  );

  await page.route('**/api/v1/home', (route) => jsonRoute(route, MOCK_HOME));
  await page.route('**/api/v1/categories', (route) => jsonRoute(route, MOCK_CATEGORIES));
  await page.route('**/api/v1/mediums', (route) => jsonRoute(route, MOCK_MEDIUMS));

  await page.route('**/api/v1/artworks/*/reviews**', (route) =>
    jsonRoute(route, {
      items: [
        {
          id: SAMPLE_REVIEW_ID,
          artworkId: SAMPLE_ARTWORK_ID,
          reviewerName: 'Layla M.',
          rating: 5,
          text: 'Museum-grade presentation.',
          createdAtUtc: '2026-12-05T10:00:00Z',
          updatedAtUtc: '2026-12-05T10:00:00Z',
        },
      ],
      totalCount: 1,
      page: 1,
      pageSize: 10,
    }),
  );

  await page.route(`**/api/v1/artworks/${SAMPLE_ARTWORK_SLUG}`, (route) =>
    jsonRoute(route, MOCK_ARTWORK_DETAIL),
  );

  await page.route('**/api/v1/artworks?*', (route) =>
    jsonRoute(route, {
      items: [MOCK_ARTWORK_CARD],
      totalCount: 1,
      page: 1,
      pageSize: 24,
    }),
  );

  await page.route('**/api/v1/artworks', (route) =>
    jsonRoute(route, {
      items: [MOCK_ARTWORK_CARD],
      totalCount: 1,
      page: 1,
      pageSize: 24,
    }),
  );
}
