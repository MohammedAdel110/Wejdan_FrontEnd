import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ArrowRight, LucideAngularModule } from 'lucide-angular';
import { PublicCategoryDto } from '../../../../core/api';
import { LanguageService } from '../../../../core/i18n';
import { RevealDirective } from '../../../../core/motion';

@Component({
  selector: 'app-home-categories',
  standalone: true,
  imports: [RouterLink, TranslocoPipe, LucideAngularModule, RevealDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="cat-band" aria-labelledby="categories-band-title">
      <div class="gallery-container">
        <header class="cat-head" appReveal="fade-up">
          <div class="cat-head__meta">
            <span class="cat-index tabular-nums">{{ 'home.categories.index' | transloco }}</span>
            <span class="gallery-eyebrow">{{ 'home.categories.eyebrow' | transloco }}</span>
          </div>

          <div class="cat-head__row">
            <div>
              <h2 id="categories-band-title" class="cat-title font-display">
                {{ 'home.categories.title' | transloco }}
              </h2>
              <p class="cat-subtitle">{{ 'home.categories.subtitle' | transloco }}</p>
            </div>

            <a class="cat-all-link" [routerLink]="language.link('store')">
              <span>{{ 'home.categories.allWorks' | transloco }}</span>
              <span class="icon-directional" aria-hidden="true">
                <lucide-icon [img]="ArrowIcon" [size]="16" [strokeWidth]="1.5" />
              </span>
            </a>
          </div>
        </header>

        @if (categories().length > 0) {
          <ul class="cat-list">
            @for (cat of categories(); track cat.id; let idx = $index) {
              <li class="cat-item" appReveal="fade-up" [revealDelay]="idx * 0.05">
                <a
                  class="cat-row"
                  [routerLink]="language.link('store')"
                  [queryParams]="{ category: cat.slug }"
                >
                  <span class="cat-row__num tabular-nums">{{ formatIndex(idx) }}</span>
                  <div class="cat-row__main">
                    <span class="cat-row__name font-display">{{ cat.name }}</span>
                    @if (cat.description) {
                      <span class="cat-row__desc">{{ cat.description }}</span>
                    }
                  </div>
                  <span class="cat-row__action">
                    <span>{{ 'home.categories.explore' | transloco }}</span>
                    <span class="icon-directional" aria-hidden="true">
                      <lucide-icon [img]="ArrowIcon" [size]="16" [strokeWidth]="1.5" />
                    </span>
                  </span>
                </a>
              </li>
            }
          </ul>
        }
      </div>
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .cat-band {
      background-color: var(--bg);
      padding-block: clamp(4.5rem, 8vw, 7rem);
    }

    .cat-head {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
      margin-block-end: var(--space-10);
    }

    .cat-head__meta {
      display: inline-flex;
      align-items: center;
      gap: var(--space-3);
    }

    .cat-index {
      font-size: 0.75rem;
      letter-spacing: 0.16em;
      color: var(--brand-ribbon-deep);
      padding-block: 0.125rem;
      padding-inline: 0.5rem;
      border: 1px solid var(--sand-strong);
    }

    .cat-head__row {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: var(--space-6);
    }

    .cat-title {
      font-size: clamp(2rem, 4.2vw, 3.25rem);
      line-height: 1.08;
      color: var(--ink);
    }

    .cat-subtitle {
      margin-block: var(--space-2) 0;
      color: var(--ink-muted);
      font-size: 0.9375rem;
    }

    .cat-all-link {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      padding-block-end: 2px;
      color: var(--brand-ribbon-deep);
      text-decoration: none;
      font-size: 0.8125rem;
      font-weight: 500;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      border-block-end: 1px solid var(--sand-strong);
      transition:
        color var(--duration-fast) var(--ease-gallery),
        border-color var(--duration-fast) var(--ease-gallery);
    }

    :host-context([lang='ar']) .cat-all-link {
      letter-spacing: 0;
      text-transform: none;
      font-size: 0.9375rem;
    }

    .cat-all-link:hover {
      color: var(--brand-ribbon);
      border-block-end-color: var(--brand-ribbon);
    }

    .cat-list {
      list-style: none;
      margin: 0;
      padding: 0;
      border-block-start: 1px solid var(--sand-hairline);
    }

    .cat-row {
      position: relative;
      display: grid;
      grid-template-columns: auto 1fr auto;
      align-items: center;
      gap: var(--space-5);
      padding-block: clamp(1.375rem, 2.8vw, 2rem);
      padding-inline: var(--space-2);
      text-decoration: none;
      color: var(--ink);
      border-block-end: 1px solid var(--sand-hairline);
      transition: background-color var(--duration-base) var(--ease-gallery);
    }

    .cat-row::after {
      content: '';
      position: absolute;
      inset-block-end: -1px;
      inset-inline: 0;
      block-size: 1.5px;
      background-color: var(--brand-ribbon);
      transform: scaleX(0);
      transform-origin: center;
      transition: transform var(--duration-slow) var(--ease-gallery);
    }

    .cat-row:hover {
      background-color: var(--surface);
    }

    .cat-row:hover::after {
      transform: scaleX(1);
    }

    .cat-row__num {
      font-size: 0.75rem;
      letter-spacing: 0.14em;
      color: var(--ink-muted);
    }

    .cat-row__main {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
      min-inline-size: 0;
    }

    .cat-row__name {
      font-size: clamp(1.5rem, 3vw, 2.375rem);
      line-height: 1.15;
      color: var(--ink);
      transition: color var(--duration-fast) var(--ease-gallery);
    }

    .cat-row:hover .cat-row__name {
      color: var(--brand-ribbon-deep);
    }

    .cat-row__desc {
      font-size: 0.875rem;
      color: var(--ink-muted);
      max-inline-size: 54ch;
    }

    .cat-row__action {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      font-size: 0.8125rem;
      font-weight: 500;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--ink-muted);
      transition: color var(--duration-fast) var(--ease-gallery);
    }

    :host-context([lang='ar']) .cat-row__action {
      letter-spacing: 0;
      text-transform: none;
    }

    .cat-row:hover .cat-row__action {
      color: var(--brand-ribbon);
    }

    @media (max-width: 39.99rem) {
      .cat-row__action span:first-child {
        display: none;
      }
    }
  `,
})
export class HomeCategoriesComponent {
  protected readonly language = inject(LanguageService);
  readonly categories = input<readonly PublicCategoryDto[]>([]);
  protected readonly ArrowIcon = ArrowRight;

  protected formatIndex(index: number): string {
    return String(index + 1).padStart(2, '0');
  }
}
