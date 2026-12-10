import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Check, Clock, LucideAngularModule, X } from 'lucide-angular';
import { OrderStatus, type OrderStatusValue } from '../../../../../core/api';
import { CairoDatePipe } from '../../../../../shared/pipes';
import { ORDER_TIMELINE_STEPS, type OrderStatusHistoryDto, orderStatusKey } from '../../data';

interface TimelineNode {
  readonly status: OrderStatusValue;
  readonly labelKey: string;
  readonly state: 'completed' | 'current' | 'upcoming' | 'cancelled';
  readonly timestamp: string | null;
}

/**
 * Architectural Order Status Progression Timeline & Audit Log (`FR-ORD-01`).
 * Displays `Pending → Confirmed → InProgress → Ready → Shipped → Delivered`
 * or a clean `Cancelled` branch plus detailed plain-text status history entries.
 */
@Component({
  selector: 'app-order-timeline',
  standalone: true,
  imports: [TranslocoPipe, LucideAngularModule, CairoDatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="ot-card" [attr.aria-label]="'orders.timeline.ariaLabel' | transloco">
      <div class="ot-head">
        <span class="gallery-eyebrow">{{ 'orders.timeline.eyebrow' | transloco }}</span>
        <h2 class="ot-title font-display">{{ 'orders.timeline.title' | transloco }}</h2>
      </div>

      <ol class="ot-stepper">
        @for (node of timelineNodes(); track node.status) {
          <li
            class="ot-step"
            [class.ot-step--completed]="node.state === 'completed'"
            [class.ot-step--current]="node.state === 'current'"
            [class.ot-step--cancelled]="node.state === 'cancelled'"
            [attr.aria-current]="
              node.state === 'current' || node.state === 'cancelled' ? 'step' : null
            "
          >
            <span class="ot-step__marker" aria-hidden="true">
              @if (node.state === 'completed') {
                <lucide-icon [img]="CheckIcon" [size]="13" [strokeWidth]="2.2" />
              } @else if (node.state === 'cancelled') {
                <lucide-icon [img]="CancelIcon" [size]="13" [strokeWidth]="2.2" />
              } @else if (node.state === 'current') {
                <span class="ot-step__pulse"></span>
              } @else {
                <span class="ot-step__dot"></span>
              }
            </span>
            <span class="ot-step__label">{{ node.labelKey | transloco }}</span>
            @if (node.timestamp) {
              <time class="ot-step__time" [attr.datetime]="node.timestamp">
                {{ node.timestamp | cairoDate: 'date' }}
              </time>
            }
          </li>
        }
      </ol>

      @if (sortedHistory().length > 0) {
        <div class="ot-history">
          <h3 class="ot-history__heading">{{ 'orders.timeline.historyTitle' | transloco }}</h3>
          <ul class="ot-history__list">
            @for (entry of sortedHistory(); track entry.id) {
              <li class="ot-history__item">
                <span class="ot-history__icon" aria-hidden="true">
                  <lucide-icon [img]="ClockIcon" [size]="14" [strokeWidth]="1.6" />
                </span>
                <div class="ot-history__body">
                  <div class="ot-history__top">
                    <span class="ot-history__status">
                      {{ statusKey(entry.toStatus) | transloco }}
                    </span>
                    <time class="ot-history__time" [attr.datetime]="entry.createdAtUtc">
                      {{ entry.createdAtUtc | cairoDate: 'datetime' }}
                    </time>
                  </div>
                  @if (entry.note) {
                    <p class="ot-history__note">{{ entry.note }}</p>
                  }
                </div>
              </li>
            }
          </ul>
        </div>
      }
    </section>
  `,
  styles: `
    .ot-card {
      display: flex;
      flex-direction: column;
      gap: var(--space-6);
      padding: var(--space-6);
      background-color: var(--surface-elevated);
      border: 1px solid var(--sand-hairline);
      border-radius: var(--radius-xs);
    }

    .ot-head {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
    }

    .ot-title {
      margin: 0;
      font-size: 1.375rem;
      color: var(--ink);
    }

    .ot-stepper {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(6.25rem, 1fr));
      gap: var(--space-3);
    }

    .ot-step {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: var(--space-1);
      padding-block-start: var(--space-3);
      border-block-start: 2px solid var(--sand-hairline);
    }

    .ot-step--completed {
      border-block-start-color: var(--brand-ribbon);
    }

    .ot-step--current {
      border-block-start-color: var(--brand-ribbon-deep);
    }

    .ot-step--cancelled {
      border-block-start-color: var(--danger);
    }

    .ot-step__marker {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      inline-size: 1.5rem;
      block-size: 1.5rem;
      border-radius: 50%;
      border: 1px solid var(--sand-strong);
      background-color: var(--bg);
      color: var(--ink-muted);
    }

    .ot-step--completed .ot-step__marker {
      background-color: var(--brand-ribbon);
      border-color: var(--brand-ribbon);
      color: var(--brand-ribbon-on);
    }

    .ot-step--current .ot-step__marker {
      background-color: var(--brand-ribbon-soft);
      border-color: var(--brand-ribbon);
      color: var(--brand-ribbon-deep);
    }

    .ot-step--cancelled .ot-step__marker {
      background-color: var(--danger);
      border-color: var(--danger);
      color: var(--danger-on);
    }

    .ot-step__pulse {
      inline-size: 0.5rem;
      block-size: 0.5rem;
      border-radius: 50%;
      background-color: var(--brand-ribbon);
    }

    .ot-step__dot {
      inline-size: 0.375rem;
      block-size: 0.375rem;
      border-radius: 50%;
      background-color: var(--sand-strong);
    }

    .ot-step__label {
      font-size: 0.8125rem;
      font-weight: 500;
      color: var(--ink-muted);
    }

    .ot-step--completed .ot-step__label,
    .ot-step--current .ot-step__label {
      color: var(--ink);
    }

    .ot-step--cancelled .ot-step__label {
      color: var(--danger);
      font-weight: 600;
    }

    .ot-step__time {
      font-size: 0.75rem;
      color: var(--ink-muted);
    }

    .ot-history {
      padding-block-start: var(--space-5);
      border-block-start: 1px solid var(--sand-hairline);
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
    }

    .ot-history__heading {
      margin: 0;
      font-size: 0.8125rem;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--ink-muted);
    }

    :host-context(html[lang='ar']) .ot-history__heading {
      letter-spacing: 0;
      text-transform: none;
    }

    .ot-history__list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
    }

    .ot-history__item {
      display: flex;
      align-items: flex-start;
      gap: var(--space-3);
    }

    .ot-history__icon {
      margin-block-start: 0.125rem;
      color: var(--ink-muted);
      flex-shrink: 0;
    }

    .ot-history__body {
      flex: 1;
      min-inline-size: 0;
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
    }

    .ot-history__top {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--space-2);
    }

    .ot-history__status {
      font-size: 0.875rem;
      font-weight: 600;
      color: var(--ink);
    }

    .ot-history__time {
      font-size: 0.75rem;
      color: var(--ink-muted);
    }

    .ot-history__note {
      margin: 0;
      font-size: 0.8125rem;
      line-height: 1.5;
      color: var(--ink-muted);
    }
  `,
})
export class OrderTimelineComponent {
  readonly status = input.required<OrderStatusValue>();
  readonly history = input<readonly OrderStatusHistoryDto[]>([]);

  protected readonly CheckIcon = Check;
  protected readonly CancelIcon = X;
  protected readonly ClockIcon = Clock;

  protected readonly statusKey = orderStatusKey;

  protected readonly sortedHistory = computed(() =>
    [...this.history()].sort((a, b) => Date.parse(b.createdAtUtc) - Date.parse(a.createdAtUtc)),
  );

  protected readonly timelineNodes = computed<readonly TimelineNode[]>(() => {
    const currentStatus = this.status();
    const entries = this.history();
    const timestampByStatus = new Map<OrderStatusValue, string>();
    for (const entry of entries) {
      if (!timestampByStatus.has(entry.toStatus)) {
        timestampByStatus.set(entry.toStatus, entry.createdAtUtc);
      }
    }

    if (currentStatus === OrderStatus.Cancelled) {
      // Show stages reached prior to cancellation, ending with Cancelled branch
      const reachedSteps = ORDER_TIMELINE_STEPS.filter(
        (step) => step === OrderStatus.Pending || timestampByStatus.has(step),
      );
      const nodes: TimelineNode[] = reachedSteps.map((step) => ({
        status: step,
        labelKey: orderStatusKey(step),
        state: 'completed',
        timestamp: timestampByStatus.get(step) ?? null,
      }));
      nodes.push({
        status: OrderStatus.Cancelled,
        labelKey: orderStatusKey(OrderStatus.Cancelled),
        state: 'cancelled',
        timestamp: timestampByStatus.get(OrderStatus.Cancelled) ?? null,
      });
      return nodes;
    }

    const activeIndex = ORDER_TIMELINE_STEPS.indexOf(currentStatus);
    return ORDER_TIMELINE_STEPS.map((step, index) => ({
      status: step,
      labelKey: orderStatusKey(step),
      state:
        index < activeIndex
          ? 'completed'
          : index === activeIndex
            ? currentStatus === OrderStatus.Delivered
              ? 'completed'
              : 'current'
            : 'upcoming',
      timestamp: timestampByStatus.get(step) ?? null,
    }));
  });
}
