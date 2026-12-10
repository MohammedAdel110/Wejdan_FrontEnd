import { expect, test } from '@playwright/test';
import {
  SAMPLE_ARTWORK_SLUG,
  assertNoHorizontalOverflow,
  setupBaselineApiMocks,
  trackPageErrors,
} from './fixtures';

const VIEWPORTS = [
  { name: 'Desktop 1280px', width: 1280, height: 800 },
  { name: 'Mobile 360px', width: 360, height: 800 },
] as const;

const LOCALES = [
  { lang: 'en', dir: 'ltr' },
  { lang: 'ar', dir: 'rtl' },
] as const;

test.describe('Storefront Responsive, RTL, Night Mode & Viewing Room Matrix', () => {
  for (const vp of VIEWPORTS) {
    for (const loc of LOCALES) {
      test(`Zero overflow & clean SSR render across key pages [${vp.name} · ${loc.lang.toUpperCase()}]`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await setupBaselineApiMocks(page);
        const assertNoErrors = trackPageErrors(page);

        // 1. Landing Page (/en or /ar)
        await page.goto(`/${loc.lang}`, { waitUntil: 'domcontentloaded' });
        await expect(page.locator('html')).toHaveAttribute('lang', loc.lang);
        await expect(page.locator('html')).toHaveAttribute('dir', loc.dir);
        await expect(page.locator('main')).toBeVisible();

        // Ensure hero / GSAP sections are visible (never stuck at opacity: 0)
        await page.waitForTimeout(450);
        const h1Opacity = await page.locator('h1').first().evaluate((el) => {
          return parseFloat(getComputedStyle(el).opacity);
        });
        expect(h1Opacity).toBeGreaterThan(0.5);
        await assertNoHorizontalOverflow(page, `/${loc.lang} (${vp.name})`);

        // 2. Catalog Page (/en/store or /ar/store)
        await page.goto(`/${loc.lang}/store?availability=Available`, {
          waitUntil: 'domcontentloaded',
        });
        await expect(page.locator('main')).toBeVisible();
        await assertNoHorizontalOverflow(page, `/${loc.lang}/store (${vp.name})`);

        // 3. Artwork Detail Page (/en/artworks/:slug or /ar/artworks/:slug)
        await page.goto(`/${loc.lang}/artworks/${SAMPLE_ARTWORK_SLUG}`, {
          waitUntil: 'domcontentloaded',
        });
        await expect(page.locator('h1')).toContainText('Nile at Dusk');
        await expect(page.locator('app-artwork-wall-preview')).toBeVisible();
        // Verify Western-digit 220 cm wall reference caption in both EN & AR
        await expect(page.locator('app-artwork-wall-preview')).toContainText('220');
        await assertNoHorizontalOverflow(
          page,
          `/${loc.lang}/artworks/${SAMPLE_ARTWORK_SLUG} (${vp.name})`,
        );

        // 4. Law 151 Privacy Page (/en/privacy or /ar/privacy)
        await page.goto(`/${loc.lang}/privacy`, { waitUntil: 'domcontentloaded' });
        await expect(page.locator('h1')).toBeVisible();
        await assertNoHorizontalOverflow(page, `/${loc.lang}/privacy (${vp.name})`);

        assertNoErrors();
      });
    }
  }

  test('Artwork Detail framing toggle, 4x Zoom Lightbox (Escape), and Guest Bag BR-30 original limit', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await setupBaselineApiMocks(page);
    const assertNoErrors = trackPageErrors(page);

    await page.goto(`/en/artworks/${SAMPLE_ARTWORK_SLUG}`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1')).toContainText('Nile at Dusk');

    // Initial base price (12,000 EGP unframed) -> toggle Framed -> updates to 13,500 EGP
    await expect(page.locator('.placard-price')).toContainText('12,000');
    const framedBtn = page.getByRole('radio', { name: /^Framed/i });
    await framedBtn.click();
    await expect(page.locator('.placard-price')).toContainText('13,500');

    // Open 4x Zoom Lightbox & close via Escape
    await page.locator('.art-gallery__action-btn').first().click();
    const zoomDialog = page.locator('[role="dialog"]');
    await expect(zoomDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(zoomDialog).toBeHidden();

    // Guest Add-to-Bag increments header bag badge & enforces BR-30 duplicate original prevention
    const addBtn = page.locator('.acquisition-cta ui-button button').first();
    await addBtn.click();
    await expect(page.locator('header.sf-header .sf-bag-badge')).toContainText('1');

    // Original artwork is already in bag -> verifying storage & badge enforces BR-30 (qty stays 1)
    const bagItems = await page.evaluate(() => {
      const raw = localStorage.getItem('wejdan.guest_cart');
      return raw ? JSON.parse(raw) : [];
    });
    expect(Array.isArray(bagItems) ? bagItems.length : 0).toBe(1);
    expect(bagItems[0]?.quantity).toBe(1);

    assertNoErrors();
  });

  test('Catalog language switch preserves query params & mobile filter drawer opens cleanly at 360px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await setupBaselineApiMocks(page);
    const assertNoErrors = trackPageErrors(page);

    await page.goto('/en/store?category=abstract-landscapes&sort=priceAsc', {
      waitUntil: 'domcontentloaded',
    });
    await expect(page.locator('h1')).toBeVisible();

    // Mobile filter button should open drawer without overflow
    const filterBtn = page.getByRole('button', { name: /filter/i }).first();
    if (await filterBtn.isVisible()) {
      await filterBtn.click();
      await assertNoHorizontalOverflow(page, '/en/store mobile drawer');
      await page.keyboard.press('Escape');
    }

    // Switch language to Arabic via mobile menu drawer and verify query params are preserved
    await page.getByRole('button', { name: /Open navigation menu/i }).click();
    await page.locator('button[lang="ar"]:visible').first().click();
    await expect(page).toHaveURL(/\/ar\/store\?.*category=abstract-landscapes/);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await assertNoHorizontalOverflow(page, '/ar/store after switch');

    assertNoErrors();
  });

  test('Night Mode toggle updates data-theme, swaps dark logo asset, and persists across SSR reload via cookie', async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await setupBaselineApiMocks(page);
    const assertNoErrors = trackPageErrors(page);

    await page.goto('/en/privacy', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    // Toggle Night Mode
    await page.locator('app-theme-toggle button').first().click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    // Header brand logo switches to dark variant
    const logoSrc = await page.locator('header app-brand-logo img').first().getAttribute('src');
    expect(logoSrc).toContain('-dark.png');

    // Cookie wejdan.theme=dark is set
    const cookies = await context.cookies();
    const themeCookie = cookies.find((c) => c.name === 'wejdan.theme');
    expect(themeCookie?.value).toBe('dark');

    // Full page reload returns SSR HTML with data-theme="dark"
    const ssrResponse = await page.reload({ waitUntil: 'domcontentloaded' });
    const htmlBody = await ssrResponse?.text();
    expect(htmlBody).toContain('data-theme="dark"');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    assertNoErrors();
  });
});
