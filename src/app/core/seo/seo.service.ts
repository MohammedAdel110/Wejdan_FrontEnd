import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { AppLanguage, LanguageService } from '../i18n';

export interface SeoMetadata {
  readonly title: string;
  readonly description: string;
  /** Route path relative to the language prefix, e.g. `''`, `'store'`, `'artworks/nile-sunset'`. */
  readonly routePath?: string;
  readonly ogType?: 'website' | 'article' | 'product';
  readonly imageUrl?: string | null;
  /** Keep existing JSON-LD script instead of clearing it on route update (default `false`). */
  readonly preserveJsonLd?: boolean;
}

export interface ProductJsonLdInput {
  readonly name: string;
  readonly description: string;
  readonly routePath: string;
  readonly sku?: string;
  readonly category?: string;
  readonly images?: readonly string[];
  readonly price: number;
  readonly priceCurrency?: string;
  readonly inStock: boolean;
  readonly ratingAverage?: number;
  readonly ratingCount?: number;
}

const DEFAULT_ORIGIN = 'https://wejdan.art';
const JSON_LD_SCRIPT_ATTR = 'data-wejdan-jsonld';

/**
 * SSR-safe SEO manager updating `<title>`, meta description, Open Graph tags,
 * canonical URL, and bilingual `hreflang` (`en`, `ar`, `x-default`) link tags.
 */
@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);
  private readonly language = inject(LanguageService);

  update(config: SeoMetadata): void {
    const lang = this.language.lang();
    const cleanPath = this.normalizeRoutePath(config.routePath ?? '');
    const origin = this.resolveOrigin();

    const canonicalUrl = this.buildLocalizedUrl(origin, lang, cleanPath);
    const enUrl = this.buildLocalizedUrl(origin, 'en', cleanPath);
    const arUrl = this.buildLocalizedUrl(origin, 'ar', cleanPath);
    const ogLocale = lang === 'ar' ? 'ar_EG' : 'en_US';
    const ogAlternateLocale = lang === 'ar' ? 'en_US' : 'ar_EG';

    this.title.setTitle(config.title);

    this.meta.updateTag({ name: 'description', content: config.description });
    this.meta.updateTag({ property: 'og:title', content: config.title });
    this.meta.updateTag({ property: 'og:description', content: config.description });
    this.meta.updateTag({ property: 'og:type', content: config.ogType ?? 'website' });
    this.meta.updateTag({ property: 'og:url', content: canonicalUrl });
    this.meta.updateTag({ property: 'og:locale', content: ogLocale });
    this.meta.updateTag({ property: 'og:locale:alternate', content: ogAlternateLocale });
    this.meta.updateTag({ property: 'og:site_name', content: 'Wejdan' });

    if (config.imageUrl) {
      this.meta.updateTag({ property: 'og:image', content: config.imageUrl });
    } else {
      this.meta.updateTag({ property: 'og:image', content: `${origin}/brand/wejdan-logo.png` });
    }

    this.upsertLinkTag('canonical', canonicalUrl);
    this.upsertAlternateHreflang('en', enUrl);
    this.upsertAlternateHreflang('ar', arUrl);
    this.upsertAlternateHreflang('x-default', enUrl);

    if (!config.preserveJsonLd) {
      this.clearJsonLd();
    }
  }

  /**
   * Injects or updates a safe Schema.org `Product` JSON-LD block in `<head>` (NFR-10).
   */
  setProductJsonLd(input: ProductJsonLdInput): void {
    const head = this.document.head;
    if (!head) {
      return;
    }

    const lang = this.language.lang();
    const origin = this.resolveOrigin();
    const cleanPath = this.normalizeRoutePath(input.routePath);
    const productUrl = this.buildLocalizedUrl(origin, lang, cleanPath);

    const normalizedImages = (input.images ?? [])
      .map((img) => img.trim())
      .filter((img) => img.length > 0)
      .map((img) => this.resolveAbsoluteUrl(origin, img));

    const payload: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: input.name,
      description: input.description,
      url: productUrl,
      image: normalizedImages.length > 0 ? normalizedImages : [`${origin}/brand/wejdan-logo.png`],
      brand: {
        '@type': 'Brand',
        name: 'Wejdan',
      },
      offers: {
        '@type': 'Offer',
        url: productUrl,
        priceCurrency: input.priceCurrency ?? 'EGP',
        price: Number.isFinite(input.price) ? input.price.toFixed(2) : '0.00',
        availability: input.inStock
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
      },
    };

    if (input.sku) {
      payload['sku'] = input.sku;
    }

    if (input.category) {
      payload['category'] = input.category;
    }

    if (
      typeof input.ratingCount === 'number' &&
      input.ratingCount > 0 &&
      typeof input.ratingAverage === 'number' &&
      input.ratingAverage > 0
    ) {
      payload['aggregateRating'] = {
        '@type': 'AggregateRating',
        ratingValue: Number(input.ratingAverage.toFixed(1)),
        reviewCount: input.ratingCount,
        bestRating: 5,
        worstRating: 1,
      };
    }

    // Escape `<` to prevent `</script>` breakout in SSR HTML
    const serialized = JSON.stringify(payload).replace(/</g, '\\u003c');

    let script = head.querySelector<HTMLScriptElement>(
      `script[type="application/ld+json"][${JSON_LD_SCRIPT_ATTR}="product"]`,
    );
    if (!script) {
      script = this.document.createElement('script');
      script.setAttribute('type', 'application/ld+json');
      script.setAttribute(JSON_LD_SCRIPT_ATTR, 'product');
      head.appendChild(script);
    }
    script.textContent = serialized;
  }

  /**
   * Removes any injected JSON-LD structured data script from `<head>`.
   */
  clearJsonLd(): void {
    const head = this.document.head;
    if (!head) {
      return;
    }

    const scripts = head.querySelectorAll<HTMLScriptElement>(
      `script[type="application/ld+json"][${JSON_LD_SCRIPT_ATTR}]`,
    );
    scripts.forEach((node) => node.remove());
  }

  private resolveAbsoluteUrl(origin: string, url: string): string {
    if (/^https?:\/\//i.test(url)) {
      return url;
    }
    const normalized = url.startsWith('/') ? url : `/${url}`;
    return `${origin}${normalized}`;
  }

  private normalizeRoutePath(path: string): string {
    return path.replace(/^\/+|\/+$/g, '');
  }

  private buildLocalizedUrl(origin: string, lang: AppLanguage, cleanPath: string): string {
    return cleanPath ? `${origin}/${lang}/${cleanPath}` : `${origin}/${lang}`;
  }

  private resolveOrigin(): string {
    const loc = this.document.location;
    if (loc && loc.origin && loc.origin !== 'null' && /^https?:\/\//i.test(loc.origin)) {
      return loc.origin.replace(/\/+$/, '');
    }
    return DEFAULT_ORIGIN;
  }

  private upsertLinkTag(rel: string, href: string): void {
    const head = this.document.head;
    if (!head) {
      return;
    }

    let link = head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', rel);
      head.appendChild(link);
    }
    link.setAttribute('href', href);
  }

  private upsertAlternateHreflang(hreflang: string, href: string): void {
    const head = this.document.head;
    if (!head) {
      return;
    }

    let link = head.querySelector<HTMLLinkElement>(`link[rel="alternate"][hreflang="${hreflang}"]`);
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', 'alternate');
      link.setAttribute('hreflang', hreflang);
      head.appendChild(link);
    }
    link.setAttribute('href', href);
  }
}
