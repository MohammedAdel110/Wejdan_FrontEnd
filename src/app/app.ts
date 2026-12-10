import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { UiConfirmDialogHostComponent } from './shared/ui/confirm-dialog/ui-confirm-dialog-host.component';
import { UiToastContainerComponent } from './shared/ui/toast/ui-toast-container.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, UiToastContainerComponent, UiConfirmDialogHostComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <router-outlet />
    <ui-toast-container />
    <ui-confirm-dialog-host />
  `,
})
export class App {}
