import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { LanguageService, TranslocoBundleLoader } from '../../../core/i18n';
import { ArtworkWallPreviewComponent } from '../components/artwork-wall-preview/artwork-wall-preview.component';
import {
  DEFAULT_WALL_HEIGHT_CM,
  DEFAULT_WALL_WIDTH_CM,
  FRAME_BORDER_CM,
  PAINTING_CLEARANCE_ABOVE_SOFA_CM,
  SOFA_HEIGHT_CM,
  SOFA_WIDTH_CM,
  computeWallPreviewLayout,
} from './wall-preview.math';

describe('Wall Preview Math & Component (FR-STORE-07)', () => {
  it('computes exact unframed & framed geometry for a 60 × 80 cm painting on a 350 × 270 cm wall', () => {
    const unframed = computeWallPreviewLayout(60, 80, false);

    expect(unframed.wallWidthCm).toBe(DEFAULT_WALL_WIDTH_CM);
    expect(unframed.wallHeightCm).toBe(DEFAULT_WALL_HEIGHT_CM);
    expect(unframed.isWallEnlarged).toBe(false);
    expect(unframed.sofa).toEqual({
      x: (350 - SOFA_WIDTH_CM) / 2,
      y: 270 - SOFA_HEIGHT_CM,
      width: SOFA_WIDTH_CM,
      height: SOFA_HEIGHT_CM,
    });
    expect(unframed.outerFrame).toEqual({
      x: (350 - 60) / 2,
      y: unframed.sofa.y - PAINTING_CLEARANCE_ABOVE_SOFA_CM - 80,
      width: 60,
      height: 80,
    });
    expect(unframed.canvas).toEqual(unframed.outerFrame);
    expect(unframed.sofa.y - (unframed.outerFrame.y + unframed.outerFrame.height)).toBe(20);

    // Framed adds exactly 5 cm on every side (+10 cm total width and height)
    const framed = computeWallPreviewLayout(60, 80, true);
    expect(framed.wallWidthCm).toBe(DEFAULT_WALL_WIDTH_CM);
    expect(framed.wallHeightCm).toBe(DEFAULT_WALL_HEIGHT_CM);
    expect(framed.isWallEnlarged).toBe(false);
    expect(framed.frameBorderCm).toBe(FRAME_BORDER_CM);
    expect(framed.outerFrame.width).toBe(70);
    expect(framed.outerFrame.height).toBe(90);
    expect(framed.canvas.width).toBe(60);
    expect(framed.canvas.height).toBe(80);
    expect(framed.canvas.x).toBe(framed.outerFrame.x + 5);
    expect(framed.canvas.y).toBe(framed.outerFrame.y + 5);
    // Bottom of outer frame remains strictly 20 cm above top of sofa
    expect(framed.sofa.y - (framed.outerFrame.y + framed.outerFrame.height)).toBe(20);
  });

  it('enlarges wall viewBox proportionally for an oversized 280 × 220 cm painting while keeping sofa strictly 220 × 85 cm', () => {
    const oversized = computeWallPreviewLayout(280, 220, false);

    expect(oversized.isWallEnlarged).toBe(true);
    expect(oversized.wallWidthCm).toBeGreaterThan(DEFAULT_WALL_WIDTH_CM);
    expect(oversized.wallHeightCm).toBeGreaterThan(DEFAULT_WALL_HEIGHT_CM);
    // Sofa stays strictly 220 × 85 cm true scale centered horizontally
    expect(oversized.sofa.width).toBe(SOFA_WIDTH_CM);
    expect(oversized.sofa.height).toBe(SOFA_HEIGHT_CM);
    expect(oversized.sofa.x).toBeCloseTo((oversized.wallWidthCm - SOFA_WIDTH_CM) / 2, 2);
    // Painting keeps exact 20 cm clearance above sofa and clean top margin > 0
    expect(oversized.sofa.y - (oversized.outerFrame.y + oversized.outerFrame.height)).toBeCloseTo(
      20,
      2,
    );
    expect(oversized.outerFrame.y).toBeGreaterThan(0);

    // Oversized framed adds +10 cm per axis and preserves sofa scale
    const oversizedFramed = computeWallPreviewLayout(280, 220, true);
    expect(oversizedFramed.outerFrame.width).toBe(290);
    expect(oversizedFramed.outerFrame.height).toBe(230);
    expect(oversizedFramed.sofa.width).toBe(220);
    expect(oversizedFramed.sofa.height).toBe(85);
    expect(oversizedFramed.outerFrame.y).toBeGreaterThan(0);
  });

  it('renders accessible SVG room caption in EN & AR with Western digits and live frame toggle', async () => {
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
    await firstValueFrom(transloco.load('ar'));

    const language = TestBed.inject(LanguageService);
    language.applyLanguage('en', false);

    const fixture = TestBed.createComponent(ArtworkWallPreviewComponent);
    fixture.componentRef.setInput('title', 'Nile Sunset');
    fixture.componentRef.setInput('widthCm', 60);
    fixture.componentRef.setInput('heightCm', 80);
    fixture.componentRef.setInput('isFramed', false);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const svg = el.querySelector('svg.wall-preview__svg') as SVGSVGElement;
    expect(svg).toBeTruthy();
    expect(svg.classList.contains('no-rtl-flip')).toBe(true);
    expect(svg.getAttribute('aria-label')).toBe('60 × 80 cm shown above a 220 cm sofa');
    expect(el.querySelector('[data-testid="wall-preview-frame"]')).toBeNull();

    // Toggle framed on
    fixture.componentRef.setInput('isFramed', true);
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="wall-preview-frame"]')).toBeTruthy();
    expect(svg.getAttribute('aria-label')).toBe(
      '60 × 80 cm (70 × 90 cm framed) shown above a 220 cm sofa',
    );

    // Switch to Arabic and verify Western digits remain
    language.applyLanguage('ar', false);
    fixture.detectChanges();
    expect(svg.getAttribute('aria-label')).toContain('60 × 80');
    expect(svg.getAttribute('aria-label')).toContain('70 × 90');
    expect(svg.getAttribute('aria-label')).toContain('220');
  });
});
