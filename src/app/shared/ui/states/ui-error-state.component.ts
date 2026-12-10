import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppHttpError } from '../../../core/error-handling/app-http-error';
import { UiButtonComponent } from '../button/ui-button.component';

@Component({
  selector: 'ui-error-state',
  standalone: true,
  imports: [UiButtonComponent, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ui-error-state" role="alert" aria-live="polite">
      <span class="gallery-eyebrow ui-error-state__eyebrow">
        {{ eyebrow() || ('ui.errorState.eyebrow' | transloco) }}
      </span>

      <h3 class="ui-error-state__title font-display">
        {{ title() || ('ui.errorState.title' | transloco) }}
      </h3>

      <p class="ui-error-state__message">
        {{ resolvedMessage() || ('common.errorGeneric' | transloco) }}
      </p>

      @if (referenceId(); as refId) {
        <div class="ui-error-state__ref">
          <span class="ui-error-state__ref-label">
            {{ 'ui.errorState.reference' | transloco }}:
          </span>
          <bdi dir="ltr" class="ui-error-state__ref-code tabular-nums">{{ refId }}</bdi>
          <button
            type="button"
            class="ui-error-state__copy"
            [attr.aria-label]="'ui.errorState.copyReference' | transloco"
            (click)="copyReference(refId)"
          >
            {{
              copied() ? ('ui.errorState.copied' | transloco) : ('ui.errorState.copy' | transloco)
            }}
          </button>
        </div>
      }

      <div class="ui-error-state__actions">
        @if (showRetry()) {
          <ui-button variant="secondary" size="md" (pressed)="retry.emit()">
            {{ retryLabel() || ('common.retry' | transloco) }}
          </ui-button>
        }
        <ng-content />
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .ui-error-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: var(--space-3);
      padding-block: var(--space-10);
      padding-inline: var(--space-6);
      background-color: var(--surface-elevated);
      border: 1px solid var(--danger-border);
      border-radius: var(--radius-xs);
    }

    .ui-error-state__eyebrow {
      color: var(--danger);
    }

    .ui-error-state__title {
      font-size: clamp(1.375rem, 2.2vw, 1.75rem);
      line-height: 1.28;
      color: var(--ink);
    }

    .ui-error-state__message {
      margin: 0;
      max-inline-size: 36rem;
      font-size: 0.9375rem;
      line-height: 1.6;
      color: var(--ink-muted);
    }

    .ui-error-state__ref {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: var(--space-2);
      padding-block: var(--space-1);
      padding-inline: var(--space-3);
      background-color: var(--surface);
      border: 1px solid var(--sand-hairline);
      border-radius: var(--radius-xs);
      font-size: 0.75rem;
      color: var(--ink-muted);
    }

    .ui-error-state__ref-code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      color: var(--ink);
      unicode-bidi: isolate;
    }

    .ui-error-state__copy {
      padding-block: 0.125rem;
      padding-inline: var(--space-2);
      background: transparent;
      border: 1px solid var(--sand-strong);
      border-radius: var(--radius-xs);
      color: var(--brand-ribbon-deep);
      font-family: var(--font-body);
      font-size: 0.75rem;
      font-weight: 500;
      cursor: pointer;
      transition: background-color var(--duration-fast) var(--ease-gallery);
    }

    .ui-error-state__copy:hover {
      background-color: var(--brand-ribbon-soft);
    }

    .ui-error-state__actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: var(--space-3);
      margin-block-start: var(--space-2);
    }

    .ui-error-state__actions:empty {
      display: none;
    }
  `,
})
export class UiErrorStateComponent {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly error = input<AppHttpError | null>(null);
  readonly eyebrow = input<string>('');
  readonly title = input<string>('');
  readonly message = input<string>('');
  readonly correlationId = input<string | null>(null);
  readonly showRetry = input(true);
  readonly retryLabel = input<string>('');

  readonly retry = output<void>();

  protected readonly copied = signal(false);

  protected readonly resolvedMessage = computed(
    () => this.message() || this.error()?.message || '',
  );

  protected readonly referenceId = computed(
    () => this.correlationId() ?? this.error()?.correlationId ?? this.error()?.traceId ?? null,
  );

  protected async copyReference(value: string): Promise<void> {
    if (!this.isBrowser || !navigator.clipboard) {
      return;
    }

    try {
      await navigator.clipboard.writeText(value);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  }
}
