import { DestroyRef, Directive, ElementRef, afterNextRender, inject, input } from '@angular/core';
import { GsapContext, MotionService } from './motion.service';

/**
 * Subtle museum-grade vertical parallax scrubbed via ScrollTrigger.
 * Strictly GPU-composited (`yPercent`), SSR-safe, and disabled under reduced motion.
 */
@Directive({
  selector: '[appParallax]',
  standalone: true,
})
export class ParallaxDirective {
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly motion = inject(MotionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly parallaxAmount = input<number>(6);

  private gsapCtx: GsapContext | null = null;
  private destroyed = false;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.gsapCtx?.revert();
      this.gsapCtx = null;
    });

    afterNextRender(() => {
      if (!this.motion.canAnimate()) {
        return;
      }

      void this.motion.loadGsap().then((runtime) => {
        if (!runtime || this.destroyed || !this.motion.canAnimate()) {
          return;
        }

        const el = this.elementRef.nativeElement;
        const shift = this.parallaxAmount();

        this.gsapCtx = runtime.gsap.context(() => {
          runtime.gsap.fromTo(
            el,
            { yPercent: -shift },
            {
              yPercent: shift,
              ease: 'none',
              scrollTrigger: {
                trigger: el,
                start: 'top bottom',
                end: 'bottom top',
                scrub: true,
              },
            },
          );
        }, el);
      });
    });
  }
}
