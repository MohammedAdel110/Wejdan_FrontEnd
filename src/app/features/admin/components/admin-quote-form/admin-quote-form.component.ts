import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Info, LucideAngularModule, Send } from 'lucide-angular';
import { MoneyPipe } from '../../../../shared/pipes';
import {
  UiButtonComponent,
  UiFieldComponent,
  UiInputComponent,
  UiTextareaComponent,
} from '../../../../shared/ui';
import { findLatestQuote } from '../../../account/commissions/data/commissions.models';
import {
  AdminCommissionsStore,
  type AdminCustomRequestDetailDto,
  computeQuoteBreakdown,
} from '../../data';

/**
 * Quote / Revise Quote studio form (`FR-COM-04`, `FR-COM-06`, `FR-COM-07`)
 * with real-time midpoint-away-from-zero deposit & remaining balance preview.
 */
@Component({
  selector: 'app-admin-quote-form',
  standalone: true,
  imports: [
    TranslocoPipe,
    LucideAngularModule,
    MoneyPipe,
    UiButtonComponent,
    UiFieldComponent,
    UiInputComponent,
    UiTextareaComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="aqf-card">
      <div class="aqf-head">
        <p class="gallery-eyebrow">{{ 'admin.commissions.quoteForm.eyebrow' | transloco }}</p>
        <h2 class="aqf-title font-display">
          @if (latestQuote(); as latest) {
            {{
              'admin.commissions.quoteForm.titleRevise'
                | transloco: { nextVersion: latest.version + 1 }
            }}
          } @else {
            {{ 'admin.commissions.quoteForm.titleNew' | transloco }}
          }
        </h2>
      </div>

      @if (latestQuote(); as latest) {
        <div class="aqf-notice" role="status">
          <lucide-icon [img]="InfoIcon" [size]="15" aria-hidden="true" />
          <p>
            {{
              'admin.commissions.quoteForm.reviseNotice'
                | transloco: { currentVersion: latest.version }
            }}
          </p>
        </div>
      }

      <div class="aqf-grid">
        <ui-field
          [label]="'admin.commissions.quoteForm.priceLabel' | transloco"
          [required]="true"
          [error]="priceError()"
        >
          <ui-input
            type="number"
            inputmode="decimal"
            dir="ltr"
            [value]="totalPriceText()"
            (valueChange)="totalPriceText.set($event)"
          />
        </ui-field>

        <ui-field
          [label]="'admin.commissions.quoteForm.depositPercentLabel' | transloco"
          [required]="true"
          [error]="depositError()"
        >
          <ui-input
            type="number"
            inputmode="numeric"
            dir="ltr"
            [value]="depositPercentText()"
            (valueChange)="depositPercentText.set($event)"
          />
        </ui-field>

        <ui-field
          [label]="'admin.commissions.quoteForm.durationLabel' | transloco"
          [required]="true"
          [error]="durationError()"
        >
          <ui-input
            type="number"
            inputmode="numeric"
            dir="ltr"
            [value]="durationDaysText()"
            (valueChange)="durationDaysText.set($event)"
          />
        </ui-field>

        <ui-field
          [label]="'admin.commissions.quoteForm.validDaysLabel' | transloco"
          [hint]="'admin.commissions.quoteForm.validDaysHint' | transloco"
          [error]="validDaysError()"
        >
          <ui-input
            type="number"
            inputmode="numeric"
            dir="ltr"
            [value]="validDaysText()"
            (valueChange)="validDaysText.set($event)"
          />
        </ui-field>
      </div>

      <!-- Live Calculated Breakdown Preview -->
      <div class="aqf-preview" aria-live="polite">
        <p class="aqf-preview__title">
          {{ 'admin.commissions.quoteForm.previewTitle' | transloco }}
        </p>
        <div class="aqf-preview__grid">
          <div class="aqf-preview__metric">
            <span class="aqf-preview__label">
              {{ 'admin.commissions.quoteForm.previewDeposit' | transloco }}
              (<bdi dir="ltr">{{ breakdown().depositPercent }}%</bdi>)
            </span>
            <strong class="aqf-preview__val tabular-nums">
              <bdi dir="ltr">{{ breakdown().depositAmount | money }}</bdi>
            </strong>
          </div>
          <div class="aqf-preview__metric">
            <span class="aqf-preview__label">
              {{ 'admin.commissions.quoteForm.previewRemaining' | transloco }}
            </span>
            <strong class="aqf-preview__val tabular-nums">
              <bdi dir="ltr">{{ breakdown().remainingPaintingBalance | money }}</bdi>
            </strong>
          </div>
        </div>
        <p class="aqf-preview__note">
          {{ 'admin.commissions.quoteForm.previewShippingNote' | transloco }}
        </p>
      </div>

      <ui-field [label]="'admin.commissions.quoteForm.messageLabel' | transloco">
        <ui-textarea
          [rows]="3"
          [maxlength]="2000"
          [showCount]="true"
          [placeholder]="'admin.commissions.quoteForm.messagePlaceholder' | transloco"
          [value]="message()"
          (valueChange)="message.set($event)"
        />
      </ui-field>

      @if (serverError(); as err) {
        <p class="aqf-error" role="alert">{{ err }}</p>
      }

      <div class="aqf-actions">
        <ui-button
          variant="primary"
          size="md"
          [loading]="store.sendingQuote()"
          (pressed)="submit()"
        >
          <lucide-icon uiButtonStart [img]="SendIcon" [size]="15" aria-hidden="true" />
          {{
            (latestQuote()
              ? 'admin.commissions.quoteForm.submitRevise'
              : 'admin.commissions.quoteForm.submitNew'
            ) | transloco
          }}
        </ui-button>
      </div>
    </section>
  `,
  styles: `
    .aqf-card {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
      padding: var(--space-5);
      background-color: var(--surface-elevated);
      border: 1px solid var(--sand-hairline);
      border-radius: var(--radius-xs);
    }

    .aqf-head {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
    }

    .aqf-title {
      margin: 0;
      font-size: 1.375rem;
      color: var(--ink);
    }

    .aqf-notice {
      display: flex;
      align-items: flex-start;
      gap: var(--space-2);
      padding: var(--space-3);
      background-color: var(--brand-ribbon-soft);
      border: 1px solid var(--brand-ribbon-border);
      border-radius: var(--radius-xs);
      color: var(--brand-ribbon-deep);
      font-size: 0.8125rem;
    }

    .aqf-notice p {
      margin: 0;
    }

    .aqf-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
      gap: var(--space-4);
    }

    .aqf-preview {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
      padding: var(--space-4);
      background-color: var(--surface);
      border: 1px solid var(--sand-strong);
      border-radius: var(--radius-xs);
    }

    .aqf-preview__title {
      margin: 0;
      font-size: 0.75rem;
      font-weight: 600;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--ink-muted);
    }

    :host-context(html[lang='ar']) .aqf-preview__title {
      letter-spacing: 0;
      text-transform: none;
      font-size: 0.8125rem;
    }

    .aqf-preview__grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
      gap: var(--space-3);
    }

    .aqf-preview__metric {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }

    .aqf-preview__label {
      font-size: 0.8125rem;
      color: var(--ink-muted);
    }

    .aqf-preview__val {
      font-family: var(--font-display);
      font-size: 1.375rem;
      font-weight: 500;
      color: var(--ink);
    }

    .aqf-preview__note {
      margin: 0;
      font-size: 0.75rem;
      color: var(--ink-muted);
    }

    .aqf-error {
      margin: 0;
      padding: var(--space-3);
      background-color: var(--danger-soft);
      border: 1px solid var(--danger-border);
      border-radius: var(--radius-xs);
      color: var(--danger);
      font-size: 0.8125rem;
    }

    .aqf-actions {
      display: flex;
      justify-content: flex-end;
    }
  `,
})
export class AdminQuoteFormComponent {
  protected readonly store = inject(AdminCommissionsStore);
  private readonly transloco = inject(TranslocoService);

  protected readonly SendIcon = Send;
  protected readonly InfoIcon = Info;

  readonly commission = input.required<AdminCustomRequestDetailDto>();

  protected readonly totalPriceText = signal('');
  protected readonly depositPercentText = signal('50');
  protected readonly durationDaysText = signal('14');
  protected readonly validDaysText = signal('');
  protected readonly message = signal('');

  protected readonly priceError = signal<string | null>(null);
  protected readonly depositError = signal<string | null>(null);
  protected readonly durationError = signal<string | null>(null);
  protected readonly validDaysError = signal<string | null>(null);
  protected readonly serverError = signal<string | null>(null);

  protected readonly latestQuote = computed(() => findLatestQuote(this.commission().quotes));

  protected readonly breakdown = computed(() =>
    computeQuoteBreakdown(Number(this.totalPriceText()), Number(this.depositPercentText())),
  );

  private lastSeedKey = '';

  constructor() {
    effect(() => {
      const req = this.commission();
      const latest = findLatestQuote(req.quotes);
      const seedKey = `${req.id}:${latest?.version ?? 0}`;
      if (seedKey === this.lastSeedKey) {
        return;
      }
      this.lastSeedKey = seedKey;

      if (latest) {
        this.totalPriceText.set(String(latest.totalPrice));
        this.depositPercentText.set(String(latest.depositPercent));
        this.durationDaysText.set(String(latest.durationDays));
        this.message.set(latest.message ?? '');
      } else {
        this.totalPriceText.set('');
        this.depositPercentText.set('50');
        this.durationDaysText.set('14');
        this.message.set('');
      }
      this.validDaysText.set('');
      this.clearErrors();
    });
  }

  protected async submit(): Promise<void> {
    this.clearErrors();

    const totalPrice = Number(this.totalPriceText());
    if (!Number.isFinite(totalPrice) || totalPrice <= 0) {
      this.priceError.set(this.transloco.translate('admin.commissions.quoteForm.priceInvalid'));
      return;
    }

    const depositPercent = Number(this.depositPercentText());
    if (!Number.isInteger(depositPercent) || depositPercent < 1 || depositPercent > 100) {
      this.depositError.set(
        this.transloco.translate('admin.commissions.quoteForm.depositPercentInvalid'),
      );
      return;
    }

    const durationDays = Number(this.durationDaysText());
    if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 3650) {
      this.durationError.set(
        this.transloco.translate('admin.commissions.quoteForm.durationInvalid'),
      );
      return;
    }

    let validDays: number | null = null;
    const rawValidDays = this.validDaysText().trim();
    if (rawValidDays !== '') {
      const parsed = Number(rawValidDays);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 90) {
        this.validDaysError.set(
          this.transloco.translate('admin.commissions.quoteForm.validDaysInvalid'),
        );
        return;
      }
      validDays = parsed;
    }

    const result = await this.store.sendQuote(this.commission().id, {
      totalPrice,
      depositPercent,
      durationDays,
      message: this.message().trim() || null,
      validDays,
    });

    if (!result.ok && result.errorMessage) {
      this.serverError.set(result.errorMessage);
    }
  }

  private clearErrors(): void {
    this.priceError.set(null);
    this.depositError.set(null);
    this.durationError.set(null);
    this.validDaysError.set(null);
    this.serverError.set(null);
  }
}
