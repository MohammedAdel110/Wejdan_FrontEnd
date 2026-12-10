import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  CreditCard,
  LucideAngularModule,
  XCircle,
} from 'lucide-angular';
import { BdiDirective } from '../../../../../shared/directives';
import { CairoDatePipe, MoneyPipe } from '../../../../../shared/pipes';
import { UiBadgeComponent, UiButtonComponent } from '../../../../../shared/ui';
import {
  type CustomQuoteDto,
  computeRemainingPaintingBalance,
  quoteStatusKey,
  quoteStatusVariant,
} from '../../data';

function formatValidityCountdown(remainingMs: number): string {
  const totalMinutes = Math.max(0, Math.floor(remainingMs / 60_000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) {
    return `${days}d ${hours}h ${minutes}m`;
  }
  const seconds = Math.max(0, Math.floor((remainingMs % 60_000) / 1000));
  return `${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
}

/**
 * Tactile Quote Card & Revision History (`FR-COM-06`, `FR-COM-07`).
 * Prominently displays the latest quote with deposit breakdown, remaining painting balance,
 * estimated duration, artist message, live validity countdown hairline, and Approve/Reject actions
 * strictly when `canDecide` is true.
 */
@Component({
  selector: 'app-commission-quote-card',
  standalone: true,
  imports: [
    TranslocoPipe,
    LucideAngularModule,
    BdiDirective,
    CairoDatePipe,
    MoneyPipe,
    UiBadgeComponent,
    UiButtonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (latestQuote(); as latest) {
      <section class="qc-card" [class.qc-card--payable]="canDecide()">
        <div class="qc-head">
          <div class="qc-head__copy">
            <span class="gallery-eyebrow">{{ 'commissions.quote.eyebrow' | transloco }}</span>
            <h2 class="qc-title font-display">
              {{ 'commissions.quote.versionTitle' | transloco: { version: latest.version } }}
            </h2>
          </div>

          <ui-badge [variant]="quoteVariant(latest.status)" size="md" [dot]="true">
            {{ quoteKey(latest.status) | transloco }}
          </ui-badge>
        </div>

        <dl class="qc-metrics">
          <div class="qc-metric">
            <dt>{{ 'commissions.quote.totalPrice' | transloco }}</dt>
            <dd class="qc-metric__total tabular-nums">
              <bdi appBdi>{{ latest.totalPrice | money }}</bdi>
            </dd>
          </div>

          <div class="qc-metric qc-metric--highlight">
            <dt>
              {{ 'commissions.quote.depositDue' | transloco }}
              (<bdi appBdi>{{ latest.depositPercent }}%</bdi>)
            </dt>
            <dd class="qc-metric__deposit tabular-nums">
              <bdi appBdi>{{ latest.depositAmount | money }}</bdi>
            </dd>
          </div>

          <div class="qc-metric">
            <dt>{{ 'commissions.quote.remainingBalance' | transloco }}</dt>
            <dd class="tabular-nums">
              <bdi appBdi>{{ remainingBalance(latest) | money }}</bdi>
            </dd>
            <span class="qc-metric__note">{{
              'commissions.quote.plusShippingNote' | transloco
            }}</span>
          </div>

          <div class="qc-metric">
            <dt>{{ 'commissions.quote.duration' | transloco }}</dt>
            <dd class="qc-metric__duration tabular-nums">
              <lucide-icon
                [img]="CalendarIcon"
                [size]="15"
                [strokeWidth]="1.6"
                aria-hidden="true"
              />
              <span>{{
                'commissions.quote.daysValue' | transloco: { days: latest.durationDays }
              }}</span>
            </dd>
          </div>
        </dl>

        @if (latest.message) {
          <blockquote class="qc-message">
            <span class="qc-message__label">{{
              'commissions.quote.artistMessage' | transloco
            }}</span>
            <p class="qc-message__text">{{ latest.message }}</p>
          </blockquote>
        }

        <div class="qc-validity">
          <div class="qc-validity__row">
            <span class="qc-validity__label">
              <lucide-icon [img]="ClockIcon" [size]="14" [strokeWidth]="1.6" aria-hidden="true" />
              <span>{{ 'commissions.quote.validUntil' | transloco }}:</span>
              <time [attr.datetime]="latest.validUntilUtc">
                {{ latest.validUntilUtc | cairoDate: 'datetime' }}
              </time>
            </span>
            @if (countdownText(); as remaining) {
              <span class="qc-validity__countdown tabular-nums">
                <bdi appBdi>{{ remaining }}</bdi>
              </span>
            }
          </div>
          <div class="qc-validity__hairline" aria-hidden="true">
            <div class="qc-validity__bar" [style.inline-size.%]="validityPercent()"></div>
          </div>
        </div>

        @if (canDecide()) {
          <div class="qc-actions">
            <ui-button
              variant="accent"
              size="lg"
              [loading]="approving()"
              [disabled]="rejecting()"
              (pressed)="approveRequested.emit(latest)"
            >
              <lucide-icon [img]="CardIcon" [size]="16" [strokeWidth]="1.6" aria-hidden="true" />
              <span>{{ 'commissions.quote.approveAndPay' | transloco }}</span>
            </ui-button>

            <ui-button
              variant="secondary"
              size="md"
              [loading]="rejecting()"
              [disabled]="approving()"
              (pressed)="rejectRequested.emit()"
            >
              <lucide-icon [img]="RejectIcon" [size]="15" [strokeWidth]="1.6" aria-hidden="true" />
              <span>{{ 'commissions.quote.reject' | transloco }}</span>
            </ui-button>
          </div>
        }

        @if (earlierQuotes().length > 0) {
          <div class="qc-history">
            <button
              type="button"
              class="qc-history__toggle"
              [attr.aria-expanded]="historyOpen()"
              (click)="historyOpen.set(!historyOpen())"
            >
              <span>
                {{
                  'commissions.quote.previousVersions'
                    | transloco: { count: earlierQuotes().length }
                }}
              </span>
              <lucide-icon
                [img]="ChevronIcon"
                [size]="15"
                [strokeWidth]="1.6"
                [class.is-rotated]="historyOpen()"
                aria-hidden="true"
              />
            </button>

            @if (historyOpen()) {
              <ul class="qc-history__list">
                @for (oldQuote of earlierQuotes(); track oldQuote.id) {
                  <li class="qc-history__item">
                    <div class="qc-history__top">
                      <span class="qc-history__ver tabular-nums">
                        {{
                          'commissions.quote.versionShort'
                            | transloco: { version: oldQuote.version }
                        }}
                      </span>
                      <ui-badge [variant]="quoteVariant(oldQuote.status)">
                        {{ quoteKey(oldQuote.status) | transloco }}
                      </ui-badge>
                    </div>
                    <p class="qc-history__meta tabular-nums">
                      <bdi appBdi>{{ oldQuote.totalPrice | money }}</bdi>
                      <span aria-hidden="true">·</span>
                      <span>
                        {{
                          'commissions.quote.daysValue' | transloco: { days: oldQuote.durationDays }
                        }}
                      </span>
                      <span aria-hidden="true">·</span>
                      <time [attr.datetime]="oldQuote.createdAtUtc">
                        {{ oldQuote.createdAtUtc | cairoDate: 'date' }}
                      </time>
                    </p>
                  </li>
                }
              </ul>
            }
          </div>
        }
      </section>
    }
  `,
  styles: `
    .qc-card {
      display: flex;
      flex-direction: column;
      gap: var(--space-5);
      padding: var(--space-6);
      background-color: var(--surface-elevated);
      border: 1px solid var(--sand-hairline);
      border-radius: var(--radius-xs);
    }

    .qc-card--payable {
      border-color: var(--brand-ribbon-border);
      box-shadow: var(--card-shadow-hover);
    }

    .qc-head {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: var(--space-3);
    }

    .qc-head__copy {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
    }

    .qc-title {
      margin: 0;
      font-size: 1.5rem;
      color: var(--ink);
    }

    .qc-metrics {
      margin: 0;
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
      gap: var(--space-3);
    }

    .qc-metric {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
      padding: var(--space-4);
      background-color: var(--surface);
      border: 1px solid var(--sand-hairline);
      border-radius: var(--radius-xs);
    }

    .qc-metric--highlight {
      background-color: var(--brand-ribbon-soft);
      border-color: var(--brand-ribbon-border);
    }

    .qc-metric dt {
      font-size: 0.75rem;
      color: var(--ink-muted);
    }

    .qc-metric dd {
      margin: 0;
      font-size: 1.0625rem;
      font-weight: 600;
      color: var(--ink);
    }

    .qc-metric__total {
      font-family: var(--font-display);
      font-size: 1.375rem;
    }

    .qc-metric__deposit {
      color: var(--brand-ribbon-deep);
      font-size: 1.25rem;
    }

    .qc-metric__duration {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
    }

    .qc-metric__note {
      font-size: 0.75rem;
      color: var(--ink-muted);
    }

    .qc-message {
      margin: 0;
      padding: var(--space-4);
      background-color: var(--surface);
      border-inline-start: 2px solid var(--brand-ribbon);
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
    }

    .qc-message__label {
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--brand-ribbon-deep);
    }

    .qc-message__text {
      margin: 0;
      font-size: 0.875rem;
      line-height: 1.6;
      color: var(--ink);
    }

    .qc-validity {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
    }

    .qc-validity__row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
      font-size: 0.8125rem;
      color: var(--ink-muted);
    }

    .qc-validity__label {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.375rem;
    }

    .qc-validity__countdown {
      font-weight: 600;
      color: var(--brand-ribbon-deep);
    }

    .qc-validity__hairline {
      block-size: 0.25rem;
      background-color: var(--surface);
      border-radius: var(--radius-xs);
      overflow: hidden;
    }

    .qc-validity__bar {
      block-size: 100%;
      background-color: var(--brand-ribbon);
      transition: inline-size 300ms linear;
    }

    .qc-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-3);
      padding-block-start: var(--space-2);
    }

    .qc-history {
      padding-block-start: var(--space-4);
      border-block-start: 1px solid var(--sand-hairline);
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
    }

    .qc-history__toggle {
      display: inline-flex;
      align-items: center;
      justify-content: space-between;
      inline-size: 100%;
      padding: 0;
      border: 0;
      background: transparent;
      color: var(--ink-muted);
      font-family: var(--font-body);
      font-size: 0.8125rem;
      font-weight: 600;
      cursor: pointer;
    }

    .qc-history__toggle .is-rotated {
      transform: rotate(180deg);
    }

    .qc-history__list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
    }

    .qc-history__item {
      padding: var(--space-3);
      background-color: var(--surface);
      border: 1px solid var(--sand-hairline);
      border-radius: var(--radius-xs);
      opacity: 0.78;
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
    }

    .qc-history__top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
    }

    .qc-history__ver {
      font-size: 0.8125rem;
      font-weight: 600;
      color: var(--ink);
    }

    .qc-history__meta {
      margin: 0;
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      font-size: 0.75rem;
      color: var(--ink-muted);
    }
  `,
})
export class CommissionQuoteCardComponent {
  readonly quotes = input<readonly CustomQuoteDto[]>([]);
  readonly canDecide = input(false);
  readonly nowMs = input(Date.now());
  readonly approving = input(false);
  readonly rejecting = input(false);

