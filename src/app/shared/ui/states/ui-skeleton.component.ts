import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type UiSkeletonVariant = 'text' | 'rect' | 'frame' | 'circle';

@Component({
  selector: 'ui-skeleton',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (variant() === 'text' && lines() > 1) {
      <div class="ui-skeleton-stack" aria-hidden="true">
        @for (line of lineIndices(); track line; let isLast = $last) {
          <span
            class="ui-skeleton ui-skeleton--text"
            [style.inline-size]="isLast ? '72%' : width()"
            [style.block-size]="height()"
          ></span>
        }
      </div>
    } @else {
      <span
        class="ui-skeleton"
        [class]="'ui-skeleton--' + variant()"
        [style.inline-size]="width()"
        [style.block-size]="resolvedHeight()"
        aria-hidden="true"
      ></span>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .ui-skeleton-stack {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
    }

    .ui-skeleton {
      display: block;
      background: linear-gradient(
        90deg,
        var(--surface) 0%,
        var(--skeleton-shimmer) 50%,
        var(--surface) 100%
      );
      background-size: 200% 100%;
      border-radius: var(--radius-xs);
      animation: ui-skeleton-shimmer 1.6s var(--ease-gallery) infinite;
    }

    .ui-skeleton--text {
      block-size: 0.875rem;
    }

    .ui-skeleton--rect {
      block-size: 3rem;
    }

    .ui-skeleton--frame {
      aspect-ratio: 4 / 5;
      border: 1px solid var(--sand-hairline);
    }

    .ui-skeleton--circle {
      border-radius: 50%;
    }

    @keyframes ui-skeleton-shimmer {
      0% {
        background-position: 100% 0;
      }
      100% {
        background-position: -100% 0;
      }
    }
  `,
})
export class UiSkeletonComponent {
  readonly variant = input<UiSkeletonVariant>('rect');
  readonly width = input<string>('100%');
  readonly height = input<string | null>(null);
  readonly lines = input(1);

  protected readonly lineIndices = computed(() =>
    Array.from({ length: Math.max(1, this.lines()) }, (_, i) => i),
  );

  protected readonly resolvedHeight = computed(() => {
    if (this.height()) {
      return this.height();
    }
    if (this.variant() === 'circle') {
      return this.width();
    }
    return null;
  });
}
