import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  UiButtonComponent,
  UiFieldComponent,
  UiModalComponent,
  UiTextareaComponent,
} from '../../../../shared/ui';
import { AdminCommissionsStore } from '../../data';

/**
 * Store Admin Decline Commission modal (`FR-COM-04` & `POST /api/v1/admin/commissions/{id}/decline`).
 */
@Component({
  selector: 'app-admin-decline-commission-modal',
  standalone: true,
  imports: [
    TranslocoPipe,
    UiButtonComponent,
    UiFieldComponent,
    UiModalComponent,
    UiTextareaComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-modal
      [open]="open()"
      [eyebrow]="'admin.commissions.declineModal.eyebrow' | transloco"
      [title]="'admin.commissions.declineModal.title' | transloco"
      size="sm"
      (openChange)="open.set($event)"
      (closed)="resetForm()"
    >
      <div class="adm-stack">
        <p class="adm-desc">{{ 'admin.commissions.declineModal.desc' | transloco }}</p>

        <ui-field
          [label]="'admin.commissions.declineModal.reasonLabel' | transloco"
          [error]="errorMessage()"
        >
          <ui-textarea
            [rows]="3"
            [maxlength]="1000"
            [showCount]="true"
            [placeholder]="'admin.commissions.declineModal.reasonPlaceholder' | transloco"
            [value]="reason()"
            (valueChange)="reason.set($event)"
          />
        </ui-field>
      </div>

      <ng-container uiModalFooter>
        <ui-button variant="secondary" size="sm" (pressed)="close()">
          {{ 'common.cancel' | transloco }}
        </ui-button>
        <ui-button variant="danger" size="sm" [loading]="store.declining()" (pressed)="submit()">
          {{ 'admin.commissions.declineModal.confirmCta' | transloco }}
        </ui-button>
      </ng-container>
    </ui-modal>
  `,
  styles: `
    .adm-stack {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
    }

    .adm-desc {
      margin: 0;
      font-size: 0.875rem;
      line-height: 1.55;
      color: var(--ink-muted);
    }
  `,
})
export class AdminDeclineCommissionModalComponent {
  protected readonly store = inject(AdminCommissionsStore);

  readonly open = model(false);
  readonly requestId = input.required<string>();
  readonly declined = output<void>();

  protected readonly reason = signal('');
  protected readonly errorMessage = signal<string | null>(null);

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
    this.reason.set('');
    this.errorMessage.set(null);
  }

  protected async submit(): Promise<void> {
    this.errorMessage.set(null);
    const result = await this.store.declineCommission(this.requestId(), this.reason());
    if (result.ok) {
      this.open.set(false);
      this.declined.emit();
    } else if (result.errorMessage) {
      this.errorMessage.set(result.errorMessage);
    }
  }
}
