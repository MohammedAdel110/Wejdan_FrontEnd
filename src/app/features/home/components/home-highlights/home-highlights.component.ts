import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  effect,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ArrowRight, LucideAngularModule } from 'lucide-angular';
import { PublicArtworkCardDto } from '../../../../core/api';
import { LanguageService } from '../../../../core/i18n';
import { GsapContext, MotionService } from '../../../../core/motion';
import { ArtworkCardComponent } from '../../../catalog/components/artwork-card/artwork-card.component';

@Component({
  selector: 'app-home-highlights',
  standalone: true,
  imports: [RouterLink, TranslocoPipe, LucideAngularModule, ArtworkCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home-highlights.component.html',
  styleUrl: './home-highlights.component.css',
})
export class HomeHighlightsComponent {
  protected readonly language = inject(LanguageService);
  private readonly motion = inject(MotionService);
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly artworks = input<readonly PublicArtworkCardDto[]>([]);
  readonly loading = input(false);

  protected readonly ArrowIcon = ArrowRight;
  protected readonly skeletonSlots = [1, 2, 3] as const;

  private gsapCtx: GsapContext | null = null;
  private destroyed = false;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.gsapCtx?.revert();
      this.gsapCtx = null;
    });

    effect(() => {
      const items = this.artworks();
      const isLoading = this.loading();
      if (!this.isBrowser || isLoading || items.length === 0 || !this.motion.canAnimate()) {
        return;
      }

      queueMicrotask(() => this.runScrollChoreography());
    });
  }

  protected formatIndex(index: number): string {
    return String(index + 1).padStart(2, '0');
  }

  private runScrollChoreography(): void {
    if (this.destroyed || !this.motion.canAnimate()) {
      return;
    }

    void this.motion.loadGsap().then((runtime) => {
      if (!runtime || this.destroyed || !this.motion.canAnimate()) {
        return;
      }

      this.gsapCtx?.revert();
      const root = this.hostRef.nativeElement;

      this.gsapCtx = runtime.gsap.context(() => {
        const cards = root.querySelectorAll('.hl-card-item');
        if (cards.length > 0) {
          runtime.gsap.from(cards, {
            y: 34,
            opacity: 0,
            duration: 1.0,
            stagger: 0.14,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: root.querySelector('.hl-grid'),
              start: 'top 84%',
              once: true,
            },
          });
        }

        // Subtle vertical parallax offset on alternating desktop columns
        const mm = runtime.gsap.matchMedia();
        mm.add('(min-width: 64rem)', () => {
          const offsetCards = root.querySelectorAll('.hl-card-item--offset');
          offsetCards.forEach((el) => {
            runtime.gsap.fromTo(
              el,
              { y: 24 },
              {
                y: -18,
                ease: 'none',
                scrollTrigger: {
                  trigger: root.querySelector('.hl-grid'),
                  start: 'top bottom',
                  end: 'bottom top',
                  scrub: true,
                },
              },
            );
          });
        });
      }, root);
    });
  }
}
