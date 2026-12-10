import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type UiBadgeVariant = 'neutral' | 'info' | 'success' | 'warning' | 'danger';
export type UiBadgeSize = 'sm' | 'md';

@Component({
  selector: 'ui-badge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="ui-badge" [class]="badgeClasses()">
      @if (dot()) {
        <span class="ui-badge__dot" aria-hidden="true"></span>
      }
      <ng-content />
    </span>
  `,
  styles: `
    :host {
      display: inline-flex;
      vertical-align: middle;
    }

    .ui-badge {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
      font-family: var(--font-body);
      font-weight: 500;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      line-height: 1.2;
      white-space: nowrap;
      border-radius: var(--radius-xs);
      border: 1px solid transparent;
    }

    :host-context(html[lang='ar']) .ui-badge {
      letter-spacing: 0;
      text-transform: none;
    }

    .ui-badge--sm {
      padding-block: 0.1875rem;
      padding-inline: 0.5rem;
      font-size: 0.6875rem;
    }

    .ui-badge--md {
      padding-block: 0.25rem;
      padding-inline: 0.625rem;
      font-size: 0.75rem;
    }

    .ui-badge--neutral {
      background-color: var(--surface);
      border-color: var(--sand-hairline);
      color: var(--ink-muted);
    }

    .ui-badge--info {
      background-color: var(--brand-ribbon-soft);
      border-color: var(--brand-ribbon-border);
      color: var(--brand-ribbon-deep);
    }

    .ui-badge--success {
      background-color: var(--success-soft);
      border-color: var(--success-border);
      color: var(--success);
    }

    .ui-badge--warning {
      background-color: var(--warning-soft);
      border-color: var(--warning-border);
      color: var(--warning);
    }

    .ui-badge--danger {
      background-color: var(--danger-soft);
      border-color: var(--danger-border);
      color: var(--danger);
    }

    .ui-badge__dot {
      inline-size: 0.375rem;
      block-size: 0.375rem;
      border-radius: 50%;
      background-color: currentColor;
      flex-shrink: 0;
    }
  `,
})
export class UiBadgeComponent {
  readonly variant = input<UiBadgeVariant>('neutral');
  readonly size = input<UiBadgeSize>('sm');
  readonly dot = input(false);

  protected readonly badgeClasses = computed(
    () => `ui-badge--${this.variant()} ui-badge--${this.size()}`,
  );
}
