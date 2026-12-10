import { DestroyRef, Directive, ElementRef, afterNextRender, inject, input } from '@angular/core';
import { GsapContext, MotionService } from './motion.service';
import { GALLERY_MOTION, RevealVariant } from './motion.tokens';

/**
 * SSR-safe architectural reveal directive using GSAP + ScrollTrigger.
 * Elements stay naturally visible on SSR and when prefers-reduced-motion is active.
 */
@Directive({
  selector: '[appReveal]',
  standalone: true,
})
export class RevealDirective {
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly motion = inject(MotionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly appReveal = input<RevealVariant | ''>('fade-up');
  readonly revealDelay = input<number>(0);
  readonly revealDuration = input<number | null>(null);
  readonly revealImmediate = input<boolean>(false);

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
        const variant: RevealVariant = this.appReveal() || 'fade-up';
        const delay = this.revealDelay();
        const immediate = this.revealImmediate();

        const scrollTrigger = immediate
          ? undefined
          : {
              trigger: el,
              start: GALLERY_MOTION.scrollTrigger.start,
              once: true,
            };

        this.gsapCtx = runtime.gsap.context(() => {
          switch (variant) {
            case 'fade':
              runtime.gsap.from(el, {
                opacity: 0,
                duration: this.revealDuration() ?? GALLERY_MOTION.duration.base,
                delay,
                ease: GALLERY_MOTION.ease.silk,
                clearProps: 'opacity',
                scrollTrigger,
              });
              break;

            case 'curtain':
              runtime.gsap.from(el, {
                clipPath: 'inset(12% 0% 0% 0%)',
                opacity: 0,
                duration: this.revealDuration() ?? GALLERY_MOTION.duration.curtain,
                delay,
                ease: GALLERY_MOTION.ease.curtain,
                clearProps: 'clipPath,opacity',
                scrollTrigger,
              });
              break;

            case 'line':
              runtime.gsap.from(el, {
                scaleX: 0,
                duration: this.revealDuration() ?? GALLERY_MOTION.duration.line,
                delay,
                ease: GALLERY_MOTION.ease.curtain,
                clearProps: 'transform',
                scrollTrigger,
              });
              break;

            case 'fade-up':
            default:
              runtime.gsap.from(el, {
                y: GALLERY_MOTION.distance.subtle,
                opacity: 0,
                duration: this.revealDuration() ?? GALLERY_MOTION.duration.base,
                delay,
                ease: GALLERY_MOTION.ease.editorial,
                clearProps: 'transform,opacity',
                scrollTrigger,
              });
              break;
          }
        }, el);
      });
    });
  }
}
