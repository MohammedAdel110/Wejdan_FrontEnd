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
import { LanguageService } from '../../../../core/i18n';
import { BdiDirective, WatermarkProtectDirective } from '../../../../shared/directives';
import { MoneyPipe } from '../../../../shared/pipes';
import {
  SOFA_WIDTH_CM,
  computeWallPreviewLayout,
  formatCmValue,
} from '../../utils/wall-preview.math';

let wallPreviewInstanceSeq = 0;

@Component({
  selector: 'app-artwork-wall-preview',
  standalone: true,
  imports: [TranslocoPipe, BdiDirective, WatermarkProtectDirective, MoneyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './artwork-wall-preview.component.html',
  styleUrl: './artwork-wall-preview.component.css',
})
export class ArtworkWallPreviewComponent {
  protected readonly language = inject(LanguageService);

  readonly title = input.required<string>();
  readonly imageUrl = input<string | null>(null);
  readonly widthCm = input(60);
  readonly heightCm = input(80);
  readonly isFramed = input(false);
  readonly canToggleFraming = input(false);
  readonly framingSurcharge = input(0);

  readonly framingChange = output<boolean>();

  protected readonly uid = `wejdan-wall-${++wallPreviewInstanceSeq}`;
  protected readonly imageFailed = signal(false);
  protected readonly sofaWidthCm = SOFA_WIDTH_CM;

  protected readonly layout = computed(() =>
    computeWallPreviewLayout(this.widthCm(), this.heightCm(), this.isFramed()),
  );

  protected readonly hasValidImage = computed(() => {
    const url = this.imageUrl()?.trim();
    return Boolean(url && url.length > 0 && !this.imageFailed());
  });

  protected readonly canvasWidthLabel = computed(() => formatCmValue(this.layout().artworkWidthCm));
  protected readonly canvasHeightLabel = computed(() =>
    formatCmValue(this.layout().artworkHeightCm),
  );
  protected readonly outerWidthLabel = computed(() => formatCmValue(this.layout().outerWidthCm));
  protected readonly outerHeightLabel = computed(() => formatCmValue(this.layout().outerHeightCm));

  /**
   * Required accessible text alternative per SRS Section 7.6:
   * e.g. "60 × 80 cm shown above a 220 cm sofa" (or framed outer dimensions + Arabic with Western digits).
   */
  protected readonly accessibleCaption = computed(() => {
    const l = this.layout();
    const w = formatCmValue(l.artworkWidthCm);
    const h = formatCmValue(l.artworkHeightCm);
    const ow = formatCmValue(l.outerWidthCm);
    const oh = formatCmValue(l.outerHeightCm);
    const isAr = this.language.lang() === 'ar';

    if (l.isFramed) {
      return isAr
        ? `مقاس ${w} × ${h} سم (${ow} × ${oh} سم بالإطار) معروضة فوق أريكة بعرض ${SOFA_WIDTH_CM} سم`
        : `${w} × ${h} cm (${ow} × ${oh} cm framed) shown above a ${SOFA_WIDTH_CM} cm sofa`;
    }

    return isAr
      ? `مقاس ${w} × ${h} سم معروضة فوق أريكة بعرض ${SOFA_WIDTH_CM} سم`
      : `${w} × ${h} cm shown above a ${SOFA_WIDTH_CM} cm sofa`;
  });

  protected readonly spotlightPoints = computed(() => {
    const l = this.layout();
    const center = l.wallWidthCm / 2;
    const topHalf = Math.max(12, Math.min(28, l.outerWidthCm * 0.2));
    const bottomHalf = Math.min(l.wallWidthCm * 0.46, Math.max(l.outerWidthCm * 0.85, 90));
    const bottomY = l.floorY;
    return `${center - topHalf},0 ${center + topHalf},0 ${center + bottomHalf},${bottomY} ${center - bottomHalf},${bottomY}`;
  });

  protected readonly guideFontSize = computed(() => {
    const scale = this.layout().wallWidthCm / 350;
    return Math.round(7.5 * scale * 10) / 10;
  });

  protected readonly guideStrokeWidth = computed(() => {
    const scale = this.layout().wallWidthCm / 350;
    return Math.round(0.65 * scale * 100) / 100;
  });

  protected readonly fallbackInnerRect = computed(() => {
    const c = this.layout().canvas;
    const insetX = Math.min(4, c.width * 0.08);
    const insetY = Math.min(4, c.height * 0.08);
    return {
      x: c.x + insetX,
      y: c.y + insetY,
      width: Math.max(1, c.width - insetX * 2),
      height: Math.max(1, c.height - insetY * 2),
    };
  });

  constructor() {
    effect(() => {
      this.imageUrl();
      this.imageFailed.set(false);
    });
  }

  protected onImageError(): void {
    this.imageFailed.set(true);
  }
}
