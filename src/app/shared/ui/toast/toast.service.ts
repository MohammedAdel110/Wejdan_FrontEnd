import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export interface ToastAction {
  readonly label: string;
  readonly route?: readonly string[];
  readonly callback?: () => void;
}

export interface ToastOptions {
  readonly message: string;
  readonly title?: string;
  readonly variant?: ToastVariant;
  /** Auto-dismiss delay in ms. Pass `0` for a persistent toast until manually dismissed. */
  readonly durationMs?: number;
  readonly action?: ToastAction;
}

export interface ToastItem {
  readonly id: string;
  readonly message: string;
  readonly title?: string;
  readonly variant: ToastVariant;
  readonly durationMs: number;
  readonly action?: ToastAction;
}

const DEFAULT_DURATION_MS = 5000;
const MAX_VISIBLE_TOASTS = 5;

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly _toasts = signal<readonly ToastItem[]>([]);
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  private seq = 0;

  readonly toasts = this._toasts.asReadonly();

  show(options: ToastOptions): string {
    const id = `toast-${++this.seq}`;
    const item: ToastItem = {
      id,
      message: options.message,
      title: options.title,
      variant: options.variant ?? 'info',
      durationMs: options.durationMs ?? DEFAULT_DURATION_MS,
      action: options.action,
    };

    this._toasts.update((list) => {
      const next = [...list, item];
      if (next.length > MAX_VISIBLE_TOASTS) {
        const dropped = next.slice(0, next.length - MAX_VISIBLE_TOASTS);
        for (const old of dropped) {
          this.clearTimer(old.id);
        }
        return next.slice(next.length - MAX_VISIBLE_TOASTS);
      }
      return next;
    });

    if (this.isBrowser && item.durationMs > 0) {
      const timer = setTimeout(() => this.dismiss(id), item.durationMs);
      this.timers.set(id, timer);
    }

    return id;
  }

  info(message: string, options?: Omit<ToastOptions, 'message' | 'variant'>): string {
    return this.show({ ...options, message, variant: 'info' });
  }

  success(message: string, options?: Omit<ToastOptions, 'message' | 'variant'>): string {
    return this.show({ ...options, message, variant: 'success' });
  }

  warning(message: string, options?: Omit<ToastOptions, 'message' | 'variant'>): string {
    return this.show({ ...options, message, variant: 'warning' });
  }

  error(message: string, options?: Omit<ToastOptions, 'message' | 'variant'>): string {
    return this.show({ ...options, message, variant: 'error' });
  }

  dismiss(id: string): void {
    this.clearTimer(id);
    this._toasts.update((list) => list.filter((item) => item.id !== id));
  }

  clear(): void {
    for (const id of this.timers.keys()) {
      this.clearTimer(id);
    }
    this._toasts.set([]);
  }

  private clearTimer(id: string): void {
    const timer = this.timers.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
  }
}
