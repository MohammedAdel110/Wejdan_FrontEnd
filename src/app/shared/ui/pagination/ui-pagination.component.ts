import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

type PageToken = number | 'ellipsis-start' | 'ellipsis-end';

@Component({
  selector: 'ui-pagination',
  standalone: true,
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="ui-pagination" [attr.aria-label]="'ui.pagination.ariaLabel' | transloco">
      <div class="ui-pagination__summary tabular-nums">
        @if (totalItems() > 0) {
          {{
            'ui.pagination.showing'
              | transloco: { start: rangeStart(), end: rangeEnd(), total: totalItems() }
          }}
        } @else {
          {{ 'ui.pagination.empty' | transloco }}
        }
      </div>

      <div class="ui-pagination__controls">
        @if (pageSizeOptions().length > 0) {
          <label class="ui-pagination__size">
            <span class="ui-pagination__size-label">{{ 'ui.pagination.perPage' | transloco }}</span>
            <select
              class="ui-pagination__select tabular-nums"
              [value]="pageSize()"
              [disabled]="disabled()"
              [attr.aria-label]="'ui.pagination.perPage' | transloco"
              (change)="onPageSizeChange($event)"
            >
              @for (opt of pageSizeOptions(); track opt) {
                <option [value]="opt" [selected]="opt === pageSize()">{{ opt }}</option>
              }
            </select>
          </label>
        }

        <div class="ui-pagination__pages">
          <button
            type="button"
            class="ui-pagination__btn"
            [disabled]="disabled() || page() <= 1"
            [attr.aria-label]="'ui.pagination.previous' | transloco"
            (click)="goToPage(page() - 1)"
          >
            <span class="icon-directional" aria-hidden="true">
              <svg viewBox="0 0 16 16" width="14" height="14" fill="none">
                <path
                  d="M10 3.5L5.5 8 10 12.5"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="square"
                />
              </svg>
            </span>
          </button>

          @for (token of pageTokens(); track token) {
            @if (token === 'ellipsis-start' || token === 'ellipsis-end') {
              <span class="ui-pagination__ellipsis" aria-hidden="true">…</span>
            } @else {
              <button
                type="button"
                class="ui-pagination__btn tabular-nums"
                [class.ui-pagination__btn--active]="token === page()"
                [disabled]="disabled()"
                [attr.aria-current]="token === page() ? 'page' : null"
                [attr.aria-label]="'ui.pagination.page' | transloco: { page: token }"
                (click)="goToPage(token)"
              >
                {{ token }}
              </button>
            }
          }

          <button
            type="button"
            class="ui-pagination__btn"
            [disabled]="disabled() || page() >= totalPages()"
            [attr.aria-label]="'ui.pagination.next' | transloco"
            (click)="goToPage(page() + 1)"
          >
            <span class="icon-directional" aria-hidden="true">
              <svg viewBox="0 0 16 16" width="14" height="14" fill="none">
                <path
                  d="M6 3.5L10.5 8 6 12.5"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="square"
                />
              </svg>
            </span>
          </button>
        </div>
      </div>
    </nav>
  `,
  styles: `
    :host {
      display: block;
    }

    .ui-pagination {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      padding-block: var(--space-3);
      padding-inline: var(--space-4);
    }

    .ui-pagination__summary {
      font-size: 0.8125rem;
      color: var(--ink-muted);
    }

    .ui-pagination__controls {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-4);
    }

    .ui-pagination__size {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      font-size: 0.8125rem;
      color: var(--ink-muted);
    }

    .ui-pagination__select {
      min-block-size: 2rem;
      padding-block: 0.125rem;
      padding-inline: var(--space-2);
      background-color: var(--surface-elevated);
      border: 1px solid var(--sand-strong);
      border-radius: var(--radius-xs);
      color: var(--ink);
      font-family: var(--font-body);
      font-size: 0.8125rem;
      cursor: pointer;
    }

    .ui-pagination__pages {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
    }

    .ui-pagination__btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-inline-size: 2rem;
      block-size: 2rem;
      padding-inline: var(--space-2);
      background-color: transparent;
      border: 1px solid var(--sand-hairline);
      border-radius: var(--radius-xs);
      color: var(--ink);
      font-family: var(--font-body);
      font-size: 0.8125rem;
      cursor: pointer;
      transition:
        background-color var(--duration-fast) var(--ease-gallery),
        border-color var(--duration-fast) var(--ease-gallery),
        color var(--duration-fast) var(--ease-gallery);
    }

    .ui-pagination__btn:hover:not(:disabled):not(.ui-pagination__btn--active) {
      background-color: var(--surface);
      border-color: var(--sand-strong);
    }

    .ui-pagination__btn--active {
      background-color: var(--ink);
      border-color: var(--ink);
      color: var(--bg);
      font-weight: 500;
    }

    .ui-pagination__btn:disabled {
      opacity: 0.42;
      cursor: not-allowed;
    }

    .ui-pagination__ellipsis {
      padding-inline: var(--space-1);
      color: var(--ink-muted);
      font-size: 0.8125rem;
    }
  `,
})
export class UiPaginationComponent {
  readonly page = input(1);
  readonly pageSize = input(20);
  readonly totalItems = input(0);
  readonly pageSizeOptions = input<readonly number[]>([]);
  readonly disabled = input(false);

  readonly pageChange = output<number>();
  readonly pageSizeChange = output<number>();

  protected readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.totalItems() / Math.max(1, this.pageSize()))),
  );

  protected readonly rangeStart = computed(() => {
    if (this.totalItems() === 0) {
      return 0;
    }
    return (this.page() - 1) * this.pageSize() + 1;
  });

  protected readonly rangeEnd = computed(() =>
    Math.min(this.totalItems(), this.page() * this.pageSize()),
  );

  protected readonly pageTokens = computed<readonly PageToken[]>(() => {
    const total = this.totalPages();
    const current = Math.min(Math.max(1, this.page()), total);

    if (total <= 7) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }

    const tokens: PageToken[] = [1];
    const windowStart = Math.max(2, current - 1);
    const windowEnd = Math.min(total - 1, current + 1);

    if (windowStart > 2) {
      tokens.push('ellipsis-start');
    }

    for (let p = windowStart; p <= windowEnd; p += 1) {
      tokens.push(p);
    }

    if (windowEnd < total - 1) {
      tokens.push('ellipsis-end');
    }

    tokens.push(total);
    return tokens;
  });

  protected goToPage(target: number): void {
    const clamped = Math.min(Math.max(1, target), this.totalPages());
    if (clamped !== this.page()) {
      this.pageChange.emit(clamped);
    }
  }

  protected onPageSizeChange(event: Event): void {
    const nextSize = Number((event.target as HTMLSelectElement).value);
    if (Number.isFinite(nextSize) && nextSize > 0) {
      this.pageSizeChange.emit(nextSize);
    }
  }
}
