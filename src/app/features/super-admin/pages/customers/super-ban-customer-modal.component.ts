import { ChangeDetectionStrategy, Component, effect, input, output, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AlertTriangle, LucideAngularModule, ShieldAlert } from 'lucide-angular';
import { BdiDirective } from '../../../../shared/directives';
import {
  UiButtonComponent,
  UiCheckboxComponent,
  UiFieldComponent,
  UiModalComponent,
  UiTextareaComponent,
} from '../../../../shared/ui';
import type { BanCustomerRequest, CustomerSummaryDto } from '../../data';

/**
 * Focused Ban Customer governance modal (`BR-04`, `BR-06`, `FR-SUP-03`).
 * Requires a documented audit reason, exposes explicit blacklist toggles for
 * Email, Phone, and Google Subject, and surfaces an open-orders warning when applicable.
 */
@Component({
  selector: 'app-super-ban-customer-modal',
  standalone: true,
  imports: [
    TranslocoPipe,
    LucideAngularModule,
    BdiDirective,
    UiButtonComponent,
    UiCheckboxComponent,
    UiFieldComponent,
    UiModalComponent,
    UiTextareaComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-modal
      [open]="!!customer()"
      [eyebrow]="'super.customers.banModal.eyebrow' | transloco"
      [title]="'super.customers.banModal.title' | transloco"
      size="md"
      (openChange)="!$event && dismissed.emit()"
    >
      @if (customer(); as c) {
        <div class="ban-body">
          <div class="ban-identity">
            <strong>{{ c.fullName }}</strong>
            <span class="ban-identity__meta">
              <bdi appBdi>{{ c.email }}</bdi>
              @if (c.phone) {
                · <bdi appBdi>{{ c.phone }}</bdi>
              }
            </span>
          </div>

          <div class="ban-alert ban-alert--danger" role="note">
            <lucide-icon [img]="ShieldIcon" [size]="18" aria-hidden="true" />
            <p>{{ 'super.customers.banModal.warningSessions' | transloco }}</p>
          </div>

          @if (c.openOrdersCount > 0) {
            <div class="ban-alert ban-alert--warning" role="alert">
              <lucide-icon [img]="AlertIcon" [size]="18" aria-hidden="true" />
              <p>
                {{
                  'super.customers.banModal.warningOpenOrders'
                    | transloco: { count: c.openOrdersCount }
                }}
              </p>
            </div>
          }

          <ui-field
            [label]="'super.common.reasonLabel' | transloco"
            [required]="true"
            [error]="reasonError()"
          >
            <ui-textarea
              [rows]="3"
              [value]="reason()"
              [placeholder]="'super.common.reasonPlaceholder' | transloco"
              (valueChange)="reason.set($event); reasonError.set(null)"
            />
          </ui-field>

          <fieldset class="ban-blacklist-group">
            <legend class="ban-blacklist-group__legend">
              {{ 'super.customers.banModal.blacklistHeading' | transloco }}
            </legend>

            <ui-checkbox [checked]="blacklistEmail()" (checkedChange)="blacklistEmail.set($event)">
              {{ 'super.customers.banModal.blacklistEmail' | transloco }}
            </ui-checkbox>

            <ui-checkbox
              [checked]="blacklistPhone()"
              [disabled]="!c.phone"
              (checkedChange)="blacklistPhone.set($event)"
            >
              {{ 'super.customers.banModal.blacklistPhone' | transloco }}
            </ui-checkbox>

            <ui-checkbox
              [checked]="blacklistGoogleSubject()"
              (checkedChange)="blacklistGoogleSubject.set($event)"
            >
              {{ 'super.customers.banModal.blacklistGoogle' | transloco }}
            </ui-checkbox>
          </fieldset>

          @if (serverError(); as err) {
            <p class="ban-error" role="alert">{{ err }}</p>
          }
        </div>
      }

      <div uiModalFooter>
        <ui-button variant="secondary" (pressed)="dismissed.emit()">
          {{ 'super.common.cancel' | transloco }}
        </ui-button>
        <ui-button variant="danger" [loading]="submitting()" (pressed)="submit()">
          {{ 'super.customers.banModal.confirmCta' | transloco }}
        </ui-button>
      </div>
    </ui-modal>
  `,
  styles: `
    .ban-body {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
    }

    .ban-identity {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
      padding: var(--space-3);
      background-color: var(--surface);
      border: 1px solid var(--sand-hairline);
      border-radius: var(--radius-xs);
    }

    .ban-identity__meta {
      font-size: 0.8125rem;
      color: var(--ink-muted);
    }

    .ban-alert {
      display: flex;
      align-items: flex-start;
      gap: var(--space-3);
      padding: var(--space-3);
      border-radius: var(--radius-xs);
      border: 1px solid transparent;
      font-size: 0.8125rem;
    }

    .ban-alert p {
      margin: 0;
    }

    .ban-alert--danger {
      background-color: var(--danger-soft);
      border-color: var(--danger-border);
      color: var(--danger);
    }

    .ban-alert--warning {
      background-color: var(--warning-soft);
      border-color: var(--warning-border);
      color: var(--warning);
    }

    .ban-blacklist-group {
      margin: 0;
      padding: var(--space-3) var(--space-4);
      border: 1px solid var(--sand-hairline);
      border-radius: var(--radius-xs);
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
    }

    .ban-blacklist-group__legend {
      padding-inline: var(--space-2);
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--ink-muted);
    }

    .ban-error {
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
export class SuperBanCustomerModalComponent {
  readonly customer = input<CustomerSummaryDto | null>(null);
  readonly submitting = input(false);
  readonly serverError = input<string | null>(null);
  readonly requiredReasonMessage = input<string>('Reason is required.');

  readonly confirmed = output<BanCustomerRequest>();
  readonly dismissed = output<void>();

  protected readonly ShieldIcon = ShieldAlert;
  protected readonly AlertIcon = AlertTriangle;

  protected readonly reason = signal('');
  protected readonly reasonError = signal<string | null>(null);
  protected readonly blacklistEmail = signal(true);
  protected readonly blacklistPhone = signal(true);
  protected readonly blacklistGoogleSubject = signal(true);

  constructor() {
    effect(() => {
      const target = this.customer();
      if (target) {
        this.reason.set('');
        this.reasonError.set(null);
        this.blacklistEmail.set(true);
        this.blacklistPhone.set(Boolean(target.phone));
        this.blacklistGoogleSubject.set(true);
      }
    });
  }

  protected submit(): void {
    const trimmed = this.reason().trim();
    if (!trimmed) {
      this.reasonError.set(this.requiredReasonMessage());
      return;
    }
    this.reasonError.set(null);
    this.confirmed.emit({
      reason: trimmed,
      blacklistEmail: this.blacklistEmail(),
      blacklistPhone: this.blacklistPhone(),
      blacklistGoogleSubject: this.blacklistGoogleSubject(),
    });
  }
}
