import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AlertTriangle, ArrowRight, LucideAngularModule, ShieldCheck } from 'lucide-angular';
import { PaymentMethod, PaymentMethodValue } from '../../../../core/api';
import { LanguageService } from '../../../../core/i18n';
import { BdiDirective, WatermarkProtectDirective } from '../../../../shared/directives';
import { MoneyPipe } from '../../../../shared/pipes';
import { UiButtonComponent } from '../../../../shared/ui';
import { CheckoutQuoteDto, EnrichedCheckoutLine } from '../../data';
import { PromoCodeBoxComponent } from '../promo-code-box/promo-code-box.component';

/**
 * Sticky server-quoted Order Summary column for `/:lang/checkout`.
 */
@Component({
  selector: 'app-checkout-summary',
  standalone: true,
  imports: [
    TranslocoPipe,
    LucideAngularModule,
    BdiDirective,
    WatermarkProtectDirective,
    MoneyPipe,
    UiButtonComponent,
    PromoCodeBoxComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="summary-card">
      <div class="summary-card__head">
        <h2 class="summary-card__title font-display">
          {{ 'checkout.summary.title' | transloco }}
        </h2>
        @if (loadingQuote()) {
          <span class="summary-card__updating">
            {{ 'checkout.summary.recalculating' | transloco }}
          </span>
        }
      </div>

      <hr class="gallery-hairline" />

      <ul class="summary-lines">
        @for (line of lines(); track $index) {
          <li class="summary-line">
            <div class="summary-line__thumb">
              @if (line.coverThumbUrl) {
                <img
                  class="summary-line__img no-rtl-flip"
                  [src]="line.coverThumbUrl"
                  [alt]="getLineTitle(line)"
                  loading="lazy"
                  appWatermarkProtect
                />
              }
            </div>
            <div class="summary-line__info">
              <p class="summary-line__title">{{ getLineTitle(line) }}</p>
              <p class="summary-line__meta">
                @if (getLineVariantLabel(line); as vLabel) {
                  <span>{{ vLabel }}</span>
                  <span aria-hidden="true">·</span>
                }
                <span>
                  {{
                    line.isFramed
                      ? ('artwork.configurator.framed' | transloco)
                      : ('artwork.configurator.unframed' | transloco)
                  }}
                </span>
                <span aria-hidden="true">·</span>
                <span class="tabular-nums">
                  {{ 'checkout.summary.qtyShort' | transloco: { qty: line.quantity } }}
                </span>
              </p>
            </div>
            <p class="summary-line__price tabular-nums">
              <bdi appBdi>{{ line.lineSubtotal | money }}</bdi>
            </p>
          </li>
        }
      </ul>

      <hr class="gallery-hairline" />

      <app-promo-code-box
        inputId="checkout-promo-input"
        [appliedCode]="quote()?.promo?.applied ? quote()!.promo!.code : null"
        [discountAmount]="quote()?.promo?.discountAmount ?? 0"
        [loading]="applyingPromo()"
        [disabled]="deliveryDisabled()"
        [errorMessage]="promoErrorMessage()"
        (applyCode)="applyPromo.emit($event)"
        (removeCode)="removePromo.emit()"
      />

      <hr class="gallery-hairline" />

      @if (quote(); as q) {
        <dl class="summary-totals" aria-live="polite">
          <div class="summary-totals__row">
            <dt>{{ 'cart.summary.subtotal' | transloco }}</dt>
            <dd class="tabular-nums">
              <bdi appBdi>{{ q.subtotal | money }}</bdi>
            </dd>
          </div>

          @if (q.discountAmount > 0) {
            <div class="summary-totals__row summary-totals__row--discount">
              <dt>
                {{ 'cart.summary.discount' | transloco }}
                @if (q.promo?.code; as code) {
                  (<bdi dir="ltr">{{ code }}</bdi
                  >)
                }
              </dt>
              <dd class="tabular-nums">
                −<bdi appBdi>{{ q.discountAmount | money }}</bdi>
              </dd>
            </div>
          }

          <div class="summary-totals__row">
            <dt>
              <span>{{
                'checkout.summary.shippingTo' | transloco: { gov: getGovernorateName(q) }
              }}</span>
              <span class="summary-totals__sub">
                {{ 'checkout.address.estimatedDays' | transloco: { days: q.estimatedDays } }}
              </span>
            </dt>
            <dd class="tabular-nums">
              <bdi appBdi>{{ q.shippingFee | money }}</bdi>
            </dd>
          </div>

          <hr class="gallery-hairline" />

          <div class="summary-totals__row summary-totals__row--total">
            <dt>{{ 'checkout.summary.total' | transloco }}</dt>
            <dd class="tabular-nums">
              <bdi appBdi>{{ q.total | money }}</bdi>
            </dd>
          </div>
        </dl>
      }

      @if (placeOrderError(); as placeErr) {
        <div class="summary-error" role="alert" aria-live="assertive">
          <lucide-icon [img]="AlertIcon" [size]="16" [strokeWidth]="1.6" aria-hidden="true" />
          <p>{{ placeErr }}</p>
        </div>
      }

      <ui-button
        variant="primary"
        size="lg"
        [fullWidth]="true"
        [loading]="placingOrder()"
        [disabled]="!canPlaceOrder()"
        (pressed)="placeOrder.emit()"
      >
        {{
          paymentMethod() === PaymentMethod.Cod
            ? ('checkout.cta.placeCodOrder' | transloco)
            : ('checkout.cta.proceedToPaymob' | transloco)
        }}
        <span uiButtonEnd class="icon-directional" aria-hidden="true">
          <lucide-icon [img]="ArrowIcon" [size]="16" [strokeWidth]="1.6" />
        </span>
      </ui-button>

      <div class="summary-trust">
        <lucide-icon [img]="ShieldIcon" [size]="15" [strokeWidth]="1.5" aria-hidden="true" />
        <p>
          {{
            paymentMethod() === PaymentMethod.Cod
              ? ('checkout.summary.codReservationNote' | transloco)
              : ('checkout.summary.onlineReservationNote' | transloco)
          }}
        </p>
      </div>
    </div>
  `,
  styles: `
    .summary-card {
      display: flex;
      flex-direction: column;
      gap: var(--space-5);
      padding: clamp(1.25rem, 2.5vw, 1.75rem);
      background: var(--surface-elevated);
      border: 1px solid var(--sand-hairline);
      border-radius: var(--radius-xs);
    }

    .summary-card__head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--space-2);
    }

    .summary-card__title {
      margin: 0;
      font-size: 1.5rem;
      line-height: 1.2;
    }

    .summary-card__updating {
      font-size: 0.75rem;
      color: var(--brand-ribbon);
    }

    .summary-lines {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
    }

    .summary-line {
      display: grid;
      grid-template-columns: 3.25rem minmax(0, 1fr) auto;
      gap: var(--space-3);
      align-items: center;
    }

    .summary-line__thumb {
      inline-size: 3.25rem;
      aspect-ratio: 4 / 5;
      border: 1px solid var(--sand-hairline);
      border-radius: var(--radius-xs);
      overflow: hidden;
      background: var(--card-linen-bg);
    }

    .summary-line__img {
      display: block;
      inline-size: 100%;
      block-size: 100%;
      object-fit: cover;
    }

    .summary-line__info {
      min-inline-size: 0;
    }

    .summary-line__title {
      margin: 0;
      font-size: 0.875rem;
      font-weight: 500;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .summary-line__meta {
      margin: 0.125rem 0 0;
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-1);
      font-size: 0.75rem;
      color: var(--ink-muted);
    }

    .summary-line__price {
      margin: 0;
      font-size: 0.875rem;
      font-weight: 500;
      white-space: nowrap;
    }

    .summary-totals {
      margin: 0;
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
    }

    .summary-totals__row {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--space-3);
      font-size: 0.9375rem;
    }

    .summary-totals__row dt {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
      color: var(--ink-muted);
    }

    .summary-totals__sub {
      font-size: 0.75rem;
      opacity: 0.85;
    }

    .summary-totals__row dd {
      margin: 0;
      font-weight: 500;
      white-space: nowrap;
    }

    .summary-totals__row--discount dt,
    .summary-totals__row--discount dd {
      color: var(--success);
    }

    .summary-totals__row--total dt {
      color: var(--ink);
      font-weight: 600;
      font-size: 1rem;
    }

    .summary-totals__row--total dd {
      font-weight: 600;
      font-size: 1.25rem;
    }

    .summary-error {
      display: flex;
      align-items: flex-start;
      gap: var(--space-2);
      padding: var(--space-3);
      border-radius: var(--radius-xs);
      border: 1px solid var(--danger-border);
      background: var(--danger-soft);
      color: var(--danger);
      font-size: 0.8125rem;
    }

    .summary-error p {
      margin: 0;
      color: var(--ink);
    }

    .summary-trust {
      display: flex;
      align-items: flex-start;
      gap: var(--space-2);
      font-size: 0.75rem;
      line-height: 1.5;
      color: var(--ink-muted);
    }

    .summary-trust p {
      margin: 0;
    }
  `,
})
export class CheckoutSummaryComponent {
  private readonly language = inject(LanguageService);

  readonly quote = input<CheckoutQuoteDto | null>(null);
  readonly lines = input<readonly EnrichedCheckoutLine[]>([]);
  readonly paymentMethod = input<PaymentMethodValue>(PaymentMethod.Online);
  readonly loadingQuote = input(false);
  readonly applyingPromo = input(false);
  readonly deliveryDisabled = input(false);
  readonly promoErrorMessage = input<string | null>(null);
  readonly placeOrderError = input<string | null>(null);
  readonly placingOrder = input(false);
  readonly canPlaceOrder = input(false);

  readonly applyPromo = output<string>();
  readonly removePromo = output<void>();
  readonly placeOrder = output<void>();

  protected readonly PaymentMethod = PaymentMethod;
  protected readonly AlertIcon = AlertTriangle;
  protected readonly ArrowIcon = ArrowRight;
  protected readonly ShieldIcon = ShieldCheck;

  protected getLineTitle(line: EnrichedCheckoutLine): string {
    return this.language.isRtl() ? line.titleAr || line.titleEn : line.titleEn || line.titleAr;
  }

  protected getLineVariantLabel(line: EnrichedCheckoutLine): string | null {
    return this.language.isRtl()
      ? line.variantLabelAr || line.variantLabelEn
      : line.variantLabelEn || line.variantLabelAr;
  }

  protected getGovernorateName(quote: CheckoutQuoteDto): string {
    return this.language.isRtl()
      ? quote.governorateNameAr || quote.governorateNameEn
      : quote.governorateNameEn || quote.governorateNameAr;
  }
}
