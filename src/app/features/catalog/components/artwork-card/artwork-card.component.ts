import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ArrowUpRight, LucideAngularModule } from 'lucide-angular';
import {
  ArtworkAvailability,
  EditionType,
  FramingMode,
  PublicArtworkCardDto,
} from '../../../../core/api';
import { LanguageService } from '../../../../core/i18n';
import { ThemeService } from '../../../../core/theme';
import { BdiDirective, WatermarkProtectDirective } from '../../../../shared/directives';
import { MoneyPipe } from '../../../../shared/pipes';

@Component({
  selector: 'app-artwork-card',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoPipe,
    LucideAngularModule,
    MoneyPipe,
    BdiDirective,
    WatermarkProtectDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './artwork-card.component.html',
  styleUrl: './artwork-card.component.css',
})
export class ArtworkCardComponent {
  protected readonly language = inject(LanguageService);
  private readonly theme = inject(ThemeService);

  readonly artwork = input.required<PublicArtworkCardDto>();
  readonly surface = input<'light' | 'dark'>('light');
  readonly indexLabel = input<string | null>(null);

  protected readonly ArrowIcon = ArrowUpRight;
  protected readonly imageFailed = signal(false);

  protected readonly imageSrc = computed(() => {
    const cover = this.artwork().coverImage;
    if (!cover) {
      return null;
    }
    const candidate = cover.cardUrl || cover.detailUrl || cover.thumbUrl;
    return candidate && candidate.trim().length > 0 ? candidate.trim() : null;
  });

  protected readonly hasValidImage = computed(
    () => Boolean(this.imageSrc()) && !this.imageFailed(),
  );

  protected readonly fallbackLogoSrc = computed(() =>
    this.surface() === 'dark' || this.theme.isDark()
      ? '/brand/wejdan-logo-header-dark.png'
      : '/brand/wejdan-logo-header.png',
  );

  protected readonly imageAlt = computed(
    () => this.artwork().coverImage?.alt || this.artwork().title,
  );

  protected readonly frameAspectRatio = computed(() => {
    const art = this.artwork();
    if (art.widthCm > 0 && art.heightCm > 0) {
      const ratio = art.widthCm / art.heightCm;
      const clamped = Math.min(1.4, Math.max(0.74, ratio));
      return `${clamped.toFixed(3)} / 1`;
    }
    return '4 / 5';
  });

  protected readonly isMultiCopy = computed(
    () => this.artwork().editionType === EditionType.MultiCopy,
  );

  protected readonly isReserved = computed(
    () =>
      !this.artwork().isSoldOriginal &&
      this.artwork().availability === ArtworkAvailability.Reserved,
  );

  protected readonly framingLabelKey = computed(() => {
    switch (this.artwork().framingMode) {
      case FramingMode.Framed:
        return 'catalog.card.framed';
      case FramingMode.Both:
        return 'catalog.card.framingChoice';
      case FramingMode.Unframed:
      default:
        return 'catalog.card.unframed';
    }
  });

  protected readonly dimensionsText = computed(() => {
    const art = this.artwork();
    const w = this.formatDimension(art.widthCm);
    const h = this.formatDimension(art.heightCm);
    return `${w} × ${h} cm`;
  });

  constructor() {
    effect(() => {
      // Reset image error flag whenever artwork changes
      this.artwork();
      this.imageFailed.set(false);
    });
  }

  protected onImageError(): void {
    this.imageFailed.set(true);
  }

  private formatDimension(val: number): string {
    return Number.isInteger(val) ? String(val) : val.toFixed(1).replace(/\.0$/, '');
  }
}
