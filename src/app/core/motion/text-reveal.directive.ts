import { DestroyRef, Directive, ElementRef, afterNextRender, inject, input } from '@angular/core';
import { GsapContext, MotionService } from './motion.service';
import { GALLERY_MOTION } from './motion.tokens';

/**
 * Editorial headline reveal directive (SSR-safe, RTL-safe for connected Arabic script).
 * Avoids splitting Arabic characters/ligatures by animating the semantic text block
 * with a clean vertical settle and soft clip mask.
 */
@Directive({
  selector: '[appTextReveal]',
  standalone: true,
})
export class TextRevealDirective {
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly motion = inject(MotionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly textRevealDelay = input<number>(0.08);
  readonly textRevealImmediate = input<boolean>(false);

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
        const immediate = this.textRevealImmediate();

        this.gsapCtx = runtime.gsap.context(() => {
          runtime.gsap.from(el, {
            y: GALLERY_MOTION.distance.editorial,
            opacity: 0,
            duration: GALLERY_MOTION.duration.editorial,
            delay: this.textRevealDelay(),
            ease: GALLERY_MOTION.ease.editorial,
            clearProps: 'transform,opacity',
            scrollTrigger: immediate
              ? undefined
              : {
                  trigger: el,
                  start: GALLERY_MOTION.scrollTrigger.start,
                  once: true,
                },
          });
        }, el);
      });
    });
  }
}
