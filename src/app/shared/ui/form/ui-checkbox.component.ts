import {
  ChangeDetectionStrategy,
  Component,
  computed,
  forwardRef,
  input,
  model,
  signal,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

let nextCheckboxId = 0;

@Component({
  selector: 'ui-checkbox',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => UiCheckboxComponent),
      multi: true,
    },
  ],
  template: `
    <label
      class="ui-checkbox"
      [class.ui-checkbox--disabled]="isDisabled()"
      [attr.for]="controlId()"
    >
      <span class="ui-checkbox__box-wrap">
        <input
          class="ui-checkbox__native"
          type="checkbox"
          [id]="controlId()"
          [attr.name]="name()"
          [checked]="checked()"
          [indeterminate]="indeterminate()"
          [disabled]="isDisabled()"
          [attr.aria-invalid]="invalid() ? 'true' : null"
          [attr.aria-describedby]="description() ? descId() : null"
          (change)="handleChange($event)"
          (blur)="handleBlur()"
        />
        <span
          class="ui-checkbox__visual"
          [class.ui-checkbox__visual--checked]="checked() || indeterminate()"
          [class.ui-checkbox__visual--invalid]="invalid()"
          aria-hidden="true"
        >
          @if (indeterminate()) {
            <svg viewBox="0 0 12 12" width="11" height="11" fill="none">
              <path
                d="M2.5 6h7"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="square"
              />
            </svg>
          } @else if (checked()) {
            <svg viewBox="0 0 12 12" width="11" height="11" fill="none">
              <path
                d="M2.25 6.25l2.4 2.4 5.1-5.1"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="square"
                stroke-linejoin="miter"
              />
            </svg>
          }
        </span>
      </span>

      <span class="ui-checkbox__text">
        <span class="ui-checkbox__label">
          @if (label()) {
            {{ label() }}
          } @else {
            <ng-content />
          }
        </span>
        @if (description()) {
          <span class="ui-checkbox__desc" [id]="descId()">{{ description() }}</span>
        }
      </span>
    </label>
  `,
  styles: `
    :host {
      display: inline-block;
    }

    .ui-checkbox {
      display: inline-flex;
      align-items: flex-start;
      gap: var(--space-3);
      cursor: pointer;
      user-select: none;
      text-align: start;
    }

    .ui-checkbox--disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .ui-checkbox__box-wrap {
      position: relative;
      display: inline-flex;
      flex-shrink: 0;
      margin-block-start: 0.125rem;
    }

    .ui-checkbox__native {
      position: absolute;
      inset: 0;
      margin: 0;
      opacity: 0;
      cursor: inherit;
    }

    .ui-checkbox__visual {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      inline-size: 1.125rem;
      block-size: 1.125rem;
      background-color: var(--surface-elevated);
      border: 1px solid var(--sand-strong);
      border-radius: var(--radius-xs);
      color: var(--brand-ribbon-on);
      transition:
        background-color var(--duration-fast) var(--ease-gallery),
        border-color var(--duration-fast) var(--ease-gallery);
    }

    .ui-checkbox__native:focus-visible + .ui-checkbox__visual {
      outline: 2px solid var(--brand-ribbon);
      outline-offset: 2px;
    }

    .ui-checkbox__visual--checked {
      background-color: var(--brand-ribbon);
      border-color: var(--brand-ribbon);
    }

    .ui-checkbox__visual--invalid {
      border-color: var(--danger);
    }

    .ui-checkbox__text {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
    }

    .ui-checkbox__label {
      font-size: 0.9375rem;
      line-height: 1.45;
      color: var(--ink);
    }

    .ui-checkbox__desc {
      font-size: 0.8125rem;
      line-height: 1.45;
      color: var(--ink-muted);
    }
  `,
})
export class UiCheckboxComponent implements ControlValueAccessor {
  private readonly uid = `ui-checkbox-${++nextCheckboxId}`;
  private readonly cvaDisabled = signal(false);

  readonly checked = model(false);
  readonly label = input<string>('');
  readonly description = input<string | null>(null);
  readonly inputId = input<string | null>(null);
  readonly name = input<string | null>(null);
  readonly indeterminate = input(false);
  readonly invalid = input(false);
  readonly disabled = input(false);

  protected readonly controlId = computed(() => this.inputId() ?? this.uid);
  protected readonly descId = computed(() => `${this.uid}-desc`);
  protected readonly isDisabled = computed(() => this.disabled() || this.cvaDisabled());

  private onChange: (val: boolean) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  writeValue(value: boolean | null | undefined): void {
    this.checked.set(Boolean(value));
  }

  registerOnChange(fn: (val: boolean) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.cvaDisabled.set(isDisabled);
  }

  protected handleChange(event: Event): void {
    const next = (event.target as HTMLInputElement).checked;
    this.checked.set(next);
    this.onChange(next);
  }

  protected handleBlur(): void {
    this.onTouched();
  }
}
