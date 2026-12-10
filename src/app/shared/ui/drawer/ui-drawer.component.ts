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

export type UiDrawerSide = 'end' | 'start';
export type UiDrawerWidth = 'sm' | 'md' | 'lg';

let nextDrawerId = 0;

@Component({
  selector: 'ui-drawer',
  standalone: true,
  imports: [A11yModule, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape($event)',
  },
  template: `
    @if (open()) {
      <div class="ui-drawer-layer" role="presentation">
        <button
          type="button"
          class="ui-drawer-backdrop"
          tabindex="-1"
          aria-hidden="true"
          (click)="onBackdropClick()"
        ></button>

        <aside
          class="ui-drawer-panel"
          [class]="panelClasses()"
          role="dialog"
          aria-modal="true"
          [attr.aria-labelledby]="title() ? titleId : null"
          [attr.aria-label]="!title() ? ariaLabel() : null"
          cdkTrapFocus
          [cdkTrapFocusAutoCapture]="true"
        >
          <header class="ui-drawer-header">
            <div class="ui-drawer-heading">
              @if (eyebrow()) {
                <span class="gallery-eyebrow">{{ eyebrow() }}</span>
              }
              @if (title()) {
                <h2 class="ui-drawer-title font-display" [id]="titleId">{{ title() }}</h2>
              }
            </div>

            @if (showClose()) {
              <button
                type="button"
                class="ui-drawer-close"
                [attr.aria-label]="'ui.drawer.close' | transloco"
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

          <div class="ui-drawer-body">
            <ng-content />
          </div>

          <footer class="ui-drawer-footer">
            <ng-content select="[uiDrawerFooter]" />
          </footer>
        </aside>
      </div>
    }
  `,
  styles: `
    .ui-drawer-layer {
      position: fixed;
      inset: 0;
      z-index: 80;
    }

    .ui-drawer-backdrop {
      position: absolute;
      inset: 0;
      border: 0;
      padding: 0;
      background-color: var(--overlay-backdrop);
      backdrop-filter: blur(2px);
      animation: ui-drawer-fade var(--duration-fast) var(--ease-gallery) both;
      cursor: default;
    }

    .ui-drawer-panel {
      position: fixed;
      inset-block: 0;
      z-index: 1;
      display: flex;
      flex-direction: column;
      inline-size: min(100vw, 28rem);
      background-color: var(--surface-elevated);
      color: var(--ink);
      text-align: start;
      animation: ui-drawer-slide-in var(--duration-base) var(--ease-gallery) both;
    }

    .ui-drawer-panel--end {
      inset-inline-end: 0;
      border-inline-start: 1px solid var(--sand-strong);
      --drawer-enter-x: 1.5rem;
    }

    .ui-drawer-panel--start {
      inset-inline-start: 0;
      border-inline-end: 1px solid var(--sand-strong);
      --drawer-enter-x: -1.5rem;
    }

    :host-context(html[dir='rtl']) .ui-drawer-panel--end {
      --drawer-enter-x: -1.5rem;
    }

    :host-context(html[dir='rtl']) .ui-drawer-panel--start {
      --drawer-enter-x: 1.5rem;
    }

    .ui-drawer-panel--sm {
      inline-size: min(100vw, 22rem);
    }

    .ui-drawer-panel--md {
      inline-size: min(100vw, 28rem);
    }

    .ui-drawer-panel--lg {
      inline-size: min(100vw, 38rem);
    }

    .ui-drawer-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: var(--space-4);
      padding-block: var(--space-5);
      padding-inline: var(--space-6);
      border-block-end: 1px solid var(--sand-hairline);
    }

    .ui-drawer-heading {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
      min-inline-size: 0;
    }

    .ui-drawer-title {
      font-size: 1.5rem;
      line-height: 1.25;
      color: var(--ink);
    }

    .ui-drawer-close {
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

    .ui-drawer-close:hover {
      color: var(--ink);
      border-color: var(--sand-hairline);
      background-color: var(--surface);
    }

    .ui-drawer-body {
      flex: 1 1 auto;
      overflow-y: auto;
      padding-block: var(--space-5);
      padding-inline: var(--space-6);
    }

    .ui-drawer-footer {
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

    .ui-drawer-footer:empty {
      display: none;
    }

    @keyframes ui-drawer-fade {
      from {
        opacity: 0;
      }
      to {
        opacity: 1;
      }
    }

    @keyframes ui-drawer-slide-in {
      from {
        opacity: 0;
        transform: translateX(var(--drawer-enter-x, 1.5rem));
      }
      to {
        opacity: 1;
        transform: translateX(0);
      }
    }
  `,
})
export class UiDrawerComponent {
  private readonly document = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly scrollLock = inject(ScrollLockService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly titleId = `ui-drawer-title-${++nextDrawerId}`;

  readonly open = model(false);
  readonly title = input<string>('');
  readonly eyebrow = input<string>('');
  readonly ariaLabel = input<string | null>(null);
  readonly side = input<UiDrawerSide>('end');
  readonly width = input<UiDrawerWidth>('md');
  readonly closeOnBackdrop = input(true);
  readonly closeOnEscape = input(true);
  readonly showClose = input(true);

  readonly closed = output<'escape' | 'backdrop' | 'close-button'>();

  protected readonly panelClasses = computed(
    () => `ui-drawer-panel--${this.side()} ui-drawer-panel--${this.width()}`,
  );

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
