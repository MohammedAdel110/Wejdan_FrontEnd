import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  ArrowUpRight,
  Bell,
  CheckCheck,
  CreditCard,
  LucideAngularModule,
  Package,
  Palette,
  ShieldAlert,
} from 'lucide-angular';
import { LanguageService } from '../../../../core/i18n';
import {
  type FormattedNotification,
  type NotificationCategory,
  type NotificationDto,
  type NotificationFilterMode,
  NotificationFormatterService,
  NotificationsStore,
} from '../../../../core/notifications';
import { BdiDirective } from '../../../../shared/directives';
import { CairoDatePipe } from '../../../../shared/pipes';
import {
  ToastService,
  UiBadgeComponent,
  UiButtonComponent,
  UiEmptyStateComponent,
  UiErrorStateComponent,
  UiPaginationComponent,
  UiSkeletonComponent,
} from '../../../../shared/ui';

interface NotificationViewItem {
  readonly raw: NotificationDto;
  readonly formatted: FormattedNotification;
}

/**
 * Persisted Live Notifications Inbox (`/:lang/account/notifications`, RenderMode.Client, `FR-NTF-01`).
 */
@Component({
  selector: 'app-notifications-page',
  standalone: true,
  imports: [
    TranslocoPipe,
    LucideAngularModule,
    BdiDirective,
    CairoDatePipe,
    UiBadgeComponent,
    UiButtonComponent,
    UiEmptyStateComponent,
    UiErrorStateComponent,
    UiPaginationComponent,
    UiSkeletonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './notifications.page.html',
  styleUrl: './notifications.page.css',
})
export class NotificationsPageComponent {
  protected readonly store = inject(NotificationsStore);
  protected readonly language = inject(LanguageService);
  private readonly formatter = inject(NotificationFormatterService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  protected readonly BellIcon = Bell;
  protected readonly CheckAllIcon = CheckCheck;
  protected readonly ArrowIcon = ArrowUpRight;

  protected readonly liveAnnouncement = signal('');

  protected readonly formattedItems = computed<readonly NotificationViewItem[]>(() => {
    const lang = this.language.lang();
    return this.store.visibleItems().map((raw) => ({
      raw,
      formatted: this.formatter.format(raw, lang),
    }));
  });

  constructor() {
    if (this.isBrowser) {
      void this.store.loadPage(this.store.page());
    }
  }

  protected setFilter(mode: NotificationFilterMode): void {
    this.store.setFilter(mode);
  }

  protected onPageChange(nextPage: number): void {
    void this.store.loadPage(nextPage);
  }

  protected retry(): void {
    void this.store.loadPage(this.store.page());
  }

  protected async onMarkAllRead(): Promise<void> {
    const ok = await this.store.markAllAsRead();
    if (ok) {
      const msg = this.transloco.translate('notifications.toast.allMarkedRead');
      this.toast.success(msg);
      this.liveAnnouncement.set(msg);
    } else {
      this.toast.error(this.transloco.translate('common.errorGeneric'));
    }
  }

  protected async onMarkItemRead(event: Event, item: NotificationViewItem): Promise<void> {
    event.stopPropagation();
    if (item.raw.isRead) {
      return;
    }
    const ok = await this.store.markAsRead(item.raw.id);
    if (ok) {
      this.liveAnnouncement.set(this.transloco.translate('notifications.a11y.markedRead'));
    }
  }

  protected async onOpenNotification(item: NotificationViewItem): Promise<void> {
    if (!item.raw.isRead) {
      void this.store.markAsRead(item.raw.id);
    }

    if (item.formatted.resolvedLink) {
      await this.router.navigateByUrl(item.formatted.resolvedLink);
    }
  }

  protected iconForCategory(category: NotificationCategory) {
    switch (category) {
      case 'order':
        return Package;
      case 'payment':
        return CreditCard;
      case 'commission':
        return Palette;
      case 'governance':
        return ShieldAlert;
      default:
        return Bell;
    }
  }
}
