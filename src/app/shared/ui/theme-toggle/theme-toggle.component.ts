import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ThemeService } from '../../../core/theme';

/**
 * Museum-grade accessible Night / Light Mode toggle button.
 * Renders crisp architectural Moon / Sun iconography with subtle rotation transition.
 */
@Component({
  selector: 'app-theme-toggle',
  standalone: true,
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      class="theme-toggle"
      [class.theme-toggle--labeled]="showLabel()"
      [attr.aria-pressed]="theme.isDark()"
      [attr.aria-label]="
        theme.isDark() ? ('a11y.switchToLight' | transloco) : ('a11y.switchToDark' | transloco)
      "
      [attr.title]="
        theme.isDark() ? ('a11y.switchToLight' | transloco) : ('a11y.switchToDark' | transloco)
      "
      (click)="theme.toggle()"
    >
      <span class="theme-toggle__icon" [class.is-dark]="theme.isDark()" aria-hidden="true">
        @if (theme.isDark()) {
          <svg
            viewBox="0 0 24 24"
            width="17"
            height="17"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2" />
            <path d="M12 20v2" />
            <path d="m4.93 4.93 1.41 1.41" />
            <path d="m17.66 17.66 1.41 1.41" />
            <path d="M2 12h2" />
            <path d="M20 12h2" />
            <path d="m6.34 17.66-1.41 1.41" />
            <path d="m19.07 4.93-1.41 1.41" />
          </svg>
        } @else {
          <svg
            viewBox="0 0 24 24"
            width="17"
            height="17"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
          </svg>
        }
      </span>
      @if (showLabel()) {
        <span class="theme-toggle__label">
          {{ theme.isDark() ? ('theme.light' | transloco) : ('theme.dark' | transloco) }}
        </span>
      }
    </button>
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
    }

    .theme-toggle {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: var(--space-2);
      inline-size: 2.25rem;
      block-size: 2.25rem;
      padding: 0;
      border: 1px solid var(--sand-hairline);
      border-radius: var(--radius-xs);
      background: transparent;
      color: var(--ink);
      font-family: var(--font-body);
      font-size: 0.8125rem;
      font-weight: 500;
      cursor: pointer;
      transition:
        color var(--duration-fast) var(--ease-gallery),
        border-color var(--duration-fast) var(--ease-gallery),
        background-color var(--duration-fast) var(--ease-gallery);
    }

    .theme-toggle--labeled {
      inline-size: auto;
      padding-inline: var(--space-3);
    }

    .theme-toggle:hover {
      color: var(--brand-ribbon);
      border-color: var(--brand-ribbon-border);
      background-color: var(--brand-ribbon-soft);
    }

    .theme-toggle__icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      transition: transform var(--duration-base) var(--ease-gallery);
    }

    .theme-toggle:hover .theme-toggle__icon {
      transform: rotate(-14deg);
    }

    .theme-toggle:hover .theme-toggle__icon.is-dark {
      transform: rotate(22deg);
    }
  `,
})
export class ThemeToggleComponent {
  protected readonly theme = inject(ThemeService);
  readonly showLabel = input(false);
}
