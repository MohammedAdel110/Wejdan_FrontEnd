import { A11yModule } from '@angular/cdk/a11y';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  input,
  model,
  output,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ScrollLockService } from '../overlay/scroll-lock.service';

export type UiModalSize = 'sm' | 'md' | 'lg';

let nextModalId = 0;

@Component({
  selector: 'ui-modal',
  standalone: true,
  imports: [A11yModule, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape($event)',
  },
  template: `
    @if (open()) {
      <div class="ui-modal-layer" role="presentation">
        <button
          type="button"
          class="ui-modal-backdrop"
          tabindex="-1"
          aria-hidden="true"
          (click)="onBackdropClick()"
        ></button>

        <div
          class="ui-modal-panel"
          [class]="panelClasses()"
          role="dialog"
          aria-modal="true"
          [attr.aria-labelledby]="title() ? titleId : null"
          [attr.aria-label]="!title() ? ariaLabel() : null"
          [attr.aria-describedby]="describedBy()"
          cdkTrapFocus
          [cdkTrapFocusAutoCapture]="true"
        >
          @if (title() || eyebrow() || showClose()) {
            <header class="ui-modal-header">
              <div class="ui-modal-heading">
                @if (eyebrow()) {
                  <span class="gallery-eyebrow">{{ eyebrow() }}</span>
                }
                @if (title()) {
                  <h2 class="ui-modal-title font-display" [id]="titleId">{{ title() }}</h2>
                }
              </div>

              @if (showClose()) {
                <button
                  type="button"
                  class="ui-modal-close"
                  [attr.aria-label]="'ui.modal.close' | transloco"
                  (click)="close('close-button')"
                >
                  <svg viewBox="0 0 18 18" width="16" height="16" fill="none" aria-hidden="true">
                    <path
                      d="M4 4l10 10M14 4L4 14"
                      stroke="currentColor"
                      stroke-width="1.5"
                      stroke-linecap="square"
                    />
                  </svg>
                </button>
              }
            </header>
          }

          <div class="ui-modal-body">
            <ng-content />
          </div>

          <footer class="ui-modal-footer">
            <ng-content select="[uiModalFooter]" />
          </footer>
        </div>
      </div>
    }
  `,
  styles: `
    .ui-modal-layer {
      position: fixed;
      inset: 0;
      z-index: 80;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: var(--space-4);
    }

    .ui-modal-backdrop {
      position: absolute;
      inset: 0;
      border: 0;
      padding: 0;
      background-color: var(--overlay-backdrop);
      backdrop-filter: blur(2px);
      animation: ui-fade-in var(--duration-fast) var(--ease-gallery) both;
      cursor: default;
    }

    .ui-modal-panel {
      position: relative;
      z-index: 1;
      display: flex;
      flex-direction: column;
      inline-size: 100%;
      max-block-size: min(88dvh, 46rem);
      background-color: var(--surface-elevated);
      border: 1px solid var(--sand-strong);
      border-radius: var(--radius-xs);
      color: var(--ink);
      text-align: start;
      animation: ui-modal-enter var(--duration-base) var(--ease-gallery) both;
    }

    .ui-modal-panel--sm {
      max-inline-size: 26rem;
    }

    .ui-modal-panel--md {
      max-inline-size: 36rem;
    }

    .ui-modal-panel--lg {
      max-inline-size: 48rem;
    }

    .ui-modal-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: var(--space-4);
      padding-block: var(--space-5);
      padding-inline: var(--space-6);
      border-block-end: 1px solid var(--sand-hairline);
    }

    .ui-modal-heading {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
      min-inline-size: 0;
    }

    .ui-modal-title {
      font-size: clamp(1.375rem, 2.4vw, 1.75rem);
      line-height: 1.25;
      color: var(--ink);
    }

    .ui-modal-close {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      inline-size: 2.25rem;
      block-size: 2.25rem;
      padding: 0;
      flex-shrink: 0;
      background: transparent;
      border: 1px solid transparent;
      border-radius: var(--radius-xs);
      color: var(--ink-muted);
      cursor: pointer;
      transition:
        color var(--duration-fast) var(--ease-gallery),
        border-color var(--duration-fast) var(--ease-gallery),
        background-color var(--duration-fast) var(--ease-gallery);
    }

    .ui-modal-close:hover {
      color: var(--ink);
      border-color: var(--sand-hairline);
      background-color: var(--surface);
    }

    .ui-modal-body {
      flex: 1 1 auto;
      overflow-y: auto;
      padding-block: var(--space-5);
      padding-inline: var(--space-6);
    }

    .ui-modal-footer {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: var(--space-3);
      padding-block: var(--space-4);
      padding-inline: var(--space-6);
      border-block-start: 1px solid var(--sand-hairline);
      background-color: var(--bg);
    }

    .ui-modal-footer:empty {
      display: none;
    }

    @keyframes ui-fade-in {
      from {
        opacity: 0;
      }
      to {
        opacity: 1;
      }
    }

    @keyframes ui-modal-enter {
      from {
        opacity: 0;
        transform: translateY(8px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }
  `,
})
export class UiModalComponent {
  private readonly document = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly scrollLock = inject(ScrollLockService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly titleId = `ui-modal-title-${++nextModalId}`;

  readonly open = model(false);
  readonly title = input<string>('');
  readonly eyebrow = input<string>('');
  readonly ariaLabel = input<string | null>(null);
  readonly describedBy = input<string | null>(null);
  readonly size = input<UiModalSize>('md');
  readonly closeOnBackdrop = input(true);
  readonly closeOnEscape = input(true);
  readonly showClose = input(true);

  readonly closed = output<'escape' | 'backdrop' | 'close-button'>();

  protected readonly panelClasses = computed(() => `ui-modal-panel--${this.size()}`);

  private previouslyFocused: HTMLElement | null = null;
  private isLocked = false;

  constructor() {
    effect(() => {
      const isOpen = this.open();
      if (!this.isBrowser) {
        return;
      }

      if (isOpen && !this.isLocked) {
        const active = this.document.activeElement;
        this.previouslyFocused = active instanceof HTMLElement ? active : null;
        this.scrollLock.lock();
        this.isLocked = true;
      } else if (!isOpen && this.isLocked) {
        this.releaseFocusAndScroll();
      }
    });

    this.destroyRef.onDestroy(() => {
      if (this.isLocked) {
        this.releaseFocusAndScroll();
      }
    });
  }

  protected onEscape(event: Event): void {
    if (!this.open() || !this.closeOnEscape()) {
      return;
    }
    event.preventDefault();
    this.close('escape');
  }

  protected onBackdropClick(): void {
    if (!this.closeOnBackdrop()) {
      return;
    }
    this.close('backdrop');
  }

  protected close(reason: 'escape' | 'backdrop' | 'close-button'): void {
    this.open.set(false);
    this.closed.emit(reason);
  }

  private releaseFocusAndScroll(): void {
    this.scrollLock.unlock();
    this.isLocked = false;
    const target = this.previouslyFocused;
    this.previouslyFocused = null;
    if (target && target.isConnected) {
      queueMicrotask(() => target.focus());
    }
  }
}
