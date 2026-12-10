import { Injectable, computed, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import {
  type AppHttpError,
  ErrorTranslationService,
  isAppHttpError,
} from '../../../core/error-handling';
import { ToastService } from '../../../shared/ui';
import type { AdminCategoryDto, SaveCategoryRequest } from './admin-catalog.models';
import { AdminCategoriesApiService } from './admin-categories-api.service';
import type { AdminMutationResult } from './admin-orders.store';

/**
 * Signal-based store for Store Admin Categories CRUD & drag/keyboard reorder (`FR-CAT-05`).
 */
@Injectable({ providedIn: 'root' })
export class AdminCategoriesStore {
  private readonly api = inject(AdminCategoriesApiService);
  private readonly errorTranslator = inject(ErrorTranslationService);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);

  private readonly _categories = signal<readonly AdminCategoryDto[]>([]);
  private readonly _loading = signal(false);
  private readonly _error = signal<AppHttpError | null>(null);
  private readonly _initialized = signal(false);
  private readonly _saving = signal(false);
  private readonly _deletingId = signal<string | null>(null);
  private readonly _reordering = signal(false);

  readonly categories = this._categories.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();
  readonly initialized = this._initialized.asReadonly();
  readonly saving = this._saving.asReadonly();
  readonly deletingId = this._deletingId.asReadonly();
  readonly reordering = this._reordering.asReadonly();

  readonly isEmpty = computed(
    () =>
      this._initialized() && !this._loading() && !this._error() && this._categories().length === 0,
  );

  async ensureLoaded(): Promise<void> {
    if (this._initialized() && this._categories().length > 0) {
      return;
    }
    await this.load({ silent: false });
  }

  async load(options?: { readonly silent?: boolean }): Promise<void> {
    const silent = options?.silent ?? false;
    if (!silent) {
      this._loading.set(true);
      this._error.set(null);
    }

    try {
      const items = await firstValueFrom(this.api.list());
      this._categories.set([...items].sort((a, b) => a.sortOrder - b.sortOrder));
      this._initialized.set(true);
      this._error.set(null);
    } catch (err: unknown) {
      if (!silent) {
        this._error.set(this.toAppError(err));
      }
    } finally {
      if (!silent) {
        this._loading.set(false);
      }
    }
  }

  async create(request: SaveCategoryRequest): Promise<AdminMutationResult> {
    if (this._saving()) {
      return { ok: false };
    }
    this._saving.set(true);
    try {
      const created = await firstValueFrom(this.api.create(request));
      this._categories.update((list) =>
        [...list, created].sort((a, b) => a.sortOrder - b.sortOrder),
      );
      this._initialized.set(true);
      this.toast.success(this.transloco.translate('admin.categories.createdToast'));
      return { ok: true };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      this.toast.error(message);
      return { ok: false, errorMessage: message };
    } finally {
      this._saving.set(false);
    }
  }

  async update(id: string, request: SaveCategoryRequest): Promise<AdminMutationResult> {
    if (this._saving()) {
      return { ok: false };
    }
    this._saving.set(true);
    try {
      const updated = await firstValueFrom(this.api.update(id, request));
      this._categories.update((list) =>
        list
          .map((item) => (item.id === updated.id ? updated : item))
          .sort((a, b) => a.sortOrder - b.sortOrder),
      );
      this.toast.success(this.transloco.translate('admin.categories.updatedToast'));
      return { ok: true };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      this.toast.error(message);
      return { ok: false, errorMessage: message };
    } finally {
      this._saving.set(false);
    }
  }

  async delete(id: string): Promise<AdminMutationResult> {
    if (this._deletingId() !== null) {
      return { ok: false };
    }
    this._deletingId.set(id);
    try {
      await firstValueFrom(this.api.delete(id));
      this._categories.update((list) => list.filter((item) => item.id !== id));
      this.toast.success(this.transloco.translate('admin.categories.deletedToast'));
      return { ok: true };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      this.toast.error(message);
      return { ok: false, errorMessage: message };
    } finally {
      this._deletingId.set(null);
    }
  }

  async reorder(orderedIds: readonly string[]): Promise<AdminMutationResult> {
    if (this._reordering() || orderedIds.length === 0) {
      return { ok: false };
    }

    const previous = this._categories();
    const byId = new Map(previous.map((c) => [c.id, c]));
    const optimistic = orderedIds
      .map((id, idx) => {
        const item = byId.get(id);
        return item ? { ...item, sortOrder: idx } : null;
      })
      .filter((c): c is AdminCategoryDto => c !== null);

    this._categories.set(optimistic);
    this._reordering.set(true);

    try {
      const persisted = await firstValueFrom(this.api.reorder(orderedIds));
      this._categories.set([...persisted].sort((a, b) => a.sortOrder - b.sortOrder));
      this.toast.success(this.transloco.translate('admin.categories.reorderedToast'));
      return { ok: true };
    } catch (err: unknown) {
      this._categories.set(previous);
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      this.toast.error(message);
      return { ok: false, errorMessage: message };
    } finally {
      this._reordering.set(false);
    }
  }

  private toAppError(err: unknown): AppHttpError {
    if (isAppHttpError(err)) {
      return err;
    }
    return {
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Unable to communicate with the gallery server.',
      fieldErrors: {},
      extensions: {},
    };
  }
}
