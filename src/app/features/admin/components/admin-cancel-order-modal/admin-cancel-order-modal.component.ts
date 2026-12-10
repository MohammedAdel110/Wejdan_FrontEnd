import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AlertTriangle, LucideAngularModule } from 'lucide-angular';
import {
  CancelReasonCode,
  type CancelReasonCodeValue,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from '../../../../core/api';
import { MoneyPipe } from '../../../../shared/pipes';
import {
  UiButtonComponent,
  UiFieldComponent,
  UiModalComponent,
  UiTextareaComponent,
} from '../../../../shared/ui';
import { cancelReasonKey } from '../../../account/orders/data/orders.models';
import {
  AdminOrdersStore,
  BUYER_ATTRIBUTABLE_COD_REASONS,
  type OrderDetailDto,
  STORE_AND_ADMIN_CANCEL_REASONS,
  isAdminCancelReasonRequired,
  isBuyerAttributableCodReason,
} from '../../data';

/**
 * Store Admin order cancellation modal enforcing SRS Section 4.1, BR-34, and BR-41:
 * - Structured CancelReasonCode selection (grouping buyer-attributable COD failure reasons)
 * - Mandatory written reason for InProgress, Ready, and Shipped orders
 * - Paid-order RefundPending notice and Shipped manual stock-restoration notice (BR-34)
 */
@Component({
  selector: 'app-admin-cancel-order-modal',
  standalone: true,
  imports: [
    TranslocoPipe,
    LucideAngularModule,
    MoneyPipe,
    UiButtonComponent,
    UiFieldComponent,
    UiModalComponent,
    UiTextareaComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-modal
      [open]="open()"
      [eyebrow]="'admin.orders.cancelModal.eyebrow' | transloco"
      [title]="'admin.orders.cancelModal.title' | transloco: { orderNumber: order().orderNumber }"
      size="md"
      (openChange)="open.set($event)"
      (closed)="resetForm()"
    >
      <div class="acm-stack">
        @if (hasCollectedPayment()) {
          <div class="acm-alert acm-alert--warning" role="status">
            <lucide-icon [img]="AlertIcon" [size]="16" aria-hidden="true" />
            <p>
              {{
                'admin.orders.cancelModal.paidWarning'
                  | transloco: { amountPaid: (order().amountPaid | money) }
              }}
            </p>
          </div>
        }

        @if (isShipped()) {
          <div class="acm-alert acm-alert--danger" role="status">
            <lucide-icon [img]="AlertIcon" [size]="16" aria-hidden="true" />
            <p>{{ 'admin.orders.cancelModal.shippedStockNotice' | transloco }}</p>
          </div>
        }

        <ui-field
          [label]="'admin.orders.cancelModal.reasonCodeLabel' | transloco"
          [required]="true"
          [hint]="showCodFlagHint() ? ('admin.orders.cancelModal.codFlagHint' | transloco) : null"
        >
          <select
            class="acm-select"
            [value]="selectedReasonCode()"
            (change)="onReasonCodeChange($event)"
          >
            <optgroup [label]="'admin.orders.cancelModal.buyerCodGroup' | transloco">
              @for (code of buyerCodReasons; track code) {
                <option [value]="code" [selected]="code === selectedReasonCode()">
                  {{ reasonLabelKey(code) | transloco }}
                </option>
              }
            </optgroup>
            <optgroup [label]="'admin.orders.cancelModal.storeOtherGroup' | transloco">
              @for (code of storeAdminReasons; track code) {
                <option [value]="code" [selected]="code === selectedReasonCode()">
                  {{ reasonLabelKey(code) | transloco }}
                </option>
              }
            </optgroup>
          </select>
        </ui-field>

        <ui-field
          [label]="
            (noteRequired()
              ? 'admin.orders.cancelModal.noteLabelRequired'
              : 'admin.orders.cancelModal.noteLabel'
            ) | transloco
          "
          [required]="noteRequired()"
          [error]="errorMessage()"
        >
          <ui-textarea
            [rows]="3"
            [maxlength]="1000"
            [showCount]="true"
            [placeholder]="'admin.orders.cancelModal.notePlaceholder' | transloco"
            [value]="note()"
            (valueChange)="note.set($event)"
          />
        </ui-field>
      </div>

      <ng-container uiModalFooter>
        <ui-button variant="secondary" size="sm" (pressed)="close()">
          {{ 'common.cancel' | transloco }}
        </ui-button>
        <ui-button variant="danger" size="sm" [loading]="store.cancelling()" (pressed)="submit()">
          {{ 'admin.orders.cancelModal.confirmCta' | transloco }}
        </ui-button>
      </ng-container>
    </ui-modal>
  `,
  styles: `
    .acm-stack {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
    }

    .acm-alert {
      display: flex;
      align-items: flex-start;
      gap: var(--space-2);
      padding: var(--space-3);
      border-radius: var(--radius-xs);
      border: 1px solid var(--sand-hairline);
      font-size: 0.8125rem;
      line-height: 1.5;
    }

    .acm-alert p {
      margin: 0;
    }

    .acm-alert--warning {
      background-color: var(--warning-soft);
      border-color: var(--warning-border);
      color: var(--warning);
    }

    .acm-alert--danger {
      background-color: var(--danger-soft);
      border-color: var(--danger-border);
      color: var(--danger);
    }

    .acm-select {
      inline-size: 100%;
      min-block-size: 2.75rem;
      padding-block: var(--space-2);
      padding-inline: var(--space-3);
      background-color: var(--surface-elevated);
      border: 1px solid var(--sand-strong);
      border-radius: var(--radius-xs);
      color: var(--ink);
      font-family: var(--font-body);
      font-size: 0.9375rem;
      cursor: pointer;
    }

    .acm-select:focus-visible {
      border-color: var(--brand-ribbon);
      outline: 2px solid var(--brand-ribbon-ring);
      outline-offset: 1px;
    }
  `,
})
export class AdminCancelOrderModalComponent {
  protected readonly store = inject(AdminOrdersStore);
  private readonly transloco = inject(TranslocoService);

  protected readonly AlertIcon = AlertTriangle;
  protected readonly buyerCodReasons = BUYER_ATTRIBUTABLE_COD_REASONS;
  protected readonly storeAdminReasons = STORE_AND_ADMIN_CANCEL_REASONS;

  readonly open = model(false);
  readonly order = input.required<OrderDetailDto>();
  readonly cancelled = output<void>();

  protected readonly selectedReasonCode = signal<CancelReasonCodeValue>(
    CancelReasonCode.AdminCancelled,
  );
  protected readonly note = signal('');
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly noteRequired = computed(() =>
    isAdminCancelReasonRequired(this.order().status),
  );

  protected readonly isShipped = computed(() => this.order().status === OrderStatus.Shipped);

  protected readonly hasCollectedPayment = computed(() => {
    const o = this.order();
    return (
      o.amountPaid > 0 ||
      o.paymentStatus === PaymentStatus.Paid ||
      o.paymentStatus === PaymentStatus.PartiallyPaid
    );
  });

  protected readonly showCodFlagHint = computed(
    () =>
      this.order().paymentMethod === PaymentMethod.Cod &&
      isBuyerAttributableCodReason(this.selectedReasonCode()),
  );

  constructor() {
    effect(() => {
      if (this.open()) {
        this.resetForm();
      }
    });
  }

  protected reasonLabelKey(code: CancelReasonCodeValue): string {
    return cancelReasonKey(code) ?? 'orders.cancelReasons.adminCancelled';
  }

  protected onReasonCodeChange(event: Event): void {
    const val = Number((event.target as HTMLSelectElement).value) as CancelReasonCodeValue;
    if (Number.isFinite(val)) {
      this.selectedReasonCode.set(val);
    }
  }

  protected close(): void {
    this.open.set(false);
    this.resetForm();
  }

  protected resetForm(): void {
    const defaultCode =
      this.order().paymentMethod === PaymentMethod.Cod &&
      this.order().status === OrderStatus.Shipped
        ? CancelReasonCode.RefusedOnDelivery
        : CancelReasonCode.AdminCancelled;
    this.selectedReasonCode.set(defaultCode);
    this.note.set('');
    this.errorMessage.set(null);
  }

  protected async submit(): Promise<void> {
    const trimmed = this.note().trim();
    if (this.noteRequired() && trimmed.length === 0) {
      this.errorMessage.set(this.transloco.translate('admin.orders.cancelModal.noteRequiredError'));
      return;
    }

    this.errorMessage.set(null);
    const result = await this.store.cancelOrder(this.order().id, {
      reasonCode: this.selectedReasonCode(),
      reason: trimmed.length > 0 ? trimmed : null,
    });

    if (result.ok) {
      this.open.set(false);
      this.cancelled.emit();
    } else if (result.errorMessage) {
      this.errorMessage.set(result.errorMessage);
    }
  }
}
