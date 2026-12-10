import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { UiSkeletonComponent } from '../states/ui-skeleton.component';

@Component({
  selector: 'ui-table',
  standalone: true,
  imports: [UiSkeletonComponent, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ui-table-frame">
      <div
        class="ui-table-scroll"
        [class.ui-table-scroll--sticky]="stickyHeader()"
        [attr.aria-busy]="loading() ? 'true' : null"
      >
        <table class="ui-table" [attr.aria-label]="ariaLabel()">
          @if (caption()) {
            <caption [class.sr-only]="hideCaption()" class="ui-table__caption">
              {{
                caption()
              }}
            </caption>
          }

          <thead class="ui-table__head">
            <ng-content select="[uiTableHead]" />
          </thead>

          <tbody class="ui-table__body">
            @if (loading()) {
              @for (row of skeletonRowList(); track row) {
                <tr class="ui-table__skeleton-row">
                  @for (col of skeletonColList(); track col) {
                    <td>
                      <ui-skeleton variant="text" [width]="col === 0 ? '85%' : '65%'" />
                    </td>
                  }
                </tr>
              }
            } @else if (empty()) {
              <tr class="ui-table__empty-row">
                <td [attr.colspan]="skeletonCols()">
                  <div class="ui-table__empty-slot">
                    <ng-content select="[uiTableEmpty]" />
                    @if (!hasCustomEmpty()) {
                      <p class="ui-table__empty-default">{{ 'common.empty' | transloco }}</p>
                    }
                  </div>
                </td>
              </tr>
            } @else {
              <ng-content select="[uiTableBody]" />
            }
          </tbody>
        </table>
      </div>

      <div class="ui-table-footer">
        <ng-content select="[uiTableFooter]" />
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .ui-table-frame {
      background-color: var(--surface-elevated);
      border: 1px solid var(--sand-hairline);
      border-radius: var(--radius-xs);
      overflow: hidden;
    }

    .ui-table-scroll {
      inline-size: 100%;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
    }

    .ui-table-scroll--sticky {
      max-block-size: 36rem;
      overflow-y: auto;
    }

    .ui-table {
      inline-size: 100%;
      border-collapse: collapse;
      text-align: start;
      font-size: 0.875rem;
      color: var(--ink);
    }

    .ui-table__caption {
      padding-block: var(--space-3);
      padding-inline: var(--space-4);
      text-align: start;
      font-size: 0.8125rem;
      color: var(--ink-muted);
      border-block-end: 1px solid var(--sand-hairline);
    }

    .ui-table__head :is(th) {
      padding-block: var(--space-3);
      padding-inline: var(--space-4);
      font-family: var(--font-body);
      font-size: 0.75rem;
      font-weight: 500;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--ink-muted);
      background-color: var(--surface);
      border-block-end: 1px solid var(--sand-hairline);
      text-align: start;
      white-space: nowrap;
    }

    :host-context(html[lang='ar']) .ui-table__head :is(th) {
      letter-spacing: 0;
      text-transform: none;
      font-size: 0.8125rem;
    }

    .ui-table-scroll--sticky .ui-table__head :is(th) {
      position: sticky;
      inset-block-start: 0;
      z-index: 2;
    }

    .ui-table__body :is(td) {
      padding-block: var(--space-3);
      padding-inline: var(--space-4);
      border-block-end: 1px solid var(--sand-hairline);
      vertical-align: middle;
      text-align: start;
    }

    .ui-table__body :is(tr:last-child td) {
      border-block-end: 0;
    }

    .ui-table__body :is(tr:not(.ui-table__skeleton-row):not(.ui-table__empty-row):hover) {
      background-color: var(--table-hover-bg);
    }

    .ui-table__empty-slot {
      padding-block: var(--space-8);
      padding-inline: var(--space-4);
      text-align: center;
    }

    .ui-table__empty-default {
      margin: 0;
      font-size: 0.9375rem;
      color: var(--ink-muted);
    }

    .ui-table-footer {
      border-block-start: 1px solid var(--sand-hairline);
      background-color: var(--bg);
    }

    .ui-table-footer:empty {
      display: none;
    }

    .sr-only {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
      border: 0;
    }
  `,
})
export class UiTableComponent {
  readonly stickyHeader = input(false);
  readonly loading = input(false);
  readonly empty = input(false);
  readonly hasCustomEmpty = input(false);
  readonly skeletonRows = input(5);
  readonly skeletonCols = input(4);
  readonly caption = input<string | null>(null);
  readonly hideCaption = input(true);
  readonly ariaLabel = input<string | null>(null);

  protected readonly skeletonRowList = computed(() =>
    Array.from({ length: Math.max(1, this.skeletonRows()) }, (_, i) => i),
  );

  protected readonly skeletonColList = computed(() =>
    Array.from({ length: Math.max(1, this.skeletonCols()) }, (_, i) => i),
  );
}
