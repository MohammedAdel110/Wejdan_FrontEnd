import { Injectable, signal } from '@angular/core';
import { Observable, from } from 'rxjs';
import { UiButtonVariant } from '../button/ui-button.component';

export interface ConfirmDialogOptions {
  readonly title: string;
  readonly message: string;
  readonly eyebrow?: string;
  readonly confirmLabel?: string;
  readonly cancelLabel?: string;
  readonly variant?: Extract<UiButtonVariant, 'primary' | 'danger' | 'accent'>;
  readonly closeOnBackdrop?: boolean;
}

export interface ActiveConfirmDialog {
  readonly options: ConfirmDialogOptions;
  readonly resolve: (confirmed: boolean) => void;
}

/**
 * Promise / Observable-based editorial confirmation dialog service.
 * Rendered by `<ui-confirm-dialog-host />` mounted once at the application root.
 */
@Injectable({ providedIn: 'root' })
export class ConfirmDialogService {
  private readonly _active = signal<ActiveConfirmDialog | null>(null);
  readonly active = this._active.asReadonly();

  confirm(options: ConfirmDialogOptions): Promise<boolean> {
    const existing = this._active();
    if (existing) {
      existing.resolve(false);
    }

    return new Promise<boolean>((resolve) => {
      this._active.set({ options, resolve });
    });
  }

  confirm$(options: ConfirmDialogOptions): Observable<boolean> {
    return from(this.confirm(options));
  }

  complete(confirmed: boolean): void {
    const current = this._active();
    if (!current) {
      return;
    }
    this._active.set(null);
    current.resolve(confirmed);
  }
}
