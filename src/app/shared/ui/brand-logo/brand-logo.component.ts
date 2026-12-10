import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ThemeService } from '../../../core/theme';

export type BrandLogoSize = 'sm' | 'header' | 'footer' | 'hero';
export type BrandLogoVariant = 'auto' | 'light' | 'dark';

/**
 * Renders the authentic `Wejdan Blue Ribbon Calligraphy Logo` with exact aspect ratio
 * (`1.278:1`), zero CLS intrinsic dimensions, strict `.no-rtl-flip` protection,
 * and automatic Night Mode asset switching for dark-surface legibility.
 */
@Component({
  selector: 'app-brand-logo',
  standalone: true,
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <img
      [src]="assetSrc()"
      [alt]="'brand.logoAlt' | transloco"
      [width]="intrinsicWidth()"
      [height]="intrinsicHeight()"
      [attr.fetchpriority]="priority() ? 'high' : null"
      [attr.loading]="priority() ? 'eager' : 'lazy'"
      decoding="async"
      draggable="false"
      class="brand-logo no-rtl-flip"
      [class.brand-logo--sm]="size() === 'sm'"
      [class.brand-logo--header]="size() === 'header'"
      [class.brand-logo--footer]="size() === 'footer'"
      [class.brand-logo--hero]="size() === 'hero'"
    />
  `,
  styles: [
    `
      :host {
        display: inline-flex;
        align-items: center;
        flex-shrink: 0;
      }

      .brand-logo {
        display: block;
        inline-size: auto;
        object-fit: contain;
        user-select: none;
        -webkit-user-drag: none;
      }

      .brand-logo--sm {
        block-size: 2.25rem;
      }

      .brand-logo--header {
        block-size: 3rem;
      }

      .brand-logo--footer {
        block-size: 4.5rem;
      }

      .brand-logo--hero {
        block-size: clamp(5.5rem, 11vw, 8.75rem);
      }

      @media (min-width: 48rem) {
        .brand-logo--header {
          block-size: 3.375rem;
        }
      }
    `,
  ],
})
export class BrandLogoComponent {
  private readonly theme = inject(ThemeService);

  readonly size = input<BrandLogoSize>('header');
  readonly priority = input<boolean>(false);
  readonly forceVariant = input<BrandLogoVariant>('auto');

  private readonly useDarkAsset = computed(() => {
    const forced = this.forceVariant();
    if (forced === 'dark') {
      return true;
    }
    if (forced === 'light') {
      return false;
    }
    return this.theme.isDark();
  });

  readonly assetSrc = computed(() => {
    const isDark = this.useDarkAsset();
    if (this.size() === 'hero') {
      return isDark ? '/brand/wejdan-logo-dark.png' : '/brand/wejdan-logo.png';
    }
    return isDark ? '/brand/wejdan-logo-header-dark.png' : '/brand/wejdan-logo-header.png';
  });

  readonly intrinsicWidth = computed(() => (this.size() === 'hero' ? 768 : 360));
  readonly intrinsicHeight = computed(() => (this.size() === 'hero' ? 601 : 282));
}
