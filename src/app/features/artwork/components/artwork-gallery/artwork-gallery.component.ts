import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ChevronLeft, ChevronRight, Frame, LucideAngularModule, ZoomIn } from 'lucide-angular';
import { PublicArtworkMediaDto } from '../../../../core/api';
import { LanguageService } from '../../../../core/i18n';
import { ThemeService } from '../../../../core/theme';
import { BdiDirective, WatermarkProtectDirective } from '../../../../shared/directives';
import { formatCmValue } from '../../utils/wall-preview.math';

@Component({
  selector: 'app-artwork-gallery',
  standalone: true,
  imports: [TranslocoPipe, LucideAngularModule, BdiDirective, WatermarkProtectDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './artwork-gallery.component.html',
  styleUrl: './artwork-gallery.component.css',
})
export class ArtworkGalleryComponent {
  protected readonly language = inject(LanguageService);
  private readonly theme = inject(ThemeService);

  readonly title = input.required<string>();
  readonly media = input<readonly PublicArtworkMediaDto[]>([]);
  readonly activeIndex = input(0);
  readonly widthCm = input(60);
  readonly heightCm = input(80);
  readonly isFramed = input(false);

  readonly selectIndex = output<number>();
  readonly openZoom = output<void>();
  readonly viewOnWall = output<void>();

  protected readonly ZoomIcon = ZoomIn;
  protected readonly WallIcon = Frame;
  protected readonly PrevIcon = ChevronLeft;
  protected readonly NextIcon = ChevronRight;

  private readonly failedIds = signal<ReadonlySet<string>>(new Set());

  protected readonly activeMedia = computed<PublicArtworkMediaDto | null>(() => {
    const items = this.media();
    if (items.length === 0) {
      return null;
    }
    const safeIdx = Math.min(Math.max(0, this.activeIndex()), items.length - 1);
    return items[safeIdx] ?? items[0] ?? null;
  });

  /**
   * Strict lazy zoom loading: primary gallery stage NEVER loads `zoomUrl`.
   * Only `detailUrl` (with `cardUrl`/`thumbUrl` fallback) is rendered here.
   */
  protected readonly stageImageSrc = computed(() => {
    const item = this.activeMedia();
    if (!item || this.failedIds().has(item.id)) {
      return null;
    }
    const candidate = item.detailUrl || item.cardUrl || item.thumbUrl;
    return candidate && candidate.trim().length > 0 ? candidate.trim() : null;
  });

  protected readonly hasValidStageImage = computed(() => Boolean(this.stageImageSrc()));

  protected readonly stageAlt = computed(() => this.activeMedia()?.alt || this.title());

  protected readonly stageAspectRatio = computed(() => {
    const w = this.widthCm();
    const h = this.heightCm();
    if (w > 0 && h > 0) {
      const ratio = w / h;
      const clamped = Math.min(1.5, Math.max(0.68, ratio));
      return `${clamped.toFixed(3)} / 1`;
    }
    return '4 / 5';
  });

  protected readonly dimensionsText = computed(
    () => `${formatCmValue(this.widthCm())} × ${formatCmValue(this.heightCm())} cm`,
  );

  protected readonly fallbackLogoSrc = computed(() =>
    this.theme.isDark() ? '/brand/wejdan-logo-header-dark.png' : '/brand/wejdan-logo-header.png',
  );

  protected readonly showCaption = computed(() => {
    const alt = this.activeMedia()?.alt?.trim();
    return Boolean(alt && alt.toLowerCase() !== this.title().trim().toLowerCase());
  });

  constructor() {
    effect(() => {
      // Clear failed-image state when the media collection changes
      this.media();
      this.failedIds.set(new Set());
    });
  }

  protected resolveThumbSrc(item: PublicArtworkMediaDto): string | null {
    if (this.failedIds().has(item.id)) {
      return null;
    }
    const candidate = item.thumbUrl || item.cardUrl || item.detailUrl;
    return candidate && candidate.trim().length > 0 ? candidate.trim() : null;
  }

  protected onMediaError(mediaId: string): void {
    this.failedIds.update((prev) => {
      const next = new Set(prev);
      next.add(mediaId);
      return next;
    });
  }

  protected onSelectThumbnail(index: number): void {
    this.selectIndex.emit(index);
  }

  protected stepSlide(delta: number): void {
    const count = this.media().length;
    if (count <= 1) {
      return;
    }
    const next = (this.activeIndex() + delta + count) % count;
    this.selectIndex.emit(next);
  }

  protected onThumbKeydown(event: KeyboardEvent, index: number): void {
    const count = this.media().length;
    if (count <= 1) {
      return;
    }

    const isRtl = this.language.isRtl();
    let targetIndex: number | null = null;

    if (event.key === 'ArrowRight') {
      targetIndex = isRtl ? (index - 1 + count) % count : (index + 1) % count;
    } else if (event.key === 'ArrowLeft') {
      targetIndex = isRtl ? (index + 1) % count : (index - 1 + count) % count;
    } else if (event.key === 'Home') {
      targetIndex = 0;
    } else if (event.key === 'End') {
      targetIndex = count - 1;
    }

    if (targetIndex !== null) {
      event.preventDefault();
      this.selectIndex.emit(targetIndex);
      const rail = (event.currentTarget as HTMLElement | null)?.parentElement;
      const buttons = rail?.querySelectorAll<HTMLButtonElement>('button[data-thumb-btn]');
      buttons?.[targetIndex]?.focus();
    }
  }
}
