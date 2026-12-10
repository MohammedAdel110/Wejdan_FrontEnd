import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { BdiDirective } from '../../../../shared/directives';
import { CairoDatePipe, MoneyPipe } from '../../../../shared/pipes';
import {
  UiBadgeComponent,
  UiButtonComponent,
  UiInputComponent,
  UiModalComponent,
  UiSkeletonComponent,
} from '../../../../shared/ui';
import { orderStatusKey, orderStatusVariant } from '../../../account/orders/data/orders.models';
import { type CustomerDetailDto, customerStatusKey, customerStatusVariant } from '../../data';

/**
 * Inspects a customer's complete governance record: COD/order history,
 * manual flag creation, and resolving open flags.
 */
@Component({
  selector: 'app-super-customer-detail-modal',
  standalone: true,
  imports: [
    TranslocoPipe,
    BdiDirective,
    CairoDatePipe,
    MoneyPipe,
    UiBadgeComponent,
    UiButtonComponent,
    UiInputComponent,
    UiModalComponent,
    UiSkeletonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-modal
      [open]="open()"
      [eyebrow]="'super.customers.detailModal.eyebrow' | transloco"
      [title]="'super.customers.detailModal.title' | transloco"
      size="lg"
      (openChange)="!$event && dismissed.emit()"
    >
      @if (loading() && !detail()) {
        <div class="cd-skeleton">
          <ui-skeleton variant="text" width="55%" />
          <ui-skeleton variant="text" width="80%" />
          <ui-skeleton variant="rect" height="6rem" />
        </div>
      } @else if (detail(); as d) {
        <div class="cd-body">
          <div class="cd-profile-card">
            <div class="cd-profile-card__main">
              <strong class="cd-profile-card__name">{{ d.fullName }}</strong>
              <span class="cd-profile-card__meta">
                <bdi appBdi>{{ d.email }}</bdi>
                @if (d.phone) {
                  · <bdi appBdi>{{ d.phone }}</bdi>
                }
              </span>
              <span class="cd-profile-card__meta tabular-nums">
                {{
                  'super.customers.detailModal.ordersStats'
                    | transloco: { total: d.totalOrdersCount, open: d.openOrdersCount }
                }}
              </span>
            </div>
            <div class="cd-profile-card__badges">
              <ui-badge [variant]="customerStatusVariant(d.status)" [dot]="true">
                {{ customerStatusKey(d.status) | transloco }}
              </ui-badge>
              @if (d.codBlocked) {
                <ui-badge variant="danger">
                  {{ 'super.customers.badges.codBlocked' | transloco }}
                </ui-badge>
              }
            </div>
          </div>

          <!-- Flags Section -->
          <section class="cd-section">
            <h3 class="cd-section__title">
              {{ 'super.customers.detailModal.flagsTitle' | transloco }}
            </h3>

            <div class="cd-inline-form">
              <ui-input
                [value]="newFlagReason()"
                [placeholder]="'super.customers.detailModal.newFlagPlaceholder' | transloco"
                (valueChange)="newFlagReason.set($event)"
              />
              <ui-button
                variant="secondary"
                size="sm"
                [loading]="mutating()"
                [disabled]="!newFlagReason().trim()"
                (pressed)="submitNewFlag()"
              >
                {{ 'super.customers.actions.addFlag' | transloco }}
              </ui-button>
            </div>

            @if (d.flags.length === 0) {
              <p class="cd-empty">{{ 'super.customers.detailModal.noFlags' | transloco }}</p>
            } @else {
              <ul class="cd-list">
                @for (flag of d.flags; track flag.id) {
                  <li class="cd-flag-item">
                    <div class="cd-flag-item__head">
                      <ui-badge [variant]="flag.resolvedAtUtc ? 'success' : 'warning'">
                        {{
                          (flag.resolvedAtUtc
                            ? 'super.customers.detailModal.resolvedFlagBadge'
                            : 'super.customers.detailModal.openFlagBadge'
                          ) | transloco
                        }}
                      </ui-badge>
                      <span class="cd-muted tabular-nums">
                        <bdi appBdi>{{ flag.createdAtUtc | cairoDate: 'datetime' }}</bdi>
                      </span>
                    </div>
                    <p class="cd-flag-item__reason">{{ flag.reason }}</p>
                    @if (flag.resolution) {
                      <p class="cd-flag-item__resolution">{{ flag.resolution }}</p>
                    } @else {
                      <div class="cd-inline-form">
                        <ui-input
                          [value]="resolutionNoteFor(flag.id)"
                          [placeholder]="
                            'super.customers.detailModal.resolutionPlaceholder' | transloco
                          "
                          (valueChange)="setResolutionNote(flag.id, $event)"
                        />
                        <ui-button
                          variant="primary"
                          size="sm"
                          [loading]="mutating()"
                          [disabled]="!resolutionNoteFor(flag.id).trim()"
                          (pressed)="submitResolve(flag.id)"
                        >
                          {{ 'super.customers.actions.resolveFlag' | transloco }}
                        </ui-button>
                      </div>
                    }
                  </li>
                }
              </ul>
            }
          </section>

          <!-- Order History -->
          @if (d.orders.length > 0) {
            <section class="cd-section">
              <h3 class="cd-section__title">
                {{ 'super.customers.detailModal.recentOrdersTitle' | transloco }}
              </h3>
              <ul class="cd-list">
                @for (order of d.orders.slice(0, 8); track order.id) {
                  <li class="cd-order-row">
                    <div>
                      <strong class="cd-order-num"
                        ><bdi appBdi>{{ order.orderNumber }}</bdi></strong
                      >
                      <span class="cd-muted tabular-nums">
                        · <bdi appBdi>{{ order.createdAtUtc | cairoDate: 'date' }}</bdi>
                      </span>
                    </div>
                    <div class="cd-order-row__end">
                      <span class="tabular-nums">
                        <bdi appBdi>{{ order.total | money }}</bdi>
                      </span>
                      <ui-badge [variant]="orderStatusVariant(order.status)">
                        {{ orderStatusKey(order.status) | transloco }}
                      </ui-badge>
                    </div>
                  </li>
                }
              </ul>
            </section>
          }
        </div>
      }

      <div uiModalFooter>
        <ui-button variant="secondary" (pressed)="dismissed.emit()">
          {{ 'super.common.close' | transloco }}
        </ui-button>
      </div>
    </ui-modal>
  `,
  styles: `
    .cd-skeleton,
    .cd-body {
      display: flex;
      flex-direction: column;
      gap: var(--space-5);
    }

    .cd-profile-card {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: var(--space-3);
      padding: var(--space-4);
      background-color: var(--surface);
      border: 1px solid var(--sand-hairline);
      border-radius: var(--radius-xs);
    }

    .cd-profile-card__main {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }

    .cd-profile-card__name {
      font-size: 1rem;
      color: var(--ink);
    }

    .cd-profile-card__meta {
      font-size: 0.8125rem;
      color: var(--ink-muted);
    }

    .cd-profile-card__badges {
      display: inline-flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }

    .cd-section {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
    }

    .cd-section__title {
      margin: 0;
      font-family: var(--font-body);
      font-size: 0.875rem;
      font-weight: 600;
      color: var(--ink);
    }

    .cd-inline-form {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
    }

    .cd-inline-form ui-input {
      flex: 1 1 14rem;
    }

    .cd-empty,
    .cd-muted {
      margin: 0;
      font-size: 0.8125rem;
      color: var(--ink-muted);
    }

    .cd-list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
    }

    .cd-flag-item {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      padding: var(--space-3);
      background-color: var(--surface);
      border: 1px solid var(--sand-hairline);
      border-radius: var(--radius-xs);
    }

    .cd-flag-item__head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
    }

    .cd-flag-item__reason {
      margin: 0;
      font-size: 0.875rem;
      color: var(--ink);
    }

    .cd-flag-item__resolution {
      margin: 0;
      font-size: 0.8125rem;
      color: var(--success);
    }

    .cd-order-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
      padding-block: var(--space-2);
      padding-inline: var(--space-3);
      background-color: var(--surface);
      border: 1px solid var(--sand-hairline);
      border-radius: var(--radius-xs);
      font-size: 0.8125rem;
    }

    .cd-order-num {
      color: var(--brand-ribbon-deep);
    }

    .cd-order-row__end {
      display: inline-flex;
      align-items: center;
      gap: var(--space-3);
    }
  `,
})
export class SuperCustomerDetailModalComponent {
  readonly open = input(false);
  readonly loading = input(false);
  readonly mutating = input(false);
  readonly detail = input<CustomerDetailDto | null>(null);

  readonly flagAdded = output<string>();
  readonly flagResolved = output<{ readonly flagId: string; readonly resolution: string }>();
  readonly dismissed = output<void>();

  protected readonly customerStatusKey = customerStatusKey;
  protected readonly customerStatusVariant = customerStatusVariant;
  protected readonly orderStatusKey = orderStatusKey;
  protected readonly orderStatusVariant = orderStatusVariant;

  protected readonly newFlagReason = signal('');
  protected readonly resolutionNotes = signal<Record<string, string | undefined>>({});

  protected resolutionNoteFor(flagId: string): string {
    return this.resolutionNotes()[flagId] ?? '';
  }

  protected setResolutionNote(flagId: string, value: string): void {
    this.resolutionNotes.update((map) => ({ ...map, [flagId]: value }));
  }

  protected submitNewFlag(): void {
    const trimmed = this.newFlagReason().trim();
    if (!trimmed) {
      return;
    }
    this.flagAdded.emit(trimmed);
    this.newFlagReason.set('');
  }

  protected submitResolve(flagId: string): void {
    const note = (this.resolutionNotes()[flagId] ?? '').trim();
    if (!note) {
      return;
    }
    this.flagResolved.emit({ flagId, resolution: note });
  }
}
