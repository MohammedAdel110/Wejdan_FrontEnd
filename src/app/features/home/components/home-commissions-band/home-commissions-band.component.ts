import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  afterNextRender,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ArrowRight, LucideAngularModule } from 'lucide-angular';
import { LanguageService } from '../../../../core/i18n';
import { GsapContext, MotionService } from '../../../../core/motion';

@Component({
  selector: 'app-home-commissions-band',
  standalone: true,
  imports: [RouterLink, TranslocoPipe, LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="comm-band" aria-labelledby="commissions-band-title">
      <div class="comm-band__atmosphere" aria-hidden="true"></div>

      <div class="gallery-container comm-band__inner">
        <header class="comm-head">
          <div class="comm-head__meta">
            <span class="comm-index tabular-nums">{{ 'home.commissions.index' | transloco }}</span>
            <span class="comm-eyebrow">{{ 'home.commissions.eyebrow' | transloco }}</span>
          </div>

          <div class="comm-head__row">
            <div class="comm-head__copy">
              <h2 id="commissions-band-title" class="comm-title font-display">
                {{ 'home.commissions.title' | transloco }}
              </h2>
              <p class="comm-subtitle">{{ 'home.commissions.subtitle' | transloco }}</p>
            </div>

            <a class="comm-cta" [routerLink]="language.link('commission', 'new')">
              <span>{{ 'home.commissions.cta' | transloco }}</span>
              <span class="icon-directional" aria-hidden="true">
                <lucide-icon [img]="ArrowIcon" [size]="16" [strokeWidth]="1.6" />
              </span>
            </a>
          </div>
        </header>

        <hr class="comm-hairline" />

        <ol class="comm-steps">
          @for (step of steps; track step.numKey) {
            <li class="comm-step">
              <span class="comm-step__num font-display tabular-nums">
                {{ step.numKey | transloco }}
              </span>
              <h3 class="comm-step__title font-display">{{ step.titleKey | transloco }}</h3>
              <p class="comm-step__desc">{{ step.descKey | transloco }}</p>
            </li>
          }
        </ol>
      </div>
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .comm-band {
      position: relative;
      background-color: var(--atelier-band-bg);
      color: #f2ede4;
      padding-block: clamp(4.5rem, 9vw, 7.5rem);
      border-block-end: 1px solid rgba(140, 194, 211, 0.18);
      overflow: clip;
    }

    .comm-band__atmosphere {
      position: absolute;
      inset: 0;
      pointer-events: none;
      background:
        radial-gradient(ellipse 60% 45% at 15% 10%, rgba(12, 101, 144, 0.34) 0%, transparent 72%),
        radial-gradient(ellipse 45% 40% at 88% 92%, rgba(140, 194, 211, 0.12) 0%, transparent 68%);
    }

    .comm-band__inner {
      position: relative;
      z-index: 1;
    }

    .comm-head {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
    }

    .comm-head__meta {
      display: inline-flex;
      align-items: center;
      gap: var(--space-3);
    }

    .comm-index {
      font-size: 0.75rem;
      letter-spacing: 0.16em;
      color: var(--sand);
      padding-block: 0.125rem;
      padding-inline: 0.5rem;
      border: 1px solid rgba(201, 183, 156, 0.38);
    }

    .comm-eyebrow {
      font-size: 0.75rem;
      font-weight: 500;
      letter-spacing: 0.18em;
      text-transform: uppercase;
      color: var(--brand-ribbon-mist);
    }

    :host-context([lang='ar']) .comm-eyebrow {
      letter-spacing: 0;
      text-transform: none;
      font-size: 0.875rem;
    }

    .comm-head__row {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: var(--space-6);
    }

    .comm-head__copy {
      max-inline-size: 40rem;
    }

    .comm-title {
      font-size: clamp(2rem, 4.4vw, 3.5rem);
      line-height: 1.08;
      color: #faf8f4;
    }

    .comm-subtitle {
      margin-block: var(--space-3) 0;
      font-size: 0.9375rem;
      line-height: 1.75;
      color: rgba(250, 248, 244, 0.78);
    }

    .comm-cta {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      min-block-size: 3.125rem;
      padding-block: var(--space-3);
      padding-inline: var(--space-6);
      background-color: #f2ede4;
      border: 1px solid #f2ede4;
      border-radius: var(--radius-xs);
      color: #07233b;
      text-decoration: none;
      font-size: 0.8125rem;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      transition:
        background-color var(--duration-fast) var(--ease-gallery),
        border-color var(--duration-fast) var(--ease-gallery);
    }

    :host-context([lang='ar']) .comm-cta {
      letter-spacing: 0;
      text-transform: none;
      font-size: 0.9375rem;
    }

    .comm-cta:hover {
      background-color: var(--brand-ribbon-mist);
      border-color: var(--brand-ribbon-mist);
    }

    .comm-hairline {
      display: block;
      inline-size: 100%;
      block-size: 1px;
      border: 0;
      margin-block: var(--space-8) var(--space-10);
      background-color: rgba(140, 194, 211, 0.25);
    }

    .comm-steps {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      grid-template-columns: 1fr;
      gap: var(--space-8);
    }

    .comm-step {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
      padding-block: var(--space-6);
      padding-inline: var(--space-6);
      background-color: rgba(250, 248, 244, 0.045);
      border: 1px solid rgba(140, 194, 211, 0.2);
      border-radius: var(--radius-xs);
    }

    .comm-step__num {
      font-size: 2.25rem;
      line-height: 1;
      color: var(--sand);
    }

    .comm-step__title {
      font-size: 1.5rem;
      line-height: 1.25;
      color: #faf8f4;
    }

    .comm-step__desc {
      margin: 0;
      font-size: 0.875rem;
      line-height: 1.75;
      color: rgba(250, 248, 244, 0.78);
    }

    @media (min-width: 64rem) {
      .comm-steps {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
    }
  `,
})
export class HomeCommissionsBandComponent {
  protected readonly language = inject(LanguageService);
  private readonly motion = inject(MotionService);
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  protected readonly ArrowIcon = ArrowRight;

  protected readonly steps = [
    {
      numKey: 'home.commissions.step1Num',
      titleKey: 'home.commissions.step1Title',
      descKey: 'home.commissions.step1Desc',
    },
    {
      numKey: 'home.commissions.step2Num',
      titleKey: 'home.commissions.step2Title',
      descKey: 'home.commissions.step2Desc',
    },
    {
      numKey: 'home.commissions.step3Num',
      titleKey: 'home.commissions.step3Title',
      descKey: 'home.commissions.step3Desc',
    },
  ] as const;

  private gsapCtx: GsapContext | null = null;
  private destroyed = false;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.gsapCtx?.revert();
      this.gsapCtx = null;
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
          runtime.gsap.from('.comm-step', {
            y: 28,
            opacity: 0,
            duration: 0.92,
            stagger: 0.14,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: root.querySelector('.comm-steps'),
              start: 'top 84%',
              once: true,
            },
          });
        }, root);
      });
    });
  }
}
