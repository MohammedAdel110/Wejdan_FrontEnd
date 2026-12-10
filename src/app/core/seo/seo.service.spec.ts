import { DOCUMENT } from '@angular/common';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTransloco } from '@jsverse/transloco';
import { LanguageService, TranslocoBundleLoader } from '../i18n';
import { SeoService } from './seo.service';

describe('SeoService Product JSON-LD (NFR-10)', () => {
  let seo: SeoService;
  let documentRef: Document;
  let language: LanguageService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideTransloco({
          config: { availableLangs: ['en', 'ar'], defaultLang: 'en' },
          loader: TranslocoBundleLoader,
        }),
      ],
    });

    seo = TestBed.inject(SeoService);
    documentRef = TestBed.inject(DOCUMENT);
    language = TestBed.inject(LanguageService);
    language.applyLanguage('en', false);
    seo.clearJsonLd();
  });

  afterEach(() => {
    seo.clearJsonLd();
  });

  it('injects safe Schema.org Product JSON-LD with EGP offer and conditional aggregateRating', () => {
    seo.setProductJsonLd({
      name: 'Nile Sunset </script>',
      description: 'Original oil painting on linen.',
      routePath: 'artworks/nile-sunset',
      sku: 'nile-sunset',
      category: 'Abstract',
      images: ['/media/nile-detail.webp'],
      price: 12500,
      inStock: true,
      ratingAverage: 4.75,
      ratingCount: 6,
    });

    const script = documentRef.head.querySelector<HTMLScriptElement>(
      'script[type="application/ld+json"][data-wejdan-jsonld="product"]',
    );
    expect(script).toBeTruthy();
    expect(script!.textContent).not.toContain('</script>');

    const parsed = JSON.parse(script!.textContent || '{}');
    expect(parsed['@type']).toBe('Product');
    expect(parsed.brand).toEqual({ '@type': 'Brand', name: 'Wejdan' });
    expect(parsed.offers.priceCurrency).toBe('EGP');
    expect(parsed.offers.price).toBe('12500.00');
    expect(parsed.offers.availability).toBe('https://schema.org/InStock');
    expect(parsed.aggregateRating).toEqual({
      '@type': 'AggregateRating',
      ratingValue: 4.8,
      reviewCount: 6,
      bestRating: 5,
      worstRating: 1,
    });
  });

  it('omits aggregateRating when ratingCount is 0, marks OutOfStock, and cleans up on route SEO update', () => {
    seo.setProductJsonLd({
      name: 'Sold Painting',
      description: 'Private collection.',
      routePath: 'artworks/sold-painting',
      price: 18000,
      inStock: false,
      ratingAverage: 0,
      ratingCount: 0,
    });

    const script = documentRef.head.querySelector<HTMLScriptElement>(
      'script[type="application/ld+json"][data-wejdan-jsonld="product"]',
    );
    const parsed = JSON.parse(script?.textContent || '{}');
    expect(parsed.offers.availability).toBe('https://schema.org/OutOfStock');
    expect(parsed.aggregateRating).toBeUndefined();

    // Navigating to a non-product route clears JSON-LD automatically
    seo.update({
      title: 'Gallery Collection',
      description: 'Browse artworks',
      routePath: 'store',
    });

    expect(
      documentRef.head.querySelector('script[type="application/ld+json"][data-wejdan-jsonld]'),
    ).toBeNull();
  });
});
