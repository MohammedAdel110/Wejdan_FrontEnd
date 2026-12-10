import {
  ChangeDetectionStrategy,
  Component,
  computed,
  forwardRef,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { UI_FIELD_CONTEXT } from './ui-field-context';

export interface UiSelectOption {
  readonly value: string;
  readonly label: string;
  readonly disabled?: boolean;
}

@Component({
  selector: 'ui-select',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => UiSelectComponent),
      multi: true,
    },
  ],
  template: `
    <div class="ui-select-shell" [class.ui-select-shell--disabled]="isDisabled()">
      <select
        class="ui-select"
        [class.ui-select--invalid]="isInvalid()"
        [id]="resolvedId()"
        [attr.name]="name()"
        [value]="value()"
        [disabled]="isDisabled()"
        [required]="isRequired()"
        [attr.aria-invalid]="isInvalid() ? 'true' : null"
        [attr.aria-describedby]="resolvedDescribedBy()"
        [attr.aria-label]="ariaLabel()"
        (change)="handleChange($event)"
        (blur)="handleBlur()"
      >
        @if (placeholder()) {
          <option value="" disabled [selected]="!value()">{{ placeholder() }}</option>
        }
        @for (option of options(); track option.value) {
          <option
            [value]="option.value"
            [disabled]="option.disabled ?? false"
            [selected]="option.value === value()"
          >
            {{ option.label }}
          </option>
        }
        <ng-content />
      </select>

      <span class="ui-select__chevron" aria-hidden="true">
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none">
          <path
            d="M4 6l4 4 4-4"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="square"
            stroke-linejoin="miter"
          />
        </svg>
      </span>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .ui-select-shell {
      position: relative;
      display: flex;
      align-items: center;
      inline-size: 100%;
    }

    .ui-select {
      appearance: none;
      inline-size: 100%;
      min-block-size: 2.75rem;
      padding-block: var(--space-2);
      padding-inline-start: var(--space-3);
      padding-inline-end: 2.5rem;
      background-color: var(--surface-elevated);
      border: 1px solid var(--sand-strong);
      border-radius: var(--radius-xs);
      color: var(--ink);
      font-family: var(--font-body);
      font-size: 0.9375rem;
      line-height: 1.5;
      text-align: start;
      cursor: pointer;
      transition: border-color var(--duration-fast) var(--ease-gallery);
    }

    .ui-select:hover:not(:disabled):not(.ui-select--invalid) {
      border-color: var(--ink-muted);
    }

    .ui-select:focus-visible {
      border-color: var(--brand-ribbon);
      outline: 2px solid var(--brand-ribbon-ring);
      outline-offset: 1px;
    }

    .ui-select--invalid {
      border-color: var(--danger);
      background-color: var(--danger-soft);
    }

    .ui-select:disabled {
      background-color: var(--surface);
      opacity: 0.65;
      cursor: not-allowed;
    }

    .ui-select__chevron {
      position: absolute;
      inset-inline-end: var(--space-3);
      display: inline-flex;
      align-items: center;
      color: var(--ink-muted);
      pointer-events: none;
    }

    .ui-select-shell--disabled .ui-select__chevron {
      opacity: 0.5;
    }
  `,
})
export class UiSelectComponent implements ControlValueAccessor {
  private readonly fieldContext = inject(UI_FIELD_CONTEXT, { optional: true });
  private readonly cvaDisabled = signal(false);

  readonly value = model<string>('');
  readonly options = input<readonly UiSelectOption[]>([]);
  readonly inputId = input<string | null>(null);
  readonly name = input<string | null>(null);
  readonly placeholder = input<string>('');
  readonly ariaLabel = input<string | null>(null);
  readonly describedBy = input<string | null>(null);
  readonly invalid = input(false);
  readonly required = input(false);
  readonly disabled = input(false);

  readonly blurred = output<void>();

  protected readonly resolvedId = computed(
    () => this.inputId() ?? this.fieldContext?.controlId() ?? null,
  );
  protected readonly resolvedDescribedBy = computed(
    () => this.describedBy() ?? this.fieldContext?.describedBy() ?? null,
  );
  protected readonly isInvalid = computed(
    () => this.invalid() || (this.fieldContext?.invalid() ?? false),
  );
  protected readonly isRequired = computed(
    () => this.required() || (this.fieldContext?.required() ?? false),
  );
  protected readonly isDisabled = computed(() => this.disabled() || this.cvaDisabled());

  private onChange: (val: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  writeValue(value: string | null | undefined): void {
    this.value.set(value ?? '');
  }

  registerOnChange(fn: (val: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.cvaDisabled.set(isDisabled);
  }

  protected handleChange(event: Event): void {
    const next = (event.target as HTMLSelectElement).value;
    this.value.set(next);
    this.onChange(next);
  }

  protected handleBlur(): void {
    this.onTouched();
    this.blurred.emit();
  }
}
