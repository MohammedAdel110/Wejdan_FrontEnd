import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { PublicArtworkMediaDto } from '../../../../core/api';
import { TranslocoBundleLoader } from '../../../../core/i18n';
import {
  ArtworkZoomModalComponent,
  ZOOM_MAX,
  ZOOM_MIN,
  clampPanOffset,
  clampZoomLevel,
} from './artwork-zoom-modal.component';

describe('ArtworkZoomModalComponent (FR-STORE-06)', () => {
  const sampleMedia: readonly PublicArtworkMediaDto[] = [
    {
      id: 'm1',
      thumbUrl: '/media/m1-thumb.webp',
      cardUrl: '/media/m1-card.webp',
      detailUrl: '/media/m1-detail.webp',
      zoomUrl: '/media/m1-zoom-2400.webp',
      widthPx: 2400,
      heightPx: 3000,
      alt: 'Nile Sunset main view',
      sortOrder: 0,
      isCover: true,
    },
    {
      id: 'm2',
      thumbUrl: '/media/m2-thumb.webp',
      cardUrl: '/media/m2-card.webp',
      detailUrl: '/media/m2-detail.webp',
      zoomUrl: '',
      widthPx: 1400,
      heightPx: 1800,
      alt: 'Brushstroke detail',
      sortOrder: 1,
      isCover: false,
    },
  ];

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideTransloco({
          config: { availableLangs: ['en', 'ar'], defaultLang: 'en' },
          loader: TranslocoBundleLoader,
        }),
      ],
    });

    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load('en'));
  });

  it('clamps zoom strictly between 1× and 4× and clamps pan offsets within scaled boundaries', () => {
    expect(clampZoomLevel(0.2)).toBe(ZOOM_MIN);
    expect(clampZoomLevel(1)).toBe(1);
    expect(clampZoomLevel(2.5)).toBe(2.5);
    expect(clampZoomLevel(6.4)).toBe(ZOOM_MAX);
    expect(clampZoomLevel(Number.NaN)).toBe(ZOOM_MIN);

    // At 1× zoom, pan is always clamped to (0, 0)
    expect(clampPanOffset(120, -90, 1, 800, 600, 800, 600)).toEqual({ x: 0, y: 0 });

    // At 2× zoom on 800×600 stage with 800×600 base image: maxX = 400, maxY = 300
    expect(clampPanOffset(999, -999, 2, 800, 600, 800, 600)).toEqual({ x: 400, y: -300 });
    expect(clampPanOffset(150, -120, 2, 800, 600, 800, 600)).toEqual({ x: 150, y: -120 });
  });

  it('strictly lazy-loads zoomUrl ONLY when opened and falls back to detailUrl if zoomUrl is absent', () => {
    const fixture = TestBed.createComponent(ArtworkZoomModalComponent);
    fixture.componentRef.setInput('title', 'Nile Sunset');
    fixture.componentRef.setInput('media', sampleMedia);
    fixture.componentRef.setInput('activeIndex', 0);
    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('img.zoom-lightbox__img')).toBeNull();

    // Open lightbox -> renders 2400px zoomUrl with watermark protection
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();

    const img = el.querySelector('img.zoom-lightbox__img') as HTMLImageElement;
    expect(img).toBeTruthy();
    expect(img.getAttribute('src')).toBe('/media/m1-zoom-2400.webp');
    expect(img.classList.contains('no-rtl-flip')).toBe(true);
    expect(img.getAttribute('draggable')).toBe('false');

    // Slide 2 has empty zoomUrl -> falls back to detailUrl
    fixture.componentRef.setInput('activeIndex', 1);
    fixture.detectChanges();
    const img2 = el.querySelector('img.zoom-lightbox__img') as HTMLImageElement;
    expect(img2.getAttribute('src')).toBe('/media/m2-detail.webp');
  });

  it('supports keyboard controls (+, -, 0, Escape) with strict 1×–4× bounds', () => {
    const fixture = TestBed.createComponent(ArtworkZoomModalComponent);
    fixture.componentRef.setInput('title', 'Nile Sunset');
    fixture.componentRef.setInput('media', sampleMedia);
    fixture.componentRef.setInput('activeIndex', 0);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    let closedCount = 0;
    component.closed.subscribe(() => {
      closedCount += 1;
    });

    // Press `+` 10 times -> clamps at 4×
    for (let i = 0; i < 10; i++) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: '+' }));
    }
    expect(component.zoom()).toBe(4);

    // Press `-` twice -> 3×
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '-' }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '-' }));
    expect(component.zoom()).toBe(3);

    // Press `0` -> resets to 1× and pan (0, 0)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '0' }));
    expect(component.zoom()).toBe(1);
    expect(component.panX()).toBe(0);
    expect(component.panY()).toBe(0);

    // Press `Escape` -> emits closed
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closedCount).toBe(1);
  });
});
