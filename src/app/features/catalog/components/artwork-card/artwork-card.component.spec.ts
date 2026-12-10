import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import {
  ArtworkAvailability,
  EditionType,
  FramingMode,
  PublicArtworkCardDto,
} from '../../../../core/api';
import { LanguageService, TranslocoBundleLoader } from '../../../../core/i18n';
import { ArtworkCardComponent } from './artwork-card.component';

describe('ArtworkCardComponent (FE-06)', () => {
  const baseArtwork: PublicArtworkCardDto = {
    id: 'art-1',
    slug: 'nile-sunset',
    title: 'Nile Sunset',
    categoryId: 'cat-1',
    categoryName: 'Abstract',
    categorySlug: 'abstract',
    mediumId: 'med-1',
    mediumName: 'Oil on Canvas',
    widthCm: 50,
    heightCm: 70,
    editionType: EditionType.Original,
    basePrice: 12500,
    framingMode: FramingMode.Both,
    framingSurcharge: 800,
    availability: ArtworkAvailability.Available,
    isAvailableForPurchase: true,
    isSoldOriginal: false,
    ratingAverage: 0,
    ratingCount: 0,
    coverImage: {
      id: 'm1',
      thumbUrl: '/media/thumb.webp',
      cardUrl: '/media/card.webp',
      detailUrl: '/media/detail.webp',
      zoomUrl: '/media/zoom.webp',
      widthPx: 800,
      heightPx: 1120,
      alt: 'Nile Sunset oil painting',
      sortOrder: 0,
      isCover: true,
    },
    createdAtUtc: '2026-12-01T12:00:00Z',
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        provideTransloco({
          config: { availableLangs: ['en', 'ar'], defaultLang: 'en' },
          loader: TranslocoBundleLoader,
        }),
      ],
    });

    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load('en'));
    await firstValueFrom(transloco.load('ar'));
  });

  it('renders available original with watermark protection, Western digits in EN & AR, and artwork link', () => {
    const language = TestBed.inject(LanguageService);
    language.applyLanguage('en', false);

    const fixture = TestBed.createComponent(ArtworkCardComponent);
    fixture.componentRef.setInput('artwork', baseArtwork);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Nile Sunset');
    expect(el.textContent).toContain('EGP 12,500');
    expect(el.textContent).toContain('50 × 70 cm');
    expect(el.querySelector('.art-card__similar-link')).toBeNull();

    const img = el.querySelector('img.art-card__img') as HTMLImageElement;
    expect(img).toBeTruthy();
    expect(img.classList.contains('no-rtl-flip')).toBe(true);
    expect(img.getAttribute('draggable')).toBe('false');

    const ctxEvent = new MouseEvent('contextmenu', { cancelable: true });
    img.dispatchEvent(ctxEvent);
    expect(ctxEvent.defaultPrevented).toBe(true);

    // Switch to Arabic and verify Western numerals persist
    language.applyLanguage('ar', false);
    fixture.detectChanges();
    expect(el.textContent).toContain('12,500 ج.م');
    expect(el.textContent).toContain('50 × 70 cm');
  });

  it('renders Sold Original badge, Request Similar link, and linen fallback when coverImage is null', () => {
    const language = TestBed.inject(LanguageService);
    language.applyLanguage('en', false);

    const soldArtwork: PublicArtworkCardDto = {
      ...baseArtwork,
      availability: ArtworkAvailability.Sold,
      isAvailableForPurchase: false,
      isSoldOriginal: true,
      coverImage: null,
    };

    const fixture = TestBed.createComponent(ArtworkCardComponent);
    fixture.componentRef.setInput('artwork', soldArtwork);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.art-card__status--sold')?.textContent).toContain('Sold');
    const similarLink = el.querySelector('.art-card__similar-link') as HTMLAnchorElement;
    expect(similarLink).toBeTruthy();
    expect(similarLink.textContent).toContain('Request Similar');
    expect(el.querySelector('img.art-card__img')).toBeNull();
    expect(el.querySelector('.art-card__linen-fallback')).toBeTruthy();
  });
});