  readonly approveRequested = output<CustomQuoteDto>();
  readonly rejectRequested = output<void>();

  protected readonly CalendarIcon = Calendar;
  protected readonly ClockIcon = Clock;
  protected readonly CardIcon = CreditCard;
  protected readonly RejectIcon = XCircle;
  protected readonly CheckIcon = CheckCircle2;
  protected readonly ChevronIcon = ChevronDown;

  protected readonly historyOpen = signal(false);

  protected readonly quoteKey = quoteStatusKey;
  protected readonly quoteVariant = quoteStatusVariant;
  protected readonly remainingBalance = computeRemainingPaintingBalance;

  protected readonly sortedQuotes = computed(() =>
    [...this.quotes()].sort((a, b) => b.version - a.version),
  );

  protected readonly latestQuote = computed(() => this.sortedQuotes()[0] ?? null);
  protected readonly earlierQuotes = computed(() => this.sortedQuotes().slice(1));

  protected readonly countdownText = computed(() => {
    const latest = this.latestQuote();
    if (!latest || !this.canDecide()) {
      return null;
    }
    const diff = Date.parse(latest.validUntilUtc) - this.nowMs();
    return diff > 0 ? formatValidityCountdown(diff) : null;
  });

  protected readonly validityPercent = computed(() => {
    const latest = this.latestQuote();
    if (!latest) {
      return 0;
    }
    const start = Date.parse(latest.createdAtUtc);
    const end = Date.parse(latest.validUntilUtc);
    const now = this.nowMs();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
      return 0;
    }
    const ratio = (end - now) / (end - start);
    return Math.max(0, Math.min(100, Math.round(ratio * 100)));
  });
}
