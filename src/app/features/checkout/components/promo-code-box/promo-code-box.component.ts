import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { LucideAngularModule, Tag, X } from 'lucide-angular';
import { BdiDirective } from '../../../../shared/directives';
import { MoneyPipe } from '../../../../shared/pipes';
import { UiButtonComponent } from '../../../../shared/ui';

/**
 * Reusable architectural Promo Code Box shared by Cart (`/:lang/cart`) and Checkout (`/:lang/checkout`).
 */
@Component({
  selector: 'app-promo-code-box',
  standalone: true,
  imports: [
    FormsModule,
    TranslocoPipe,
    LucideAngularModule,
    BdiDirective,
    MoneyPipe,
    UiButtonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="promo-box">
      <label class="promo-box__label" [attr.for]="inputId()">
        <lucide-icon [img]="TagIcon" [size]="14" aria-hidden="true" />
        <span>{{ 'cart.promo.label' | transloco }}</span>
      </label>

      @if (appliedCode(); as code) {
        <div class="promo-box__chip cart-promo-chip" role="status">
          <div class="promo-box__chip-meta">
            <bdi dir="ltr" class="promo-box__code">{{ code }}</bdi>
            <span class="promo-box__savings tabular-nums">
              −<bdi appBdi>{{ discountAmount() | money }}</bdi>
            </span>
          </div>
          <button
            type="button"
            class="promo-box__remove"
            [attr.aria-label]="'cart.promo.removeAria' | transloco"
            (click)="onRemove()"
          >
            <lucide-icon [img]="CloseIcon" [size]="14" aria-hidden="true" />
          </button>
        </div>
      } @else {
        <form class="promo-box__form" (ngSubmit)="onSubmit()">
          <input
            [id]="inputId()"
            type="text"
            name="promoCode"
            dir="ltr"
            autocomplete="off"
            spellcheck="false"
            maxlength="50"
            class="promo-box__input"
            [placeholder]="'cart.promo.placeholder' | transloco"
            [ngModel]="codeValue()"
            (ngModelChange)="codeValue.set($event)"
          />
          <ui-button
            type="submit"
            variant="secondary"
            size="md"
            [loading]="loading()"
            [disabled]="disabled() || !codeValue().trim()"
          >
            {{ 'cart.promo.apply' | transloco }}
          </ui-button>
        </form>
      }

      @if (errorMessage(); as err) {
        <p class="promo-box__error cart-promo__error" role="alert" aria-live="polite">{{ err }}</p>
      }
    </div>
  `,
  styles: `
    .promo-box {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
    }

    .promo-box__label {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      font-size: 0.8125rem;
      font-weight: 500;
      color: var(--ink);
    }

    .promo-box__form {
      display: flex;
      gap: var(--space-2);
    }

    .promo-box__input {
      flex: 1 1 auto;
      min-inline-size: 0;
      min-block-size: 2.625rem;
      padding: var(--space-2) var(--space-3);
      background: var(--bg);
      border: 1px solid var(--sand-strong);
      border-radius: var(--radius-xs);
      color: var(--ink);
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 0.875rem;
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }

    .promo-box__input:focus {
      outline: 2px solid var(--brand-ribbon-ring);
      outline-offset: 1px;
      border-color: var(--brand-ribbon);
    }

    .promo-box__error {
      margin: 0;
      font-size: 0.8125rem;
      color: var(--danger);
    }

    .promo-box__chip {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      padding: var(--space-2) var(--space-3);
      background: var(--success-soft);
      border: 1px solid var(--success-border);
      border-radius: var(--radius-xs);
    }

    .promo-box__chip-meta {
      display: flex;
      align-items: center;
      gap: var(--space-3);
    }

    .promo-box__code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 0.875rem;
      font-weight: 600;
      color: var(--ink);
    }

    .promo-box__savings {
      font-size: 0.8125rem;
      font-weight: 600;
      color: var(--success);
    }

    .promo-box__remove {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      inline-size: 1.75rem;
      block-size: 1.75rem;
      border: 0;
      border-radius: var(--radius-xs);
      background: transparent;
      color: var(--ink-muted);
      cursor: pointer;
    }

    .promo-box__remove:hover {
      color: var(--danger);
      background: var(--danger-soft);
    }
  `,
})
export class PromoCodeBoxComponent {
  readonly inputId = input('promo-code-input');
  readonly appliedCode = input<string | null>(null);
  readonly discountAmount = input(0);
  readonly loading = input(false);
  readonly disabled = input(false);
  readonly errorMessage = input<string | null>(null);

  readonly applyCode = output<string>();
  readonly removeCode = output<void>();

  protected readonly TagIcon = Tag;
  protected readonly CloseIcon = X;
  protected readonly codeValue = signal('');

  protected onSubmit(): void {
    const normalized = this.codeValue().trim().toUpperCase();
    if (!normalized || this.loading() || this.disabled()) {
      return;
    }
    this.codeValue.set(normalized);
    this.applyCode.emit(normalized);
  }

  protected onRemove(): void {
    this.codeValue.set('');
    this.removeCode.emit();
  }
}
