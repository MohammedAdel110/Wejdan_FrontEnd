import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/**
 * WCAG 2.2 AA Skip-to-content control using strict CSS logical positioning.
 */
@Component({
  selector: 'app-skip-link',
  standalone: true,
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="skip-link" [href]="'#' + targetId()">
      {{ 'a11y.skipToContent' | transloco }}
    </a>
  `,
  styles: [
    `
      .skip-link {
        position: fixed;
        inset-block-start: var(--space-3);
        inset-inline-start: var(--space-3);
        z-index: 100;
        padding-block: var(--space-2);
        padding-inline: var(--space-4);
        background-color: var(--brand-ribbon-deep);
        color: var(--bg);
        font-size: 0.875rem;
        font-weight: 500;
        text-decoration: none;
        transform: translateY(-200%);
        transition: transform var(--duration-fast) var(--ease-gallery);
      }

      .skip-link:focus-visible {
        transform: translateY(0);
      }
    `,
  ],
})
export class SkipLinkComponent {
  readonly targetId = input<string>('main-content');
}
