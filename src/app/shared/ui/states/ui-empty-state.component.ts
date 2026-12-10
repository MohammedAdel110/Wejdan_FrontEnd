import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'ui-empty-state',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ui-empty-state" [class.ui-empty-state--compact]="compact()">
      <div class="ui-empty-state__icon" aria-hidden="true">
        <ng-content select="[uiEmptyIcon]" />
      </div>

      @if (eyebrow()) {
        <span class="gallery-eyebrow">{{ eyebrow() }}</span>
      }

      @if (title()) {
        <h3 class="ui-empty-state__title font-display">{{ title() }}</h3>
      }

      @if (description()) {
        <p class="ui-empty-state__desc">{{ description() }}</p>
      }

      <div class="ui-empty-state__actions">
        <ng-content />
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .ui-empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      gap: var(--space-3);
      padding-block: var(--space-12);
      padding-inline: var(--space-6);
      background-color: var(--surface-elevated);
      border: 1px solid var(--sand-hairline);
      border-radius: var(--radius-xs);
    }

    .ui-empty-state--compact {
      padding-block: var(--space-8);
      padding-inline: var(--space-4);
    }

    .ui-empty-state__icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      inline-size: 3rem;
      block-size: 3rem;
      border: 1px solid var(--sand-hairline);
      background-color: var(--surface);
      color: var(--ink-muted);
      border-radius: var(--radius-xs);
    }

    .ui-empty-state__icon:empty {
      display: none;
    }

    .ui-empty-state__title {
      font-size: clamp(1.375rem, 2.2vw, 1.75rem);
      line-height: 1.28;
      color: var(--ink);
    }

    .ui-empty-state__desc {
      margin: 0;
      max-inline-size: 34rem;
      font-size: 0.9375rem;
      line-height: 1.6;
      color: var(--ink-muted);
    }

    .ui-empty-state__actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: var(--space-3);
      margin-block-start: var(--space-2);
    }

    .ui-empty-state__actions:empty {
      display: none;
    }
  `,
})
export class UiEmptyStateComponent {
  readonly eyebrow = input<string>('');
  readonly title = input<string>('');
  readonly description = input<string>('');
  readonly compact = input(false);
}
