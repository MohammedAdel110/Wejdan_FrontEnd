import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  Bell,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  LucideAngularModule,
  Package,
  Palette,
  ShieldCheck,
  User,
} from 'lucide-angular';
import { AuthStore } from '../../core/auth';
import { LanguageService } from '../../core/i18n';
import { NotificationsStore } from '../../core/notifications';
import { AuthSessionService } from '../../features/auth/data';
import { BdiDirective } from '../../shared/directives';

/**
 * Accessible header account button & role-aware dropdown menu for `StorefrontLayoutComponent`.
 * Renders a direct `/:lang/sign-in` link when anonymous, and a keyboard-dismissible menu when signed in.
 */
@Component({
  selector: 'app-header-account-menu',
  standalone: true,
  imports: [RouterLink, TranslocoPipe, LucideAngularModule, BdiDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'closeMenu()',
    '(document:click)': 'onDocumentClick($event)',
  },
  template: `
    @if (authStore.isAuthenticated()) {
      <div class="acc-wrap">
        <button
          type="button"
          class="acc-trigger"
          [class.is-active]="menuOpen()"
          [attr.aria-expanded]="menuOpen()"
          aria-haspopup="menu"
          aria-controls="header-account-menu"
          [attr.aria-label]="'a11y.accountMenu' | transloco"
          (click)="toggleMenu()"
        >
          <span class="acc-avatar" aria-hidden="true">{{ userInitial() }}</span>
          <lucide-icon [img]="ChevronIcon" [size]="14" [strokeWidth]="1.6" aria-hidden="true" />
        </button>

        @if (menuOpen()) {
          <div
            id="header-account-menu"
            class="acc-menu"
            role="menu"
            [attr.aria-label]="'a11y.accountMenu' | transloco"
          >
            <div class="acc-menu__header">
              <p class="acc-menu__role">{{ userRoleKey() | transloco }}</p>
              <p class="acc-menu__name">
                {{ authStore.user()?.fullName || authStore.user()?.email }}
              </p>
              <p class="acc-menu__email">
                <bdi appBdi>{{ authStore.user()?.email }}</bdi>
              </p>
            </div>

            <hr class="gallery-hairline" />

            <div class="acc-menu__items">
              @if (authStore.isCustomer()) {
                <a
                  class="acc-menu__item"
                  role="menuitem"
                  [routerLink]="language.link('account', 'profile')"
                  (click)="closeMenu()"
                >
                  <lucide-icon
                    [img]="AccountIcon"
                    [size]="15"
                    [strokeWidth]="1.5"
                    aria-hidden="true"
                  />
                  <span>{{ 'nav.profile' | transloco }}</span>
                </a>
                <a
                  class="acc-menu__item"
                  role="menuitem"
                  [routerLink]="language.link('account', 'orders')"
                  (click)="closeMenu()"
                >
                  <lucide-icon
                    [img]="OrdersIcon"
                    [size]="15"
                    [strokeWidth]="1.5"
                    aria-hidden="true"
                  />
                  <span>{{ 'nav.orders' | transloco }}</span>
                </a>
                <a
                  class="acc-menu__item"
                  role="menuitem"
                  [routerLink]="language.link('account', 'commissions')"
                  (click)="closeMenu()"
                >
                  <lucide-icon
                    [img]="CommissionsIcon"
                    [size]="15"
                    [strokeWidth]="1.5"
                    aria-hidden="true"
                  />
                  <span>{{ 'nav.myCommissions' | transloco }}</span>
                </a>
                <a
                  class="acc-menu__item"
                  role="menuitem"
                  [routerLink]="language.link('account', 'notifications')"
                  (click)="closeMenu()"
                >
                  <lucide-icon
                    [img]="NotificationsIcon"
                    [size]="15"
                    [strokeWidth]="1.5"
                    aria-hidden="true"
                  />
                  <span class="acc-menu__label">{{ 'nav.notifications' | transloco }}</span>
                  @if (notificationsStore.hasUnread()) {
                    <span class="acc-menu__badge tabular-nums">
                      <bdi appBdi>{{ notificationsStore.badgeLabel() }}</bdi>
                    </span>
                  }
                </a>
              } @else if (authStore.isStoreAdmin()) {
                <a
                  class="acc-menu__item"
                  role="menuitem"
                  [routerLink]="language.link('admin')"
                  (click)="closeMenu()"
                >
                  <lucide-icon
                    [img]="AdminIcon"
                    [size]="15"
                    [strokeWidth]="1.5"
                    aria-hidden="true"
                  />
                  <span>{{ 'auth.menu.adminDashboard' | transloco }}</span>
                </a>
              } @else if (authStore.isSuperAdmin()) {
                <a
                  class="acc-menu__item"
                  role="menuitem"
                  [routerLink]="language.link('super')"
                  (click)="closeMenu()"
                >
                  <lucide-icon
                    [img]="SuperIcon"
                    [size]="15"
                    [strokeWidth]="1.5"
                    aria-hidden="true"
                  />
                  <span>{{ 'auth.menu.superAdminPanel' | transloco }}</span>
                </a>
              }
            </div>

            <hr class="gallery-hairline" />

            <div class="acc-menu__footer">
              <button
                type="button"
                class="acc-menu__item acc-menu__item--danger"
                role="menuitem"
                [disabled]="signingOut()"
                (click)="signOut()"
              >
                <lucide-icon
                  [img]="LogoutIcon"
                  [size]="15"
                  [strokeWidth]="1.5"
                  aria-hidden="true"
                />
                <span>{{ 'auth.menu.signOut' | transloco }}</span>
              </button>
            </div>
          </div>
        }
      </div>
    } @else {
      <a
        class="acc-signin-btn"
        [routerLink]="language.link('sign-in')"
        [attr.aria-label]="'nav.signIn' | transloco"
      >
        <lucide-icon [img]="AccountIcon" [size]="18" [strokeWidth]="1.5" aria-hidden="true" />
      </a>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
    }

    .acc-wrap {
      position: relative;
      display: inline-flex;
      align-items: center;
    }

    .acc-signin-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      inline-size: 2.375rem;
      block-size: 2.375rem;
      color: var(--ink);
      text-decoration: none;
      border-radius: var(--radius-xs);
      transition:
        color var(--duration-fast) var(--ease-gallery),
        background-color var(--duration-fast) var(--ease-gallery);
    }

    .acc-signin-btn:hover {
      color: var(--brand-ribbon);
      background-color: var(--brand-ribbon-soft);
    }

    .acc-trigger {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
      block-size: 2.375rem;
      padding-inline: 0.375rem 0.5rem;
      border: 1px solid var(--sand-hairline);
      border-radius: var(--radius-xs);
      background-color: var(--surface-elevated);
      color: var(--ink);
      cursor: pointer;
      transition:
        border-color var(--duration-fast) var(--ease-gallery),
        color var(--duration-fast) var(--ease-gallery);
    }

    .acc-trigger:hover,
    .acc-trigger.is-active {
      border-color: var(--brand-ribbon);
      color: var(--brand-ribbon-deep);
    }

    .acc-avatar {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      inline-size: 1.625rem;
      block-size: 1.625rem;
      border-radius: 50%;
      background-color: var(--brand-ribbon);
      color: var(--brand-ribbon-on);
      font-size: 0.75rem;
      font-weight: 600;
    }

    .acc-menu {
      position: absolute;
      inset-block-start: calc(100% + var(--space-2));
      inset-inline-end: 0;
      z-index: 55;
      inline-size: min(17.5rem, calc(100vw - 2rem));
      background-color: var(--surface-elevated);
      border: 1px solid var(--sand-strong);
      border-radius: var(--radius-xs);
      box-shadow: var(--card-shadow-hover);
      overflow: hidden;
    }

    .acc-menu__header {
      padding: var(--space-4);
      background-color: var(--surface);
    }

    .acc-menu__role {
      margin: 0;
      font-size: 0.6875rem;
      font-weight: 600;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--brand-ribbon-deep);
    }

    :host-context([lang='ar']) .acc-menu__role {
      letter-spacing: 0;
      text-transform: none;
    }

    .acc-menu__name {
      margin: var(--space-1) 0 0;
      font-size: 0.9375rem;
      font-weight: 600;
      color: var(--ink);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .acc-menu__email {
      margin: 0.125rem 0 0;
      font-size: 0.75rem;
      color: var(--ink-muted);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .acc-menu__items,
    .acc-menu__footer {
      display: flex;
      flex-direction: column;
      padding-block: var(--space-2);
    }

    .acc-menu__item {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      inline-size: 100%;
      padding-block: var(--space-2);
      padding-inline: var(--space-4);
      border: 0;
      background: transparent;
      color: var(--ink);
      font-family: var(--font-body);
      font-size: 0.875rem;
      text-align: start;
      text-decoration: none;
      cursor: pointer;
      transition:
        background-color var(--duration-fast) var(--ease-gallery),
        color var(--duration-fast) var(--ease-gallery);
    }

    .acc-menu__item:hover {
      background-color: var(--surface);
      color: var(--brand-ribbon-deep);
    }

    .acc-menu__item--danger {
      color: var(--danger);
    }

    .acc-menu__item--danger:hover {
      background-color: var(--danger-soft);
      color: var(--danger);
    }

    .acc-menu__label {
      flex: 1;
    }

    .acc-menu__badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-inline-size: 1.25rem;
      block-size: 1.125rem;
      padding-inline: 0.3125rem;
      border-radius: 999px;
      background-color: var(--brand-ribbon);
      color: var(--brand-ribbon-on);
      font-size: 0.6875rem;
      font-weight: 600;
    }
  `,
})
export class HeaderAccountMenuComponent {
  protected readonly language = inject(LanguageService);
  protected readonly authStore = inject(AuthStore);
  protected readonly notificationsStore = inject(NotificationsStore);
  private readonly authSession = inject(AuthSessionService);
  private readonly hostRef = inject(ElementRef<HTMLElement>);

