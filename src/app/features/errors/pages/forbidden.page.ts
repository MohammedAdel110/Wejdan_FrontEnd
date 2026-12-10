import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageService } from '../../../core/i18n';

@Component({
  selector: 'app-forbidden-page',
  standalone: true,
  imports: [RouterLink, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="error-page gallery-container" aria-labelledby="forbidden-heading">
      <div class="error-page__card">
        <span class="gallery-eyebrow error-page__code tabular-nums">
          {{ 'pages.forbidden.eyebrow' | transloco }}
        </span>
        <h1 id="forbidden-heading" class="error-page__title font-display">
          {{ 'pages.forbidden.title' | transloco }}
        </h1>
        <p class="error-page__body">
          {{ 'pages.forbidden.description' | transloco }}
        </p>

        <div class="error-page__actions">
          <a class="error-page__link error-page__link--primary" [routerLink]="lang.link()">
            {{ 'pages.forbidden.backHome' | transloco }}
          </a>
          <a
            class="error-page__link error-page__link--secondary"
            [routerLink]="lang.link('sign-in')"
          >
            {{ 'nav.signIn' | transloco }}
          </a>
        </div>
      </div>
    </section>
  `,
  styles: `
    .error-page {
      padding-block: clamp(4rem, 10vh, 7rem);
      display: flex;
      justify-content: center;
    }

    .error-page__card {
      inline-size: 100%;
      max-inline-size: 38rem;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: var(--space-4);
      padding-block: var(--space-12);
      padding-inline: clamp(1.5rem, 5vw, 3rem);
      background-color: var(--surface-elevated);
      border: 1px solid var(--sand-hairline);
      border-radius: var(--radius-xs);
    }

    .error-page__code {
      color: var(--danger);
    }

    .error-page__title {
      font-size: clamp(2rem, 4vw, 2.75rem);
      line-height: 1.2;
    }

    .error-page__body {
      margin: 0;
      max-inline-size: 30rem;
      font-size: 0.9375rem;
      line-height: 1.65;
      color: var(--ink-muted);
    }

    .error-page__actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: var(--space-3);
      margin-block-start: var(--space-3);
    }

    .error-page__link {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-block-size: 2.625rem;
      padding-inline: var(--space-5);
      border-radius: var(--radius-xs);
      font-size: 0.875rem;
      font-weight: 500;
      text-decoration: none;
      border: 1px solid transparent;
      transition:
        background-color var(--duration-fast) var(--ease-gallery),
        border-color var(--duration-fast) var(--ease-gallery);
    }

    .error-page__link--primary {
      background-color: var(--ink);
      border-color: var(--ink);
      color: var(--bg);
    }

    .error-page__link--primary:hover {
      background-color: var(--ink-hover);
    }

    .error-page__link--secondary {
      background-color: transparent;
      border-color: var(--sand-strong);
      color: var(--ink);
    }

    .error-page__link--secondary:hover {
      background-color: var(--surface);
      border-color: var(--ink);
    }
  `,
})
export class ForbiddenPageComponent {
  protected readonly lang = inject(LanguageService);
}
