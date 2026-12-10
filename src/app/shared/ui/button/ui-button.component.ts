import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

export type UiButtonVariant = 'primary' | 'secondary' | 'accent' | 'ghost' | 'danger';
export type UiButtonSize = 'sm' | 'md' | 'lg';

@Component({
  selector: 'ui-button',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.ui-btn-host--full]': 'fullWidth()',
  },
  template: `
    <button
      [attr.type]="type()"
      class="ui-btn"
      [class]="buttonClasses()"
      [disabled]="isDisabled()"
      [attr.aria-busy]="loading() ? 'true' : null"
      [attr.aria-disabled]="isDisabled() ? 'true' : null"
      [attr.aria-label]="ariaLabel()"
      (click)="onClick($event)"
    >
      <span class="ui-btn__content" [class.ui-btn__content--hidden]="loading()">
        <span class="ui-btn__slot">
          <ng-content select="[uiButtonStart]" />
        </span>
        <span class="ui-btn__label">
          <ng-content />
        </span>
        <span class="ui-btn__slot">
          <ng-content select="[uiButtonEnd]" />
        </span>
      </span>

      @if (loading()) {
        <span class="ui-btn__spinner" aria-hidden="true"></span>
      }
    </button>
  `,
  styles: `
    :host {
      display: inline-flex;
      vertical-align: middle;
    }

    :host(.ui-btn-host--full) {
      display: flex;
      inline-size: 100%;
    }

    .ui-btn {
      position: relative;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      inline-size: 100%;
      font-family: var(--font-body);
      font-weight: 500;
      letter-spacing: 0.04em;
      line-height: 1.2;
      white-space: nowrap;
      border-radius: var(--radius-xs);
      border: 1px solid transparent;
      cursor: pointer;
      user-select: none;
      text-decoration: none;
      transition:
        background-color var(--duration-fast) var(--ease-gallery),
        border-color var(--duration-fast) var(--ease-gallery),
        color var(--duration-fast) var(--ease-gallery),
        opacity var(--duration-fast) var(--ease-gallery);
    }

    :host-context(html[lang='ar']) .ui-btn {
      letter-spacing: 0;
    }

    .ui-btn:disabled {
      cursor: not-allowed;
      opacity: 0.56;
    }

    /* Sizes */
    .ui-btn--sm {
      min-block-size: 2.125rem;
      padding-block: var(--space-1);
      padding-inline: var(--space-3);
      font-size: 0.8125rem;
    }

    .ui-btn--md {
      min-block-size: 2.625rem;
      padding-block: var(--space-2);
      padding-inline: var(--space-5);
      font-size: 0.875rem;
    }

    .ui-btn--lg {
      min-block-size: 3.125rem;
      padding-block: var(--space-3);
      padding-inline: var(--space-6);
      font-size: 0.9375rem;
    }

    /* Variants — Museum Architectural Palette */
    .ui-btn--primary {
      background-color: var(--ink);
      border-color: var(--ink);
      color: var(--bg);
    }

    .ui-btn--primary:hover:not(:disabled) {
      background-color: var(--ink-hover);
      border-color: var(--ink-hover);
    }

    .ui-btn--secondary {
      background-color: transparent;
      border-color: var(--sand-strong);
      color: var(--ink);
    }

    .ui-btn--secondary:hover:not(:disabled) {
      background-color: var(--surface);
      border-color: var(--ink);
    }

    .ui-btn--accent {
      background-color: var(--brand-ribbon);
      border-color: var(--brand-ribbon);
      color: var(--brand-ribbon-on);
    }

    .ui-btn--accent:hover:not(:disabled) {
      background-color: var(--brand-ribbon-deep);
      border-color: var(--brand-ribbon-deep);
      color: var(--brand-ribbon-on);
    }

    .ui-btn--ghost {
      background-color: transparent;
      border-color: transparent;
      color: var(--ink);
    }

    .ui-btn--ghost:hover:not(:disabled) {
      background-color: var(--surface);
    }

    .ui-btn--danger {
      background-color: var(--danger);
      border-color: var(--danger);
      color: var(--danger-on);
    }

    .ui-btn--danger:hover:not(:disabled) {
      background-color: var(--danger-hover);
      border-color: var(--danger-hover);
    }

    /* Content layout — zero width shift during loading */
    .ui-btn__content {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: var(--space-2);
    }

    .ui-btn__content--hidden {
      visibility: hidden;
    }

    .ui-btn__slot:empty {
      display: none;
    }

    .ui-btn__slot {
      display: inline-flex;
      align-items: center;
    }

    .ui-btn__spinner {
      position: absolute;
      inline-size: 1rem;
      block-size: 1rem;
      border: 1.5px solid currentColor;
      border-inline-end-color: transparent;
      border-radius: 50%;
      animation: ui-btn-spin 700ms linear infinite;
    }

    @keyframes ui-btn-spin {
      to {
        transform: rotate(360deg);
      }
    }
  `,
})
export class UiButtonComponent {
  readonly variant = input<UiButtonVariant>('primary');
  readonly size = input<UiButtonSize>('md');
  readonly type = input<'button' | 'submit' | 'reset'>('button');
  readonly loading = input(false);
  readonly disabled = input(false);
  readonly fullWidth = input(false);
  readonly ariaLabel = input<string | null>(null);

  readonly pressed = output<MouseEvent>();

  protected readonly isDisabled = computed(() => this.disabled() || this.loading());

  protected readonly buttonClasses = computed(
    () => `ui-btn--${this.variant()} ui-btn--${this.size()}`,
  );

  protected onClick(event: MouseEvent): void {
    if (this.isDisabled()) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    this.pressed.emit(event);
  }
}
