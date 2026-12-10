import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ArrowRight, ChevronLeft, ChevronRight, LucideAngularModule } from 'lucide-angular';
import { PublicArtworkCardDto } from '../../../../core/api';
import { LanguageService } from '../../../../core/i18n';
import { GsapContext, MotionService } from '../../../../core/motion';
import { BdiDirective, WatermarkProtectDirective } from '../../../../shared/directives';
import { MoneyPipe } from '../../../../shared/pipes';
import { BrandLogoComponent } from '../../../../shared/ui';

@Component({
  selector: 'app-home-hero',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoPipe,
    LucideAngularModule,
    MoneyPipe,
    BdiDirective,
    WatermarkProtectDirective,
    BrandLogoComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home-hero.component.html',
  styleUrl: './home-hero.component.css',
})
export class HomeHeroComponent {
  protected readonly language = inject(LanguageService);
  private readonly motion = inject(MotionService);
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly artworks = input<readonly PublicArtworkCardDto[]>([]);
  readonly loading = input(false);
  readonly hasBanner = input(false);

  protected readonly ArrowIcon = ArrowRight;
  protected readonly PrevIcon = ChevronLeft;
  protected readonly NextIcon = ChevronRight;

  protected readonly activeIndex = signal(0);
  protected readonly hovered = signal(false);
  protected readonly failedIds = signal<ReadonlySet<string>>(new Set());

  protected readonly activeArtwork = computed<PublicArtworkCardDto | null>(() => {
    const list = this.artworks();
    if (list.length === 0) {
      return null;
    }
    const idx = this.activeIndex() % list.length;
    return list[idx] ?? list[0] ?? null;
  });

  protected readonly activeImageSrc = computed(() => {
    const art = this.activeArtwork();
    if (!art || this.failedIds().has(art.id)) {
      return null;
    }
    const cover = art.coverImage;
    if (!cover) {
      return null;
    }
    const src = cover.detailUrl || cover.cardUrl || cover.thumbUrl;
    return src && src.trim().length > 0 ? src.trim() : null;
  });

  protected readonly activeSlideCounter = computed(() => {
    const total = this.artworks().length;
    if (total === 0) {
      return '';
    }
    const current = (this.activeIndex() % total) + 1;
    return `${String(current).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
  });

  protected readonly slideProgressPercent = computed(() => {
    const total = this.artworks().length;
    if (total <= 1) {
      return 100;
    }
    return (((this.activeIndex() % total) + 1) / total) * 100;
  });

  private gsapCtx: GsapContext | null = null;
  private destroyed = false;
  private slideInterval: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.gsapCtx?.revert();
      this.gsapCtx = null;
      this.clearAutoAdvance();
    });

    effect(() => {
      const count = this.artworks().length;
      if (this.activeIndex() >= count && count > 0) {
        this.activeIndex.set(0);
      }
      this.syncAutoAdvance(count);
    });

    afterNextRender(() => {
      if (!this.isBrowser || !this.motion.canAnimate()) {
        return;
      }

      void this.motion.loadGsap().then((runtime) => {
        if (!runtime || this.destroyed || !this.motion.canAnimate()) {
          return;
        }

        const root = this.hostRef.nativeElement;
        this.gsapCtx = runtime.gsap.context(() => {
          const tl = runtime.gsap.timeline({
            defaults: { ease: 'power3.out' },
          });

          tl.from('.hero-eyebrow-reveal', {
            y: 16,
            opacity: 0,
            duration: 0.75,
            clearProps: 'transform,opacity',
          })
            .from(
              '.hero-line-inner',
              {
                yPercent: 108,
                opacity: 0,
                duration: 1.15,
                stagger: 0.13,
                ease: 'expo.out',
                clearProps: 'transform,opacity',
              },
              '-=0.45',
            )
            .from(
              '.hero-hairline-reveal',
              {
                scaleX: 0,
                duration: 1.05,
                ease: 'expo.out',
                clearProps: 'transform',
              },
              '-=0.75',
            )
            .from(
              '.hero-copy-reveal',
              {
                y: 18,
                opacity: 0,
                duration: 0.85,
                stagger: 0.1,
                clearProps: 'transform,opacity',
              },
              '-=0.7',
            )
            .from(
              '.hero-stage-curtain',
              {
                clipPath: 'inset(14% 0% 0% 0%)',
                opacity: 0,
                duration: 1.3,
                ease: 'expo.out',
                clearProps: 'clipPath,opacity',
              },
              '-=1.05',
            );

          // Subtle vertical scroll parallax on the hero frame
          const stageFrame = root.querySelector('.hero-stage-parallax');
          if (stageFrame) {
            runtime.gsap.fromTo(
              stageFrame,
              { yPercent: -2 },
              {
                yPercent: 6,
                ease: 'none',
                scrollTrigger: {
                  trigger: root,
                  start: 'top top',
                  end: 'bottom top',
                  scrub: true,
                },
              },
            );
          }
        }, root);
      });
    });
  }

  protected nextSlide(): void {
    const total = this.artworks().length;
    if (total <= 1) {
      return;
    }
    this.activeIndex.update((i) => (i + 1) % total);
  }

  protected prevSlide(): void {
    const total = this.artworks().length;
    if (total <= 1) {
      return;
    }
    this.activeIndex.update((i) => (i - 1 + total) % total);
  }

  protected selectSlide(index: number): void {
    const total = this.artworks().length;
    if (index >= 0 && index < total) {
      this.activeIndex.set(index);
    }
  }

  protected markImageFailed(id: string): void {
    this.failedIds.update((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }

  protected formatDimensions(art: PublicArtworkCardDto): string {
    const w = Number.isInteger(art.widthCm) ? String(art.widthCm) : art.widthCm.toFixed(1);
    const h = Number.isInteger(art.heightCm) ? String(art.heightCm) : art.heightCm.toFixed(1);
    return `${w} × ${h} cm`;
  }

  private syncAutoAdvance(count: number): void {
    this.clearAutoAdvance();
    if (!this.isBrowser || count <= 1 || !this.motion.canAnimate()) {
      return;
    }
    this.slideInterval = setInterval(() => {
      if (!this.hovered()) {
        this.nextSlide();
      }
    }, 7000);
  }

  private clearAutoAdvance(): void {
    if (this.slideInterval !== null) {
      clearInterval(this.slideInterval);
      this.slideInterval = null;
    }
  }
}
