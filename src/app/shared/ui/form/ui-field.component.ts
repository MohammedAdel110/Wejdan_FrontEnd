import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { UI_FIELD_CONTEXT, UiFieldContext } from './ui-field-context';

let nextFieldId = 0;

@Component({
  selector: 'ui-field',
  standalone: true,
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: UI_FIELD_CONTEXT,
      useExisting: UiFieldComponent,
    },
  ],
  template: `
    <div class="ui-field" [class.ui-field--invalid]="hasError()">
      @if (label()) {
        <label class="ui-field__label" [attr.for]="controlId()">
          <span>{{ label() }}</span>
          @if (required()) {
            <span class="ui-field__required" aria-hidden="true">*</span>
            <span class="sr-only">{{ 'ui.form.required' | transloco }}</span>
          }
        </label>
      }

      <div class="ui-field__control">
        <ng-content />
      </div>

      @if (error()) {
        <p class="ui-field__error" [id]="errorId()" role="alert" aria-live="polite">
          {{ error() }}
        </p>
      } @else if (hint()) {
        <p class="ui-field__hint" [id]="hintId()">
          {{ hint() }}
        </p>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .ui-field {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
    }

    .ui-field__label {
      display: inline-flex;
      align-items: baseline;
      gap: 0.25rem;
      font-family: var(--font-body);
      font-size: 0.75rem;
      font-weight: 500;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--ink-muted);
      text-align: start;
    }

    :host-context(html[lang='ar']) .ui-field__label {
      font-size: 0.8125rem;
      letter-spacing: 0;
      text-transform: none;
    }

    .ui-field__required {
      color: var(--danger);
    }

    .ui-field__control {
      display: block;
    }

    .ui-field__hint {
      margin: 0;
      font-size: 0.8125rem;
      line-height: 1.5;
      color: var(--ink-muted);
      text-align: start;
    }

    .ui-field__error {
      margin: 0;
      font-size: 0.8125rem;
      line-height: 1.5;
      color: var(--danger);
      text-align: start;
    }

    .sr-only {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
      border: 0;
    }
  `,
})
export class UiFieldComponent implements UiFieldContext {
  private readonly uid = `ui-field-${++nextFieldId}`;

  readonly label = input<string>('');
  readonly forId = input<string | null>(null);
  readonly hint = input<string | null>(null);
  readonly error = input<string | null>(null);
  readonly required = input(false);

  readonly controlId = computed(() => this.forId() ?? `${this.uid}-control`);
  protected readonly hintId = computed(() => `${this.uid}-hint`);
  protected readonly errorId = computed(() => `${this.uid}-error`);
  protected readonly hasError = computed(() => Boolean(this.error()));

  readonly invalid = this.hasError;

  readonly describedBy = computed<string | null>(() => {
    if (this.error()) {
      return this.errorId();
    }
    if (this.hint()) {
      return this.hintId();
    }
    return null;
  });
}
