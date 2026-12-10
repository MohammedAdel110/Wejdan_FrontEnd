import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { UiButtonComponent } from '../button/ui-button.component';
import { UiModalComponent } from '../modal/ui-modal.component';
import { ConfirmDialogService } from './confirm-dialog.service';

@Component({
  selector: 'ui-confirm-dialog-host',
  standalone: true,
  imports: [UiModalComponent, UiButtonComponent, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (dialog(); as active) {
      <ui-modal
        [open]="true"
        [title]="active.options.title"
        [eyebrow]="active.options.eyebrow ?? ('ui.confirm.eyebrow' | transloco)"
        [size]="'sm'"
        [closeOnBackdrop]="active.options.closeOnBackdrop ?? true"
        [describedBy]="'ui-confirm-dialog-message'"
        (closed)="service.complete(false)"
      >
        <p id="ui-confirm-dialog-message" class="ui-confirm-message">
          {{ active.options.message }}
        </p>

        <div uiModalFooter class="ui-confirm-actions">
          <ui-button variant="secondary" size="md" (pressed)="service.complete(false)">
            {{ active.options.cancelLabel ?? ('ui.confirm.cancel' | transloco) }}
          </ui-button>
          <ui-button
            [variant]="active.options.variant ?? 'primary'"
            size="md"
            (pressed)="service.complete(true)"
          >
            {{ active.options.confirmLabel ?? ('ui.confirm.confirm' | transloco) }}
          </ui-button>
        </div>
      </ui-modal>
    }
  `,
  styles: `
    .ui-confirm-message {
      margin: 0;
      font-size: 0.9375rem;
      line-height: 1.65;
      color: var(--ink-muted);
    }

    .ui-confirm-actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: var(--space-3);
      inline-size: 100%;
    }
  `,
})
export class UiConfirmDialogHostComponent {
  protected readonly service = inject(ConfirmDialogService);
  protected readonly dialog = computed(() => this.service.active());
}
