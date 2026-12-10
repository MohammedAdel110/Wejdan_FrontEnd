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

@Component({
  selector: 'ui-textarea',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => UiTextareaComponent),
      multi: true,
    },
  ],
  template: `
    <div class="ui-textarea-wrap">
      <textarea
        class="ui-textarea"
        [class.ui-textarea--invalid]="isInvalid()"
        [id]="resolvedId()"
        [attr.name]="name()"
        [attr.rows]="rows()"
        [attr.placeholder]="placeholder()"
        [attr.maxlength]="maxlength()"
        [value]="value()"
        [disabled]="isDisabled()"
        [readOnly]="readonly()"
        [required]="isRequired()"
        [attr.aria-invalid]="isInvalid() ? 'true' : null"
        [attr.aria-describedby]="resolvedDescribedBy()"
        [attr.aria-label]="ariaLabel()"
        (input)="handleInput($event)"
        (blur)="handleBlur()"
      ></textarea>

      @if (showCount() && maxlength()) {
        <div class="ui-textarea__count tabular-nums" aria-live="polite">
          {{ value().length }} / {{ maxlength() }}
        </div>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .ui-textarea-wrap {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
    }

    .ui-textarea {
      inline-size: 100%;
      min-block-size: 5.5rem;
      padding-block: var(--space-3);
      padding-inline: var(--space-3);
      background-color: var(--surface-elevated);
      border: 1px solid var(--sand-strong);
      border-radius: var(--radius-xs);
      color: var(--ink);
      font-family: var(--font-body);
      font-size: 0.9375rem;
      line-height: 1.6;
      text-align: start;
      resize: vertical;
      transition: border-color var(--duration-fast) var(--ease-gallery);
    }

    .ui-textarea::placeholder {
      color: var(--ink-muted);
      opacity: 0.72;
    }

    .ui-textarea:hover:not(:disabled):not(.ui-textarea--invalid) {
      border-color: var(--ink-muted);
    }

    .ui-textarea:focus-visible {
      border-color: var(--brand-ribbon);
      outline: 2px solid var(--brand-ribbon-ring);
      outline-offset: 1px;
    }

    .ui-textarea--invalid {
      border-color: var(--danger);
      background-color: var(--danger-soft);
    }

    .ui-textarea:disabled {
      background-color: var(--surface);
      opacity: 0.65;
      cursor: not-allowed;
    }

    .ui-textarea__count {
      font-size: 0.75rem;
      color: var(--ink-muted);
      text-align: end;
    }
  `,
})
export class UiTextareaComponent implements ControlValueAccessor {
  private readonly fieldContext = inject(UI_FIELD_CONTEXT, { optional: true });
  private readonly cvaDisabled = signal(false);

  readonly value = model<string>('');
  readonly inputId = input<string | null>(null);
  readonly name = input<string | null>(null);
  readonly placeholder = input<string>('');
  readonly rows = input(4);
  readonly maxlength = input<number | null>(null);
  readonly showCount = input(false);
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
    const next = (event.target as HTMLTextAreaElement).value;
    this.value.set(next);
    this.onChange(next);
  }

  protected handleBlur(): void {
    this.onTouched();
    this.blurred.emit();
  }
}
