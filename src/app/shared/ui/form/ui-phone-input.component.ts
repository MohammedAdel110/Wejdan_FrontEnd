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
import {
  AbstractControl,
  ControlValueAccessor,
  NG_VALIDATORS,
  NG_VALUE_ACCESSOR,
  ValidationErrors,
  Validator,
} from '@angular/forms';
import {
  EgyptianPhoneErrorCode,
  convertArabicDigitsToWestern,
  validateEgyptianPhone,
} from '../../validators/egyptian-phone.validator';
import { UI_FIELD_CONTEXT } from './ui-field-context';

/**
 * Egyptian mobile number input honoring SRS BR-01 & `Gallery.Domain.ValueObjects.EgyptianPhone`:
 * - Wrapped in `<bdi dir="ltr">` so phone numbers always render LTR inside RTL Arabic forms
 * - Converts Arabic-Indic (٠-٩) & Extended Arabic-Indic (۰-۹) digits to Western (0-9) live
 * - Validates strict `^01[0125][0-9]{8}$`, explicitly flagging `+20`/spaces with helpful codes
 */
@Component({
  selector: 'ui-phone-input',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => UiPhoneInputComponent),
      multi: true,
    },
    {
      provide: NG_VALIDATORS,
      useExisting: forwardRef(() => UiPhoneInputComponent),
      multi: true,
    },
  ],
  template: `
    <div
      class="ui-phone-shell"
      [class.ui-phone-shell--invalid]="isInvalid()"
      [class.ui-phone-shell--disabled]="isDisabled()"
    >
      <span class="ui-phone-shell__badge" aria-hidden="true">EG</span>
      <bdi dir="ltr" class="ui-phone-shell__bdi">
        <input
          class="ui-phone-input tabular-nums"
          type="tel"
          dir="ltr"
          inputmode="tel"
          autocomplete="tel-national"
          [id]="resolvedId()"
          [attr.name]="name()"
          [attr.placeholder]="placeholder()"
          [attr.maxlength]="16"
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
      </bdi>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .ui-phone-shell {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      inline-size: 100%;
      min-block-size: 2.75rem;
      padding-inline: var(--space-3);
      background-color: var(--surface-elevated);
      border: 1px solid var(--sand-strong);
      border-radius: var(--radius-xs);
      transition: border-color var(--duration-fast) var(--ease-gallery);
    }

    .ui-phone-shell:hover:not(.ui-phone-shell--disabled):not(.ui-phone-shell--invalid) {
      border-color: var(--ink-muted);
    }

    .ui-phone-shell:focus-within {
      border-color: var(--brand-ribbon);
      outline: 2px solid var(--brand-ribbon-ring);
      outline-offset: 1px;
    }

    .ui-phone-shell--invalid {
      border-color: var(--danger);
      background-color: var(--danger-soft);
    }

    .ui-phone-shell--disabled {
      background-color: var(--surface);
      opacity: 0.65;
      cursor: not-allowed;
    }

    .ui-phone-shell__badge {
      font-size: 0.6875rem;
      font-weight: 600;
      letter-spacing: 0.1em;
      color: var(--ink-muted);
      padding-inline-end: var(--space-2);
      border-inline-end: 1px solid var(--sand-hairline);
      flex-shrink: 0;
    }

    .ui-phone-shell__bdi {
      flex: 1 1 auto;
      min-inline-size: 0;
      display: block;
      unicode-bidi: isolate;
    }

    .ui-phone-input {
      inline-size: 100%;
      padding-block: var(--space-2);
      padding-inline: 0;
      border: 0;
      background: transparent;
      color: var(--ink);
      font-family: var(--font-body);
      font-size: 0.9375rem;
      letter-spacing: 0.04em;
      text-align: start;
    }

    .ui-phone-input::placeholder {
      color: var(--ink-muted);
      opacity: 0.72;
    }

    .ui-phone-input:focus {
      outline: none;
    }

    .ui-phone-input:disabled {
      cursor: not-allowed;
    }
  `,
})
export class UiPhoneInputComponent implements ControlValueAccessor, Validator {
  private readonly fieldContext = inject(UI_FIELD_CONTEXT, { optional: true });
  private readonly cvaDisabled = signal(false);

  readonly value = model<string>('');
  readonly inputId = input<string | null>(null);
  readonly name = input<string | null>(null);
  readonly placeholder = input<string>('01012345678');
  readonly ariaLabel = input<string | null>(null);
  readonly describedBy = input<string | null>(null);
  readonly invalid = input(false);
  readonly required = input(false);
  readonly disabled = input(false);
  readonly readonly = input(false);

  readonly blurred = output<void>();
  readonly validationError = output<EgyptianPhoneErrorCode | null>();

  readonly errorCode = computed<EgyptianPhoneErrorCode | null>(() => {
    const current = this.value();
    if (!current) {
      return this.isRequired() ? 'PHONE_REQUIRED' : null;
    }
    return validateEgyptianPhone(current).errorCode;
  });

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
  private onValidatorChange: () => void = () => undefined;

  writeValue(value: string | null | undefined): void {
    const normalized = convertArabicDigitsToWestern(value ?? '');
    this.value.set(normalized);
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

  registerOnValidatorChange(fn: () => void): void {
    this.onValidatorChange = fn;
  }

  validate(control: AbstractControl<string | null | undefined>): ValidationErrors | null {
    const raw = control.value;
    if (raw === null || raw === undefined || raw === '') {
      return null;
    }

    const result = validateEgyptianPhone(raw);
    if (result.valid) {
      return null;
    }

    return {
      egyptianPhone: {
        code: result.errorCode,
        value: raw,
      },
    };
  }

  protected handleInput(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const westernized = convertArabicDigitsToWestern(inputEl.value);

    if (inputEl.value !== westernized) {
      const start = inputEl.selectionStart;
      const end = inputEl.selectionEnd;
      inputEl.value = westernized;
      if (start !== null && end !== null) {
        inputEl.setSelectionRange(start, end);
      }
    }

    this.value.set(westernized);
    this.onChange(westernized);
    this.onValidatorChange();
    this.validationError.emit(this.errorCode());
  }

  protected handleBlur(): void {
    this.onTouched();
    this.blurred.emit();
    this.validationError.emit(this.errorCode());
  }
}
