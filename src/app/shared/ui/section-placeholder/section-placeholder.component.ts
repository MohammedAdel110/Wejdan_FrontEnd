import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ArrowRight, LucideAngularModule } from 'lucide-angular';
import { LanguageService } from '../../../core/i18n';
import { RevealDirective } from '../../../core/motion';

/**
 * Clean museum-styled placeholder for routes scheduled in Phases F2–F5.
 * Keeps every layout shell navigable during Phase F1 verification.
 */
@Component({
  selector: 'app-section-placeholder',
  standalone: true,
  imports: [RouterLink, TranslocoPipe, LucideAngularModule, RevealDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="placeholder-panel" appReveal="fade-up" [revealImmediate]="true">
      <p class="gallery-eyebrow">{{ 'placeholder.comingSoonEyebrow' | transloco }}</p>
      <h1 class="placeholder-title">{{ titleKey() | transloco }}</h1>
      <hr class="gallery-hairline placeholder-rule" />
      <p class="placeholder-copy">{{ 'placeholder.comingSoonBody' | transloco }}</p>
      <a class="placeholder-link" [routerLink]="language.link()">
        <span>{{ 'placeholder.backHome' | transloco }}</span>
        <lucide-icon
          [img]="ArrowRightIcon"
          [size]="16"
          class="icon-directional"
          aria-hidden="true"
        />
      </a>
    </section>
  `,
  styles: [
    `
      .placeholder-panel {
        max-inline-size: 42rem;
        margin-block: var(--space-12);
        padding-block: var(--space-10);
        padding-inline: var(--space-8);
        background-color: var(--surface);
        border: 1px solid var(--sand-hairline);
      }

      .placeholder-title {
        margin-block-start: var(--space-3);
        font-size: clamp(1.75rem, 3.2vw, 2.5rem);
        line-height: 1.15;
      }

      .placeholder-rule {
        margin-block: var(--space-6);
      }

      .placeholder-copy {
        margin: 0;
        color: var(--ink-muted);
        font-size: 0.9375rem;
        line-height: 1.7;
      }

      .placeholder-link {
        margin-block-start: var(--space-6);
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
        color: var(--brand-ribbon-deep);
        text-decoration: none;
        font-size: 0.875rem;
        font-weight: 500;
        border-block-end: 1px solid var(--brand-ribbon-border);
        padding-block-end: var(--space-1);
        transition:
          color var(--duration-fast) var(--ease-gallery),
          border-color var(--duration-fast) var(--ease-gallery);
      }

      .placeholder-link:hover {
        color: var(--brand-ribbon);
        border-color: var(--brand-ribbon);
      }
    `,
  ],
})
export class SectionPlaceholderComponent {
  protected readonly language = inject(LanguageService);
  protected readonly ArrowRightIcon = ArrowRight;

  readonly titleKey = input<string>('nav.gallery');
}
