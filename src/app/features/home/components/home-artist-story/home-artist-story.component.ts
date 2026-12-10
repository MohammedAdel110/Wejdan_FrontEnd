import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ArrowRight, LucideAngularModule } from 'lucide-angular';
import { PublicStoreIntroDto } from '../../../../core/api';
import { LanguageService } from '../../../../core/i18n';
import { ParallaxDirective, RevealDirective, TextRevealDirective } from '../../../../core/motion';
import { BrandLogoComponent } from '../../../../shared/ui';

@Component({
  selector: 'app-home-artist-story',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoPipe,
    LucideAngularModule,
    RevealDirective,
    TextRevealDirective,
    ParallaxDirective,
    BrandLogoComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="artist-band" aria-labelledby="artist-story-title">
      <div class="gallery-container">
        <div class="artist-head" appReveal="fade-up">
          <span class="artist-index tabular-nums">{{ 'home.artist.index' | transloco }}</span>
          <span class="gallery-eyebrow">{{ 'home.artist.eyebrow' | transloco }}</span>
        </div>

        <hr class="gallery-hairline artist-rule" appReveal="line" />

        <div class="artist-grid">
          <!-- Narrative Column -->
          <div class="artist-story">
            <h2 id="artist-story-title" class="artist-title font-display" appTextReveal>
              {{ 'home.artist.title' | transloco }}
            </h2>

            @if (storeIntro()?.artistName; as artistName) {
              <p class="artist-name" appReveal="fade-up">{{ artistName }}</p>
            }

            <p class="artist-bio" appReveal="fade-up" [revealDelay]="0.08">
              {{ storeIntro()?.artistBio || ('home.artist.defaultBio' | transloco) }}
            </p>

            <blockquote class="artist-quote font-display" appReveal="fade-up" [revealDelay]="0.14">
              “{{ 'home.artist.ethosQuote' | transloco }}”
            </blockquote>

            <hr class="gallery-hairline" appReveal="line" />

            <div class="artist-pillars" appReveal="fade-up" [revealDelay]="0.16">
              <div class="artist-pillar">
                <h3 class="artist-pillar__title">{{ 'home.artist.pillar1Title' | transloco }}</h3>
                <p class="artist-pillar__desc">{{ 'home.artist.pillar1Desc' | transloco }}</p>
              </div>
              <div class="artist-pillar">
                <h3 class="artist-pillar__title">{{ 'home.artist.pillar2Title' | transloco }}</h3>
                <p class="artist-pillar__desc">{{ 'home.artist.pillar2Desc' | transloco }}</p>
              </div>
            </div>

            <a class="artist-cta" [routerLink]="language.link('store')" appReveal="fade-up">
              <span>{{ 'home.artist.cta' | transloco }}</span>
              <span class="icon-directional" aria-hidden="true">
                <lucide-icon [img]="ArrowIcon" [size]="16" [strokeWidth]="1.5" />
              </span>
            </a>
          </div>

          <!-- Asymmetric Framed Atelier Composition -->
          <div class="artist-visual" appReveal="curtain">
            <div class="artist-frame-outer">
              <div class="artist-frame-inner" appParallax [parallaxAmount]="4">
                <span class="artist-frame-corner artist-frame-corner--tl" aria-hidden="true"></span>
                <span class="artist-frame-corner artist-frame-corner--br" aria-hidden="true"></span>

                <span class="gallery-eyebrow artist-frame-kicker">
                  {{ 'brand.subtitle' | transloco }}
                </span>

                <app-brand-logo size="hero" />

                <span class="artist-frame-divider" aria-hidden="true"></span>

                <p class="artist-frame-caption font-display">
                  {{ storeIntro()?.storeName || ('brand.name' | transloco) }}
                </p>
                <span class="artist-frame-tag">{{ 'brand.tagline' | transloco }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .artist-band {
      background-color: var(--bg);
      padding-block: clamp(4.5rem, 9vw, 7.5rem);
      border-block-end: 1px solid var(--sand-hairline);
    }

    .artist-head {
      display: inline-flex;
      align-items: center;
      gap: var(--space-3);
      margin-block-end: var(--space-5);
    }

    .artist-index {
      font-size: 0.75rem;
      letter-spacing: 0.16em;
      color: var(--brand-ribbon-deep);
      padding-block: 0.125rem;
      padding-inline: 0.5rem;
      border: 1px solid var(--sand-strong);
    }

    .artist-rule {
      margin-block-end: clamp(2.5rem, 5vw, 4rem);
    }

    .artist-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: clamp(2.5rem, 6vw, 5rem);
      align-items: center;
    }

    .artist-story {
      display: flex;
      flex-direction: column;
      gap: var(--space-5);
    }

    .artist-title {
      font-size: clamp(2rem, 4.2vw, 3.25rem);
      line-height: 1.1;
      color: var(--ink);
    }

    .artist-name {
      margin: 0;
      font-size: 0.875rem;
      font-weight: 500;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--brand-ribbon);
    }

    :host-context([lang='ar']) .artist-name {
      letter-spacing: 0;
      text-transform: none;
      font-size: 1rem;
    }

    .artist-bio {
      margin: 0;
      max-inline-size: 54ch;
      font-size: 1rem;
      line-height: 1.82;
      color: var(--ink-muted);
    }

    .artist-quote {
      margin: 0;
      padding-inline-start: var(--space-5);
      border-inline-start: 2px solid var(--brand-ribbon);
      font-size: clamp(1.25rem, 2.2vw, 1.625rem);
      line-height: 1.4;
      font-style: italic;
      color: var(--brand-ribbon-deep);
    }

    :host-context([lang='ar']) .artist-quote {
      font-style: normal;
    }

    .artist-pillars {
      display: grid;
      grid-template-columns: 1fr;
      gap: var(--space-6);
    }

    .artist-pillar__title {
      font-family: var(--font-body);
      font-size: 0.8125rem;
      font-weight: 600;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--ink);
      margin-block-end: var(--space-1);
    }

    :host-context([lang='ar']) .artist-pillar__title {
      letter-spacing: 0;
      text-transform: none;
      font-size: 0.9375rem;
    }

    .artist-pillar__desc {
      margin: 0;
      font-size: 0.875rem;
      line-height: 1.65;
      color: var(--ink-muted);
    }

    .artist-cta {
      display: inline-flex;
      align-items: center;
      align-self: flex-start;
      gap: var(--space-2);
      margin-block-start: var(--space-2);
      padding-block-end: var(--space-1);
      color: var(--brand-ribbon-deep);
      text-decoration: none;
      font-size: 0.8125rem;
      font-weight: 500;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      border-block-end: 1px solid var(--brand-ribbon);
      transition: color var(--duration-fast) var(--ease-gallery);
    }

    :host-context([lang='ar']) .artist-cta {
      letter-spacing: 0;
      text-transform: none;
      font-size: 0.9375rem;
    }

    .artist-cta:hover {
      color: var(--brand-ribbon);
    }

    /* Framed Atelier Composition */
    .artist-frame-outer {
      padding: clamp(1rem, 2.5vw, 1.75rem);
      background-color: var(--surface);
      border: 1px solid var(--sand-strong);
      border-radius: var(--radius-xs);
    }

    .artist-frame-inner {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      gap: var(--space-4);
      min-block-size: clamp(20rem, 34vw, 27rem);
      padding: clamp(2rem, 4vw, 3.5rem);
      background: var(--artist-canvas-bg);
      border: 1px solid var(--sand-hairline);
    }

    .artist-frame-corner {
      position: absolute;
      inline-size: 1.25rem;
      block-size: 1.25rem;
      pointer-events: none;
    }

    .artist-frame-corner--tl {
      inset-block-start: var(--space-3);
      inset-inline-start: var(--space-3);
      border-block-start: 1px solid var(--brand-ribbon);
      border-inline-start: 1px solid var(--brand-ribbon);
    }

    .artist-frame-corner--br {
      inset-block-end: var(--space-3);
      inset-inline-end: var(--space-3);
      border-block-end: 1px solid var(--brand-ribbon);
      border-inline-end: 1px solid var(--brand-ribbon);
    }

    .artist-frame-kicker {
      color: var(--brand-ribbon);
    }

    .artist-frame-logo {
      inline-size: auto;
      block-size: clamp(5.25rem, 9vw, 7.25rem);
    }

    .artist-frame-divider {
      inline-size: 4rem;
      block-size: 1px;
      background-color: var(--sand-strong);
    }

    .artist-frame-caption {
      margin: 0;
      font-size: 1.5rem;
      color: var(--ink);
    }

    .artist-frame-tag {
      font-size: 0.8125rem;
      color: var(--ink-muted);
    }

    @media (min-width: 40rem) {
      .artist-pillars {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }

    @media (min-width: 64rem) {
      .artist-grid {
        grid-template-columns: 1.12fr 0.88fr;
      }
    }
  `,
})
export class HomeArtistStoryComponent {
  protected readonly language = inject(LanguageService);
  readonly storeIntro = input<PublicStoreIntroDto | null>(null);
  protected readonly ArrowIcon = ArrowRight;
}
