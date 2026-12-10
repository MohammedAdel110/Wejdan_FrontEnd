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

export type UiInputType =
  'text' | 'email' | 'password' | 'number' | 'search' | 'url' | 'tel' | 'date';

@Component({
  selector: 'ui-input',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => UiInputComponent),
      multi: true,
    },
  ],
  template: `
    <div
      class="ui-input-shell"
      [class.ui-input-shell--invalid]="isInvalid()"
      [class.ui-input-shell--disabled]="isDisabled()"
    >
      <span class="ui-input-shell__slot">
        <ng-content select="[uiInputStart]" />
      </span>

      <input
        class="ui-input"
        [id]="resolvedId()"
        [attr.name]="name()"
        [attr.type]="type()"
        [attr.placeholder]="placeholder()"
        [attr.autocomplete]="autocomplete()"
        [attr.inputmode]="inputmode()"
        [attr.maxlength]="maxlength()"
        [attr.dir]="dir()"
        [value]="value()"
        [disabled]="isDisabled()"
        [readOnly]="readonly()"
        [required]="isRequired()"
        [attr.aria-invalid]="isInvalid() ? 'true' : null"
        [attr.aria-describedby]="resolvedDescribedBy()"
        [attr.aria-label]="ariaLabel()"
        (input)="handleInput($event)"
        (blur)="handleBlur()"
      />

      <span class="ui-input-shell__slot">
        <ng-content select="[uiInputEnd]" />
      </span>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .ui-input-shell {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      inline-size: 100%;
      min-block-size: 2.75rem;
      padding-inline: var(--space-3);
      background-color: var(--surface-elevated);
      border: 1px solid var(--sand-strong);
      border-radius: var(--radius-xs);
      transition:
        border-color var(--duration-fast) var(--ease-gallery),
        background-color var(--duration-fast) var(--ease-gallery);
    }

    .ui-input-shell:hover:not(.ui-input-shell--disabled):not(.ui-input-shell--invalid) {
      border-color: var(--ink-muted);
    }

    .ui-input-shell:focus-within {
      border-color: var(--brand-ribbon);
      outline: 2px solid var(--brand-ribbon-ring);
      outline-offset: 1px;
    }

    .ui-input-shell--invalid {
      border-color: var(--danger);
      background-color: var(--danger-soft);
    }

    .ui-input-shell--invalid:focus-within {
      border-color: var(--danger);
      outline-color: var(--danger-border);
    }

    .ui-input-shell--disabled {
      background-color: var(--surface);
      opacity: 0.65;
      cursor: not-allowed;
    }

    .ui-input {
      flex: 1 1 auto;
      min-inline-size: 0;
      block-size: 100%;
      padding-block: var(--space-2);
      padding-inline: 0;
      border: 0;
      background: transparent;
      color: var(--ink);
      font-family: var(--font-body);
      font-size: 0.9375rem;
      line-height: 1.5;
      text-align: start;
    }

    .ui-input::placeholder {
      color: var(--ink-muted);
      opacity: 0.72;
    }

    .ui-input:focus {
      outline: none;
    }

    .ui-input:disabled {
      cursor: not-allowed;
    }

    .ui-input-shell__slot:empty {
      display: none;
    }

    .ui-input-shell__slot {
      display: inline-flex;
      align-items: center;
      color: var(--ink-muted);
      flex-shrink: 0;
    }
  `,
})
export class UiInputComponent implements ControlValueAccessor {
  private readonly fieldContext = inject(UI_FIELD_CONTEXT, { optional: true });
  private readonly cvaDisabled = signal(false);

  readonly value = model<string>('');
  readonly type = input<UiInputType>('text');
  readonly inputId = input<string | null>(null);
  readonly name = input<string | null>(null);
  readonly placeholder = input<string>('');
  readonly autocomplete = input<string | null>(null);
  readonly inputmode = input<string | null>(null);
  readonly maxlength = input<number | null>(null);
  readonly dir = input<'ltr' | 'rtl' | 'auto' | null>(null);
  readonly ariaLabel = input<string | null>(null);
  readonly describedBy = input<string | null>(null);
  readonly invalid = input(false);
  readonly required = input(false);
  readonly disabled = input(false);
  readonly readonly = input(false);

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

  protected handleInput(event: Event): void {
    const next = (event.target as HTMLInputElement).value;
    this.value.set(next);
    this.onChange(next);
  }

  protected handleBlur(): void {
    this.onTouched();
    this.blurred.emit();
  }
}
