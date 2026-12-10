import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import type gsapType from 'gsap';
import type { ScrollTrigger as ScrollTriggerType } from 'gsap/ScrollTrigger';
import type LenisType from 'lenis';

export interface GsapRuntime {
  gsap: typeof gsapType;
  ScrollTrigger: typeof ScrollTriggerType;
}

export type GsapContext = ReturnType<typeof gsapType.context>;

/**
 * SSR- and Zoneless-safe GSAP + ScrollTrigger + Lenis coordinator.
 * - Lazily loads GSAP, ScrollTrigger, and Lenis ONLY in the browser.
 * - Reactively observes `prefers-reduced-motion: reduce`.
 * - Provides scoped `gsap.context()` helpers so components/directives
 *   can reliably revert every tween and ScrollTrigger on destroy.
 */
@Injectable({ providedIn: 'root' })
export class MotionService {
  private readonly platformId = inject(PLATFORM_ID);
  readonly isBrowser = isPlatformBrowser(this.platformId);

  private readonly _prefersReducedMotion = signal<boolean>(false);
  readonly prefersReducedMotion = this._prefersReducedMotion.asReadonly();

  private gsapPromise: Promise<GsapRuntime> | null = null;
  private lenisInstance: LenisType | null = null;
  private lenisTickerCallback: ((time: number) => void) | null = null;
  private smoothScrollOwners = 0;

  constructor() {
    if (this.isBrowser && typeof window.matchMedia === 'function') {
      const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      this._prefersReducedMotion.set(mediaQuery.matches);

      const handleChange = (event: MediaQueryListEvent) => {
        this._prefersReducedMotion.set(event.matches);
        if (event.matches) {
          this.teardownLenis();
        } else if (this.smoothScrollOwners > 0) {
          void this.initLenis();
        }
      };

      mediaQuery.addEventListener('change', handleChange);
    }
  }

  /**
   * Returns true when animations should execute (browser + motion allowed).
   */
  canAnimate(): boolean {
    return this.isBrowser && !this._prefersReducedMotion();
  }

  /**
   * Lazily imports and registers GSAP + ScrollTrigger once on the browser.
   */
  loadGsap(): Promise<GsapRuntime | null> {
    if (!this.isBrowser) {
      return Promise.resolve(null);
    }

    if (!this.gsapPromise) {
      this.gsapPromise = Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(
        ([gsapModule, scrollTriggerModule]) => {
          const gsap = gsapModule.gsap ?? gsapModule.default;
          const ScrollTrigger = scrollTriggerModule.ScrollTrigger;
          gsap.registerPlugin(ScrollTrigger);
          return { gsap, ScrollTrigger };
        },
      );
    }

    return this.gsapPromise;
  }

  /**
   * Enables subtle Lenis editorial smooth scrolling for storefront routes.
   * Returns a release function to call inside DestroyRef.onDestroy().
   */
  acquireSmoothScroll(): () => void {
    if (!this.isBrowser) {
      return () => undefined;
    }

    this.smoothScrollOwners += 1;
    if (this.smoothScrollOwners === 1 && !this._prefersReducedMotion()) {
      void this.initLenis();
    }

    let released = false;
    return () => {
      if (released) {
        return;
      }
      released = true;
      this.smoothScrollOwners = Math.max(0, this.smoothScrollOwners - 1);
      if (this.smoothScrollOwners === 0) {
        this.teardownLenis();
      }
    };
  }

  /**
   * Refreshes ScrollTrigger geometry (e.g., after direction/language toggle).
   */
  refreshScrollTriggers(): void {
    if (!this.isBrowser) {
      return;
    }
    void this.loadGsap().then((runtime) => {
      runtime?.ScrollTrigger.refresh();
    });
  }

  private async initLenis(): Promise<void> {
    if (!this.isBrowser || this.lenisInstance || this._prefersReducedMotion()) {
      return;
    }

    const [runtime, lenisModule] = await Promise.all([this.loadGsap(), import('lenis')]);
    if (!runtime || this.smoothScrollOwners === 0 || this._prefersReducedMotion()) {
      return;
    }

    const Lenis = lenisModule.default;
    const lenis = new Lenis({
      duration: 1.05,
      easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      touchMultiplier: 1.5,
    });

    lenis.on('scroll', () => {
      runtime.ScrollTrigger.update();
    });

    const tickerFn = (time: number) => {
      lenis.raf(time * 1000);
    };

    runtime.gsap.ticker.add(tickerFn);
    runtime.gsap.ticker.lagSmoothing(0);

    this.lenisInstance = lenis;
    this.lenisTickerCallback = tickerFn;
  }

  private teardownLenis(): void {
    const lenis = this.lenisInstance;
    const tickerFn = this.lenisTickerCallback;
    this.lenisInstance = null;
    this.lenisTickerCallback = null;

    if (tickerFn && this.gsapPromise) {
      void this.gsapPromise.then((runtime) => {
        runtime.gsap.ticker.remove(tickerFn);
      });
    }

    lenis?.destroy();
  }
}