  readonly opened = output<void>();

  protected readonly AccountIcon = User;
  protected readonly ChevronIcon = ChevronDown;
  protected readonly OrdersIcon = Package;
  protected readonly CommissionsIcon = Palette;
  protected readonly NotificationsIcon = Bell;
  protected readonly AdminIcon = LayoutDashboard;
  protected readonly SuperIcon = ShieldCheck;
  protected readonly LogoutIcon = LogOut;

  protected readonly menuOpen = signal(false);
  protected readonly signingOut = signal(false);

  protected readonly userInitial = computed(() => {
    const user = this.authStore.user();
    const source = (user?.fullName || user?.email || '').trim();
    return source ? source.charAt(0).toUpperCase() : '';
  });

  protected readonly userRoleKey = computed(() => {
    if (this.authStore.isSuperAdmin()) {
      return 'auth.roles.superAdmin';
    }
    if (this.authStore.isStoreAdmin()) {
      return 'auth.roles.storeAdmin';
    }
    return 'auth.roles.customer';
  });

  closeMenu(): void {
    if (this.menuOpen()) {
      this.menuOpen.set(false);
    }
  }

  protected toggleMenu(): void {
    const next = !this.menuOpen();
    this.menuOpen.set(next);
    if (next) {
      this.opened.emit();
    }
  }

  protected onDocumentClick(event: MouseEvent): void {
    if (!this.menuOpen()) {
      return;
    }
    if (!this.hostRef.nativeElement.contains(event.target as Node)) {
      this.closeMenu();
    }
  }

  protected async signOut(): Promise<void> {
    if (this.signingOut()) {
      return;
    }
    this.signingOut.set(true);
    this.closeMenu();
    try {
      await this.authSession.signOut(false);
    } finally {
      this.signingOut.set(false);
    }
  }
}
