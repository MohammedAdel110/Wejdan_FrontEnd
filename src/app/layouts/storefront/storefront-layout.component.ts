import { A11yModule } from '@angular/cdk/a11y';
import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  ArrowRight,
  Bell,
  LogOut,
  LucideAngularModule,
  Menu,
  Search,
  ShoppingBag,
  X,
} from 'lucide-angular';
import { filter } from 'rxjs';
import { CatalogApiService } from '../../core/api';
import { AuthStore } from '../../core/auth';
import { LanguageService } from '../../core/i18n';
import { MotionService } from '../../core/motion';
import { NotificationsStore } from '../../core/notifications';
import { AuthSessionService } from '../../features/auth/data';
import { CartStore } from '../../features/cart/data';
import { BdiDirective } from '../../shared/directives';
import {
  BrandLogoComponent,
  LanguageSwitcherComponent,
  SkipLinkComponent,
  ThemeToggleComponent,
} from '../../shared/ui';
import { HeaderAccountMenuComponent } from './header-account-menu.component';

@Component({
  selector: 'app-storefront-layout',
  standalone: true,
  imports: [
    A11yModule,
    FormsModule,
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
    HeaderAccountMenuComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
  templateUrl: './storefront-layout.component.html',
  styleUrl: './storefront-layout.component.css',
})
export class StorefrontLayoutComponent {
  protected readonly language = inject(LanguageService);
  protected readonly authStore = inject(AuthStore);
  protected readonly cartStore = inject(CartStore);
  protected readonly notificationsStore = inject(NotificationsStore);
  private readonly authSession = inject(AuthSessionService);
  private readonly catalogApi = inject(CatalogApiService);
  private readonly motion = inject(MotionService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly platformId = inject(PLATFORM_ID);

  private readonly searchInputRef = viewChild<ElementRef<HTMLInputElement>>('headerSearchInput');
  private readonly accountMenuRef = viewChild(HeaderAccountMenuComponent);

  protected readonly MenuIcon = Menu;
  protected readonly CloseIcon = X;
  protected readonly BagIcon = ShoppingBag;
  protected readonly BellIcon = Bell;
  protected readonly SearchIcon = Search;
  protected readonly ArrowIcon = ArrowRight;
  protected readonly LogoutIcon = LogOut;

  protected readonly drawerOpen = signal(false);
  protected readonly searchOpen = signal(false);
  protected readonly signingOut = signal(false);
  protected readonly searchTerm = signal('');
  protected readonly scrolled = signal(false);
  protected readonly currentUrl = signal(this.router.url);
  protected readonly currentYear = new Date().getFullYear();

  protected readonly userRoleKey = computed(() => {
    if (this.authStore.isSuperAdmin()) {
      return 'auth.roles.superAdmin';
    }
    if (this.authStore.isStoreAdmin()) {
      return 'auth.roles.storeAdmin';
    }
    return 'auth.roles.customer';
  });

  protected readonly storeIntro = this.catalogApi.storeIntro;

  protected readonly isHomeRoute = computed(() => {
    const clean = (this.currentUrl().split('?')[0]?.split('#')[0] ?? '').replace(/\/+$/, '');
    return clean === '' || clean === '/en' || clean === '/ar';
  });

  protected readonly isHeaderTransparent = computed(
    () => this.isHomeRoute() && !this.scrolled() && !this.searchOpen() && !this.drawerOpen(),
  );

  protected readonly navItems = [
    { key: 'nav.gallery', path: 'store' },
    { key: 'nav.commissions', path: 'commission/new' },
    { key: 'nav.about', path: 'about' },
  ] as const;

  constructor() {
    const sub = this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event) => {
        this.currentUrl.set(event.urlAfterRedirects);
        this.closeDrawer();
        this.closeSearch();
        this.accountMenuRef()?.closeMenu();
      });

    this.destroyRef.onDestroy(() => sub.unsubscribe());

    afterNextRender(() => {
      const releaseSmoothScroll = this.motion.acquireSmoothScroll();
      this.destroyRef.onDestroy(() => releaseSmoothScroll());

      if (isPlatformBrowser(this.platformId)) {
        const updateScroll = () => {
          this.scrolled.set(window.scrollY > 36);
        };
        updateScroll();
        window.addEventListener('scroll', updateScroll, { passive: true });
        this.destroyRef.onDestroy(() => window.removeEventListener('scroll', updateScroll));
      }
    });
  }

  protected onEscape(): void {
    if (this.searchOpen()) {
      this.closeSearch();
      return;
    }
    if (this.drawerOpen()) {
      this.closeDrawer();
    }
  }

  protected onAccountMenuOpened(): void {
    this.closeSearch();
    this.closeDrawer();
  }

  protected async signOut(): Promise<void> {
    if (this.signingOut()) {
      return;
    }
    this.signingOut.set(true);
    this.closeDrawer();
    try {
      await this.authSession.signOut(false);
    } finally {
      this.signingOut.set(false);
    }
  }

  protected toggleSearch(): void {
    if (this.searchOpen()) {
      this.closeSearch();
      return;
    }
    this.closeDrawer();
    this.accountMenuRef()?.closeMenu();
    this.searchOpen.set(true);
    if (isPlatformBrowser(this.platformId)) {
      queueMicrotask(() => this.searchInputRef()?.nativeElement.focus());
    }
  }

  protected closeSearch(): void {
    if (!this.searchOpen()) {
      return;
    }
    this.searchOpen.set(false);
  }

  protected submitSearch(): void {
    const query = this.searchTerm().trim();
    this.closeSearch();
    void this.router.navigate(this.language.link('store'), {
      queryParams: query ? { search: query } : {},
    });
  }

  protected toggleDrawer(): void {
    const next = !this.drawerOpen();
    if (next) {
      this.closeSearch();
    }
    this.drawerOpen.set(next);
    this.syncBodyScrollLock(next);
  }

  protected closeDrawer(): void {
    if (!this.drawerOpen()) {
      return;
    }
    this.drawerOpen.set(false);
    this.syncBodyScrollLock(false);
  }

  private syncBodyScrollLock(locked: boolean): void {
    if (isPlatformBrowser(this.platformId)) {
      document.body.style.overflow = locked ? 'hidden' : '';
    }
  }
}
