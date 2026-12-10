import { isPlatformBrowser } from '@angular/common';
import {
  DestroyRef,
  Injectable,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { AuthStore } from '../auth/auth.store';
import { type AppHttpError, isAppHttpError } from '../error-handling';
import { LanguageService } from '../i18n/language.service';
import { RealtimeNotificationEvent, RealtimeService } from '../signalr';
import { NotificationFormatterService } from './notification-formatter.service';
import type { NotificationDto } from './notification.models';
import { NotificationsApiService } from './notifications-api.service';

export type NotificationFilterMode = 'all' | 'unread';

const DEFAULT_PAGE_SIZE = 20;

/**
 * Shared live notifications store (`FR-NTF-01`).
 * - Automatically bootstraps persisted notifications & unread badge when `AuthStore` authenticates.
 * - Subscribes to `RealtimeService.notificationAdded$` (live prepend, unread increment, localized toast)
 *   and `RealtimeService.reconnected$` (silent sync after reconnect).
 * - Clears all user state cleanly on logout.
 */
@Injectable({ providedIn: 'root' })
export class NotificationsStore {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly api = inject(NotificationsApiService);
  private readonly authStore = inject(AuthStore);
  private readonly realtime = inject(RealtimeService);
  private readonly formatter = inject(NotificationFormatterService);
  private readonly language = inject(LanguageService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly _items = signal<readonly NotificationDto[]>([]);
  private readonly _unreadCount = signal(0);
  private readonly _page = signal(1);
  private readonly _pageSize = signal(DEFAULT_PAGE_SIZE);
  private readonly _totalCount = signal(0);
  private readonly _loading = signal(false);
  private readonly _markingAll = signal(false);
  private readonly _markingIds = signal<ReadonlySet<string>>(new Set());
  private readonly _error = signal<AppHttpError | null>(null);
  private readonly _filter = signal<NotificationFilterMode>('all');
  private readonly _initialized = signal(false);

  readonly items = this._items.asReadonly();
  readonly unreadCount = this._unreadCount.asReadonly();
  readonly page = this._page.asReadonly();
  readonly pageSize = this._pageSize.asReadonly();
  readonly totalCount = this._totalCount.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly markingAll = this._markingAll.asReadonly();
  readonly error = this._error.asReadonly();
  readonly filter = this._filter.asReadonly();
  readonly initialized = this._initialized.asReadonly();

  readonly hasUnread = computed(() => this._unreadCount() > 0);

  readonly badgeLabel = computed(() => {
    const count = this._unreadCount();
    if (count <= 0) {
      return '';
    }
    return count > 99 ? '99+' : String(count);
  });

  readonly visibleItems = computed(() => {
    const list = this._items();
    return this._filter() === 'unread' ? list.filter((item) => !item.isRead) : list;
  });

  private lastAuthUserId: string | null = null;

  constructor() {
    effect(() => {
      const authenticated = this.authStore.isAuthenticated();
      const userId = this.authStore.user()?.id ?? null;

      if (!this.isBrowser) {
        return;
      }

      if (authenticated && userId) {
        if (this.lastAuthUserId !== userId) {
          this.lastAuthUserId = userId;
          void this.loadPage(1, { silent: false });
        }
      } else {
        if (this.lastAuthUserId !== null || this._initialized() || this._items().length > 0) {
          this.lastAuthUserId = null;
          this.reset();
        }
      }
    });

    const addedSub = this.realtime.notificationAdded$.subscribe((event) => {
      this.handleRealtimeNotification(event);
    });

    const reconnectedSub = this.realtime.reconnected$.subscribe(() => {
      if (this.isBrowser && this.authStore.isAuthenticated()) {
        void this.loadPage(this._page(), { silent: true });
      }
    });

    this.destroyRef.onDestroy(() => {
      addedSub.unsubscribe();
      reconnectedSub.unsubscribe();
    });
  }

  setFilter(mode: NotificationFilterMode): void {
    this._filter.set(mode);
  }

  isMarking(notificationId: string): boolean {
    return this._markingIds().has(notificationId);
  }

  async loadPage(
    page = this._page(),
    options?: { readonly silent?: boolean; readonly pageSize?: number },
  ): Promise<void> {
    if (!this.authStore.isAuthenticated()) {
      return;
    }

    const silent = options?.silent ?? false;
    const size = options?.pageSize ?? this._pageSize();

    if (!silent) {
      this._loading.set(true);
      this._error.set(null);
    }

    try {
      const response = await firstValueFrom(this.api.list(page, size));
      if (!this.authStore.isAuthenticated()) {
        return;
      }
      this._items.set(response.items);
      this._page.set(response.page);
      this._pageSize.set(response.pageSize);
      this._totalCount.set(response.totalCount);
      this._unreadCount.set(Math.max(0, response.unreadCount));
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

  async markAsRead(notificationId: string): Promise<boolean> {
    const existing = this._items().find((item) => item.id === notificationId);
    if (existing?.isRead || this._markingIds().has(notificationId)) {
      return true;
    }

    const nextMarking = new Set(this._markingIds());
    nextMarking.add(notificationId);
    this._markingIds.set(nextMarking);

    const readAt = new Date().toISOString();
    const previousItems = this._items();
    const previousUnread = this._unreadCount();

    // Optimistic state update
    this._items.set(
      previousItems.map((item) =>
        item.id === notificationId ? { ...item, isRead: true, readAtUtc: readAt } : item,
      ),
    );
    this._unreadCount.set(Math.max(0, previousUnread - 1));

    try {
      const result = await firstValueFrom(this.api.markRead(notificationId));
      this._unreadCount.set(Math.max(0, result.unreadCount));
      return true;
    } catch {
      this._items.set(previousItems);
      this._unreadCount.set(previousUnread);
      return false;
    } finally {
      const cleaned = new Set(this._markingIds());
      cleaned.delete(notificationId);
      this._markingIds.set(cleaned);
    }
  }

  async markAllAsRead(): Promise<boolean> {
    if (this._markingAll() || this._unreadCount() === 0) {
      return true;
    }

    this._markingAll.set(true);
    const previousItems = this._items();
    const previousUnread = this._unreadCount();
    const readAt = new Date().toISOString();

    this._items.set(
      previousItems.map((item) =>
        item.isRead ? item : { ...item, isRead: true, readAtUtc: readAt },
      ),
    );
    this._unreadCount.set(0);

    try {
      const result = await firstValueFrom(this.api.markAllRead());
      this._unreadCount.set(Math.max(0, result.unreadCount));
      return true;
    } catch {
      this._items.set(previousItems);
      this._unreadCount.set(previousUnread);
      return false;
    } finally {
      this._markingAll.set(false);
    }
  }

  reset(): void {
    this._items.set([]);
    this._unreadCount.set(0);
    this._page.set(1);
    this._totalCount.set(0);
    this._loading.set(false);
    this._markingAll.set(false);
    this._markingIds.set(new Set());
    this._error.set(null);
    this._filter.set('all');
    this._initialized.set(false);
  }

  private handleRealtimeNotification(event: RealtimeNotificationEvent): void {
    if (!this.authStore.isAuthenticated()) {
      return;
    }

    const dto: NotificationDto = {
      id: event.id,
      type: event.type,
      title: event.title,
      body: event.body,
      paramsJson: event.paramsJson,
      link: event.link,
      isRead: event.isRead,
      readAtUtc: event.readAtUtc,
      createdAtUtc: event.createdAtUtc,
    };

    const existing = this._items();
    const alreadyPresent = existing.some((item) => item.id === dto.id);

    if (!alreadyPresent) {
      if (this._page() === 1) {
        const nextList = [dto, ...existing].slice(0, this._pageSize());
        this._items.set(nextList);
      }
      this._totalCount.update((count) => count + 1);
      if (!dto.isRead) {
        this._unreadCount.update((count) => count + 1);
      }
    }

    const formatted = this.formatter.format(dto, this.language.lang());
    this.toast.info(formatted.body, {
      title: formatted.title,
      durationMs: 5500,
    });
  }

  private toAppError(err: unknown): AppHttpError {
    if (isAppHttpError(err)) {
      return err;
    }
    return {
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Unable to load notifications.',
      fieldErrors: {},
      extensions: {},
    };
  }
}
