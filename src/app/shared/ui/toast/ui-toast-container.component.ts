import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ToastItem, ToastService } from './toast.service';

@Component({
  selector: 'ui-toast-container',
  standalone: true,
  imports: [RouterLink, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="ui-toast-region" [attr.aria-label]="'ui.toast.regionLabel' | transloco">
      @for (toast of toastService.toasts(); track toast.id) {
        <div
          class="ui-toast"
          [class]="'ui-toast--' + toast.variant"
          [attr.role]="
            toast.variant === 'error' || toast.variant === 'warning' ? 'alert' : 'status'
          "
          [attr.aria-live]="
            toast.variant === 'error' || toast.variant === 'warning' ? 'assertive' : 'polite'
          "
          aria-atomic="true"
        >
          <span class="ui-toast__accent" aria-hidden="true"></span>

          <div class="ui-toast__content">
            @if (toast.title) {
              <p class="ui-toast__title">{{ toast.title }}</p>
            }
            <p class="ui-toast__message">{{ toast.message }}</p>

            @if (toast.action; as action) {
              <div class="ui-toast__action-row">
                @if (action.route) {
                  <a
                    class="ui-toast__action"
                    [routerLink]="action.route"
                    (click)="onActionClick(toast)"
                  >
                    {{ action.label }}
                  </a>
                } @else {
                  <button type="button" class="ui-toast__action" (click)="onActionClick(toast)">
                    {{ action.label }}
                  </button>
                }
              </div>
            }
          </div>

          <button
            type="button"
            class="ui-toast__close"
            [attr.aria-label]="'ui.toast.dismiss' | transloco"
            (click)="toastService.dismiss(toast.id)"
          >
            <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
              <path
                d="M3.5 3.5l9 9M12.5 3.5l-9 9"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="square"
              />
            </svg>
          </button>
        </div>
      }
    </section>
  `,
  styles: `
    .ui-toast-region {
      position: fixed;
      inset-block-end: var(--space-5);
      inset-inline-end: var(--space-5);
      z-index: 95;
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
      inline-size: min(24rem, calc(100vw - 2 * var(--space-4)));
      pointer-events: none;
    }

    @media (max-width: 40rem) {
      .ui-toast-region {
        inset-block-end: var(--space-4);
        inset-inline: var(--space-4);
        inline-size: auto;
      }
    }

    .ui-toast {
      position: relative;
      display: flex;
      align-items: flex-start;
      gap: var(--space-3);
      padding-block: var(--space-3);
      padding-inline: var(--space-4);
      background-color: var(--surface-elevated);
      border: 1px solid var(--sand-strong);
      border-radius: var(--radius-xs);
      color: var(--ink);
      text-align: start;
      pointer-events: auto;
      animation: ui-toast-enter var(--duration-base) var(--ease-gallery) both;
    }

    .ui-toast__accent {
      position: absolute;
      inset-block: -1px;
      inset-inline-start: -1px;
      inline-size: 3px;
      background-color: var(--brand-ribbon);
    }

    .ui-toast--info .ui-toast__accent {
      background-color: var(--brand-ribbon);
    }

    .ui-toast--success .ui-toast__accent {
      background-color: var(--success);
    }

    .ui-toast--warning .ui-toast__accent {
      background-color: var(--warning);
    }

    .ui-toast--error .ui-toast__accent {
      background-color: var(--danger);
    }

    .ui-toast__content {
      flex: 1 1 auto;
      min-inline-size: 0;
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }

    .ui-toast__title {
      margin: 0;
      font-size: 0.875rem;
      font-weight: 600;
      line-height: 1.35;
      color: var(--ink);
    }

    .ui-toast__message {
      margin: 0;
      font-size: 0.875rem;
      line-height: 1.5;
      color: var(--ink-muted);
    }

    .ui-toast__action-row {
      margin-block-start: 0.25rem;
    }

    .ui-toast__action {
      display: inline-flex;
      align-items: center;
      padding: 0;
      border: 0;
      background: transparent;
      color: var(--brand-ribbon-deep);
      font-family: var(--font-body);
      font-size: 0.8125rem;
      font-weight: 500;
      text-decoration: underline;
      text-underline-offset: 3px;
      cursor: pointer;
    }

    .ui-toast__action:hover {
      color: var(--brand-ribbon);
    }

    .ui-toast__close {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      inline-size: 1.75rem;
      block-size: 1.75rem;
      padding: 0;
      flex-shrink: 0;
      background: transparent;
      border: 1px solid transparent;
      border-radius: var(--radius-xs);
      color: var(--ink-muted);
      cursor: pointer;
      transition:
        color var(--duration-fast) var(--ease-gallery),
        background-color var(--duration-fast) var(--ease-gallery);
    }

    .ui-toast__close:hover {
      color: var(--ink);
      background-color: var(--surface);
    }

    @keyframes ui-toast-enter {
      from {
        opacity: 0;
        transform: translateY(6px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }
  `,
})
export class UiToastContainerComponent {
  protected readonly toastService = inject(ToastService);

  protected onActionClick(toast: ToastItem): void {
    toast.action?.callback?.();
    this.toastService.dismiss(toast.id);
  }
}
