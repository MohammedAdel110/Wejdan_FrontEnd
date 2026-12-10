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
import { MoneyPipe } from '../../../../shared/pipes';
import {
  UiButtonComponent,
  UiFieldComponent,
  UiInputComponent,
  UiModalComponent,
  UiTextareaComponent,
} from '../../../../shared/ui';
import { AdminOrdersStore, type OrderDetailDto } from '../../data';

/**
 * Store Admin Manual Refund Recording modal (`SRS Section 4.2` & `POST /api/v1/admin/orders/{id}/refund-record`).
 */
@Component({
  selector: 'app-admin-refund-modal',
  standalone: true,
  imports: [
    TranslocoPipe,
    MoneyPipe,
    UiButtonComponent,
    UiFieldComponent,
    UiInputComponent,
    UiModalComponent,
    UiTextareaComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-modal
      [open]="open()"
      [eyebrow]="'admin.orders.refundModal.eyebrow' | transloco"
      [title]="'admin.orders.refundModal.title' | transloco: { orderNumber: order().orderNumber }"
      size="sm"
      (openChange)="open.set($event)"
      (closed)="resetForm()"
    >
      <div class="arm-stack">
        <p class="arm-subtitle">{{ 'admin.orders.refundModal.subtitle' | transloco }}</p>

        <ui-field
          [label]="'admin.orders.refundModal.amountLabel' | transloco"
          [required]="true"
          [hint]="
            'admin.orders.refundModal.amountHint' | transloco: { max: (maxRefundable() | money) }
          "
          [error]="amountError()"
        >
          <ui-input
            type="number"
            inputmode="decimal"
            dir="ltr"
            [value]="amountText()"
            (valueChange)="amountText.set($event)"
          />
        </ui-field>

        <ui-field
          [label]="'admin.orders.refundModal.referenceLabel' | transloco"
          [required]="true"
          [error]="referenceError()"
        >
          <ui-input
            type="text"
            dir="ltr"
            [maxlength]="100"
            [placeholder]="'admin.orders.refundModal.referencePlaceholder' | transloco"
            [value]="gatewayReference()"
            (valueChange)="gatewayReference.set($event)"
          />
        </ui-field>

        <ui-field [label]="'admin.orders.refundModal.noteLabel' | transloco">
          <ui-textarea
            [rows]="3"
            [maxlength]="1000"
            [showCount]="true"
            [placeholder]="'admin.orders.refundModal.notePlaceholder' | transloco"
            [value]="note()"
            (valueChange)="note.set($event)"
          />
        </ui-field>

        @if (serverError(); as err) {
          <p class="arm-error" role="alert">{{ err }}</p>
        }
      </div>

      <ng-container uiModalFooter>
        <ui-button variant="secondary" size="sm" (pressed)="close()">
          {{ 'common.cancel' | transloco }}
        </ui-button>
        <ui-button
          variant="accent"
          size="sm"
          [loading]="store.recordingRefund()"
          (pressed)="submit()"
        >
          {{ 'admin.orders.refundModal.confirmCta' | transloco }}
        </ui-button>
      </ng-container>
    </ui-modal>
  `,
  styles: `
    .arm-stack {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
    }

    .arm-subtitle {
      margin: 0;
      font-size: 0.875rem;
      line-height: 1.55;
      color: var(--ink-muted);
    }

    .arm-error {
      margin: 0;
      padding: var(--space-3);
      background-color: var(--danger-soft);
      border: 1px solid var(--danger-border);
      border-radius: var(--radius-xs);
      color: var(--danger);
      font-size: 0.8125rem;
    }
  `,
})
export class AdminRefundModalComponent {
  protected readonly store = inject(AdminOrdersStore);
  private readonly transloco = inject(TranslocoService);

  readonly open = model(false);
  readonly order = input.required<OrderDetailDto>();
  readonly refunded = output<void>();

  protected readonly amountText = signal('');
  protected readonly gatewayReference = signal('');
  protected readonly note = signal('');
  protected readonly amountError = signal<string | null>(null);
  protected readonly referenceError = signal<string | null>(null);
  protected readonly serverError = signal<string | null>(null);

  protected readonly maxRefundable = computed(() =>
    this.order().amountPaid > 0 ? this.order().amountPaid : this.order().total,
  );

  constructor() {
    effect(() => {
      if (this.open()) {
        this.resetForm();
      }
    });
  }

  protected close(): void {
    this.open.set(false);
    this.resetForm();
  }

  protected resetForm(): void {
    const suggested = this.maxRefundable();
    this.amountText.set(suggested > 0 ? String(suggested) : '');
    this.gatewayReference.set('');
    this.note.set('');
    this.amountError.set(null);
    this.referenceError.set(null);
    this.serverError.set(null);
  }

  protected async submit(): Promise<void> {
    this.amountError.set(null);
    this.referenceError.set(null);
    this.serverError.set(null);

    const amount = Number(this.amountText());
    const max = this.maxRefundable();
    if (!Number.isFinite(amount) || amount <= 0 || (this.order().amountPaid > 0 && amount > max)) {
      this.amountError.set(
        this.transloco.translate('admin.orders.refundModal.amountInvalid', {
          max: String(max),
        }),
      );
      return;
    }

    const trimmedRef = this.gatewayReference().trim();
    if (!trimmedRef || trimmedRef.length > 100) {
      this.referenceError.set(
        this.transloco.translate('admin.orders.refundModal.referenceRequired'),
      );
      return;
    }

    const result = await this.store.recordRefund(this.order().id, {
      amount,
      gatewayRefundReference: trimmedRef,
      note: this.note().trim() || null,
    });

    if (result.ok) {
      this.open.set(false);
      this.refunded.emit();
    } else if (result.errorMessage) {
      this.serverError.set(result.errorMessage);
    }
  }
}
