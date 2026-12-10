import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  ArrowLeft,
  Bell,
  LogOut,
  LucideAngularModule,
  Package,
  Palette,
  User,
} from 'lucide-angular';
import { AuthStore } from '../../core/auth';
import { LanguageService } from '../../core/i18n';
import { NotificationsStore } from '../../core/notifications';
import { AuthSessionService } from '../../features/auth/data';
import { BdiDirective } from '../../shared/directives';
import {
  BrandLogoComponent,
  LanguageSwitcherComponent,
  SkipLinkComponent,
  ThemeToggleComponent,
} from '../../shared/ui';

@Component({
  selector: 'app-account-layout',
  standalone: true,
  imports: [
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    TranslocoPipe,
    LucideAngularModule,
    BrandLogoComponent,
    LanguageSwitcherComponent,
    SkipLinkComponent,
    ThemeToggleComponent,
    BdiDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="account-shell">
      <app-skip-link targetId="account-main" />

      <header class="portal-header">
        <div class="gallery-container portal-header__inner">
          <div class="portal-header__start">
            <a [routerLink]="language.link()" [attr.aria-label]="'brand.name' | transloco">
              <app-brand-logo size="sm" />
            </a>
            <span class="portal-sep" aria-hidden="true"></span>
            <a class="portal-back" [routerLink]="language.link()">
              <lucide-icon
                [img]="BackIcon"
                [size]="15"
                class="icon-directional"
                aria-hidden="true"
              />
              <span>{{ 'layouts.account.backToGallery' | transloco }}</span>
            </a>
          </div>
          <div class="portal-header__end">
            <app-language-switcher [compact]="true" />
            <app-theme-toggle />
          </div>
        </div>
      </header>

      <div class="gallery-container account-body">
        <aside class="account-sidebar">
          <p class="gallery-eyebrow">{{ 'layouts.account.eyebrow' | transloco }}</p>
          <h2 class="account-sidebar__title">
            {{ authStore.user()?.fullName || ('layouts.account.title' | transloco) }}
          </h2>
          @if (authStore.user()?.email; as email) {
            <p class="account-sidebar__email">
              <bdi appBdi>{{ email }}</bdi>
            </p>
          }
          <hr class="gallery-hairline account-sidebar__rule" />
          <nav class="account-nav" [attr.aria-label]="'a11y.accountNav' | transloco">
            @for (item of navItems; track item.path) {
              <a
                class="account-nav__link"
                [routerLink]="language.link('account', item.path)"
                routerLinkActive="is-active"
                [attr.aria-label]="
                  item.path === 'notifications' && notificationsStore.unreadCount() > 0
                    ? ('a11y.notificationsLinkWithCount'
                      | transloco: { count: notificationsStore.unreadCount() })
                    : null
                "
              >
                <lucide-icon [img]="item.icon" [size]="17" [strokeWidth]="1.5" aria-hidden="true" />
                <span class="account-nav__label">{{ item.key | transloco }}</span>
                @if (item.path === 'notifications' && notificationsStore.hasUnread()) {
                  <span class="account-nav__badge tabular-nums" aria-hidden="true">
                    <bdi appBdi>{{ notificationsStore.badgeLabel() }}</bdi>
                  </span>
                }
              </a>
            }

            <hr class="gallery-hairline account-nav__rule" />

            <button
              type="button"
              class="account-nav__link account-nav__signout"
              [disabled]="signingOut()"
              (click)="signOut()"
            >
              <lucide-icon [img]="LogoutIcon" [size]="17" [strokeWidth]="1.5" aria-hidden="true" />
              <span>{{ 'auth.menu.signOut' | transloco }}</span>
            </button>
          </nav>
        </aside>

        <main id="account-main" class="account-main" tabindex="-1">
          <router-outlet />
        </main>
      </div>
    </div>
  `,
  styles: [
    `
      .account-shell {
        min-block-size: 100dvh;
        display: flex;
        flex-direction: column;
        background-color: var(--bg);
      }

      .portal-header {
        background-color: var(--bg);
        border-block-end: 1px solid var(--sand-hairline);
      }

      .portal-header__inner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        min-block-size: 4.5rem;
        gap: var(--space-4);
      }

      .portal-header__start,
      .portal-header__end {
        display: inline-flex;
        align-items: center;
        gap: var(--space-3);
      }

      .portal-sep {
        inline-size: 1px;
        block-size: 1.25rem;
        background-color: var(--sand-hairline);
      }

      .portal-back {
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
        color: var(--ink-muted);
        text-decoration: none;
        font-size: 0.875rem;
        transition: color var(--duration-fast) var(--ease-gallery);
      }

      .portal-back:hover {
        color: var(--brand-ribbon);
      }

      .account-body {
        flex: 1;
        display: grid;
        grid-template-columns: 1fr;
        gap: var(--space-8);
        padding-block: var(--space-10) var(--space-16);
      }

      .account-sidebar__title {
        margin-block-start: var(--space-2);
        font-size: 1.625rem;
        line-height: 1.2;
      }

      .account-sidebar__email {
        margin: var(--space-1) 0 0;
        font-size: 0.8125rem;
        color: var(--ink-muted);
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .account-sidebar__rule {
        margin-block: var(--space-5);
      }

      .account-nav__rule {
        margin-block: var(--space-3);
      }

      .account-nav__signout {
        inline-size: 100%;
        border: 0;
        border-inline-start: 2px solid transparent;
        background: transparent;
        font-family: var(--font-body);
        color: var(--danger);
        cursor: pointer;
        text-align: start;
      }

      .account-nav__signout:hover {
        color: var(--danger);
        background-color: var(--danger-soft);
      }

      .account-nav {
        display: flex;
        flex-direction: column;
        gap: var(--space-1);
      }

      .account-nav__link {
        display: flex;
        align-items: center;
        gap: var(--space-3);
        padding-block: var(--space-3);
        padding-inline: var(--space-3);
        color: var(--ink-muted);
        text-decoration: none;
        font-size: 0.9375rem;
        border-inline-start: 2px solid transparent;
        transition:
          color var(--duration-fast) var(--ease-gallery),
          background-color var(--duration-fast) var(--ease-gallery),
          border-color var(--duration-fast) var(--ease-gallery);
      }

      .account-nav__link:hover {
        color: var(--ink);
        background-color: var(--surface);
      }

      .account-nav__link.is-active {
        color: var(--brand-ribbon-deep);
        background-color: var(--brand-ribbon-soft);
        border-inline-start-color: var(--brand-ribbon);
      }

      .account-nav__label {
        flex: 1;
      }

      .account-nav__badge {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-inline-size: 1.375rem;
        block-size: 1.25rem;
        padding-inline: 0.375rem;
        border-radius: 999px;
        background-color: var(--brand-ribbon);
        color: var(--brand-ribbon-on);
        font-size: 0.6875rem;
        font-weight: 600;
      }

      @media (min-width: 64rem) {
        .account-body {
          grid-template-columns: 16.5rem 1fr;
          gap: var(--space-12);
        }

        .account-sidebar {
          border-inline-end: 1px solid var(--sand-hairline);
          padding-inline-end: var(--space-8);
        }
      }
    `,
  ],
})
export class AccountLayoutComponent {
  protected readonly language = inject(LanguageService);
  protected readonly authStore = inject(AuthStore);
  protected readonly notificationsStore = inject(NotificationsStore);
  private readonly authSession = inject(AuthSessionService);
  protected readonly BackIcon = ArrowLeft;
  protected readonly LogoutIcon = LogOut;

  protected readonly signingOut = signal(false);

  protected readonly navItems = [
    { key: 'nav.profile', path: 'profile', icon: User },
    { key: 'nav.orders', path: 'orders', icon: Package },
    { key: 'nav.myCommissions', path: 'commissions', icon: Palette },
    { key: 'nav.notifications', path: 'notifications', icon: Bell },
  ] as const;

  protected async signOut(): Promise<void> {
    if (this.signingOut()) {
      return;
    }
    this.signingOut.set(true);
    try {
      await this.authSession.signOut(false);
    } finally {
      this.signingOut.set(false);
    }
  }
}
