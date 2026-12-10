import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Check, Copy, LucideAngularModule } from 'lucide-angular';
import { PromoScope, PublicPromotedCodeDto } from '../../../../core/api';
import { RevealDirective } from '../../../../core/motion';
import { BdiDirective } from '../../../../shared/directives';
import { CairoDatePipe, MoneyPipe } from '../../../../shared/pipes';

@Component({
  selector: 'app-home-promo-band',
  standalone: true,
  imports: [
    TranslocoPipe,
    LucideAngularModule,
    CairoDatePipe,
    MoneyPipe,
    BdiDirective,
    RevealDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (codes().length > 0) {
      <section class="promo-band" aria-labelledby="promo-band-title">
        <div class="gallery-container">
          <div class="promo-band__head" appReveal="fade-up">
            <span class="gallery-eyebrow">{{ 'home.promo.eyebrow' | transloco }}</span>
            <h2 id="promo-band-title" class="promo-band__title font-display">
              {{ 'home.promo.title' | transloco }}
            </h2>
          </div>

          <div class="promo-grid">
            @for (promo of codes(); track promo.code) {
              <article class="promo-card" appReveal="fade-up">
                <div class="promo-card__accent" aria-hidden="true"></div>

                <div class="promo-card__body">
                  <span class="promo-card__scope">
                    {{ scopeKey(promo.scope) | transloco }}
                  </span>
                  <h3 class="promo-card__desc font-display">{{ promo.description }}</h3>

                  <div class="promo-card__meta">
                    @if (promo.minOrderValue && promo.minOrderValue > 0) {
                      <span class="tabular-nums">
                        {{
                          'home.promo.minOrder'
                            | transloco: { amount: (promo.minOrderValue | money) }
                        }}
                      </span>
                      <span aria-hidden="true">·</span>
                    }
                    <span class="tabular-nums">
                      {{
                        'home.promo.validUntil'
                          | transloco: { date: (promo.endsAtUtc | cairoDate: 'date') }
                      }}
                    </span>
                  </div>
                </div>

                <div class="promo-card__action">
                  <div class="promo-card__code-box">
                    <bdi appBdi class="promo-card__code tabular-nums">{{ promo.code }}</bdi>
                  </div>

                  <button
                    type="button"
                    class="promo-card__copy-btn"
                    [class.is-copied]="copiedCode() === promo.code"
                    (click)="copyRequested.emit(promo.code)"
                  >
                    <lucide-icon
                      [img]="copiedCode() === promo.code ? CheckIcon : CopyIcon"
                      [size]="15"
                      [strokeWidth]="1.6"
                      aria-hidden="true"
                    />
                    <span>
                      {{
                        copiedCode() === promo.code
                          ? ('home.promo.copied' | transloco)
                          : ('home.promo.copy' | transloco)
                      }}
                    </span>
                  </button>
                </div>
              </article>
            }
          </div>
        </div>
      </section>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .promo-band {
      background-color: var(--surface);
      border-block-end: 1px solid var(--sand-hairline);
      padding-block: clamp(3rem, 6vw, 4.5rem);
    }

    .promo-band__head {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      margin-block-end: var(--space-8);
    }

    .promo-band__title {
      font-size: clamp(1.75rem, 3vw, 2.375rem);
      color: var(--ink);
    }

    .promo-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: var(--space-5);
    }

    .promo-card {
      position: relative;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: var(--space-5);
      padding-block: var(--space-6);
      padding-inline: var(--space-6);
      background-color: var(--surface-elevated);
      border: 1px solid var(--sand-strong);
      border-radius: var(--radius-xs);
    }

    .promo-card__accent {
      position: absolute;
      inset-block: 0;
      inset-inline-start: 0;
      inline-size: 3px;
      background-color: var(--brand-ribbon-deep);
    }

    .promo-card__body {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
    }

    .promo-card__scope {
      font-size: 0.6875rem;
      font-weight: 500;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--brand-ribbon);
    }

    :host-context([lang='ar']) .promo-card__scope {
      letter-spacing: 0;
      text-transform: none;
      font-size: 0.75rem;
    }

    .promo-card__desc {
      font-size: clamp(1.375rem, 2.2vw, 1.75rem);
      color: var(--ink);
    }

    .promo-card__meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
      font-size: 0.8125rem;
      color: var(--ink-muted);
    }

    .promo-card__action {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-3);
    }

    .promo-card__code-box {
      padding-block: var(--space-2);
      padding-inline: var(--space-4);
      background-color: var(--bg);
      border: 1px dashed var(--brand-ribbon-border);
      border-radius: var(--radius-xs);
    }

    .promo-card__code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 0.9375rem;
      font-weight: 600;
      letter-spacing: 0.12em;
      color: var(--brand-ribbon-deep);
    }

    .promo-card__copy-btn {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      min-block-size: 2.5rem;
      padding-block: var(--space-2);
      padding-inline: var(--space-4);
      background-color: var(--brand-ribbon);
      border: 1px solid var(--brand-ribbon);
      border-radius: var(--radius-xs);
      color: var(--brand-ribbon-on);
      font-family: var(--font-body);
      font-size: 0.8125rem;
      font-weight: 500;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      cursor: pointer;
      transition:
        background-color var(--duration-fast) var(--ease-gallery),
        border-color var(--duration-fast) var(--ease-gallery),
        color var(--duration-fast) var(--ease-gallery);
    }

    :host-context([lang='ar']) .promo-card__copy-btn {
      letter-spacing: 0;
      text-transform: none;
    }

    .promo-card__copy-btn:hover {
      background-color: var(--brand-ribbon-deep);
      border-color: var(--brand-ribbon-deep);
      color: var(--brand-ribbon-on);
    }

    .promo-card__copy-btn.is-copied {
      background-color: var(--success);
      border-color: var(--success);
      color: var(--brand-ribbon-on);
    }

    @media (min-width: 48rem) {
      .promo-card {
        flex-direction: row;
        align-items: center;
      }
    }
  `,
})
export class HomePromoBandComponent {
  readonly codes = input<readonly PublicPromotedCodeDto[]>([]);
  readonly copiedCode = input<string | null>(null);
  readonly copyRequested = output<string>();

  protected readonly CopyIcon = Copy;
  protected readonly CheckIcon = Check;

  protected scopeKey(scope: number): string {
    if (scope === PromoScope.Categories) {
      return 'home.promo.scopeCategories';
    }
    if (scope === PromoScope.Artwork) {
      return 'home.promo.scopeArtwork';
    }
    return 'home.promo.scopeGlobal';
  }
}
