import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  Image,
  LayoutDashboard,
  Layers,
  LogOut,
  LucideAngularModule,
  type LucideIconData,
  Menu,
  Package,
  Palette,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Truck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-angular';
import { AuthStore } from '../../core/auth';
import { LanguageService } from '../../core/i18n';
import { AdminLiveService } from '../../features/admin/data/admin-live.service';
import { AuthSessionService } from '../../features/auth/data';
import { BdiDirective } from '../../shared/directives';
import {
  BrandLogoComponent,
  LanguageSwitcherComponent,
  SkipLinkComponent,
  ThemeToggleComponent,
} from '../../shared/ui';

interface AdminNavItem {
  readonly key: string;
  readonly path: string;
  readonly icon: LucideIconData;
}

interface AdminNavGroup {
  readonly sectionKey: string;
  readonly items: readonly AdminNavItem[];
}

@Component({
  selector: 'app-admin-layout',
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
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
  templateUrl: './admin-layout.component.html',
  styleUrl: './admin-layout.component.css',
})
export class AdminLayoutComponent {
  protected readonly language = inject(LanguageService);
  protected readonly authStore = inject(AuthStore);
  protected readonly adminLive = inject(AdminLiveService);
  private readonly authSession = inject(AuthSessionService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly MenuIcon = Menu;
  protected readonly CloseIcon = X;
  protected readonly LogoutIcon = LogOut;
  protected readonly VolumeOnIcon = Volume2;
  protected readonly VolumeOffIcon = VolumeX;

  protected readonly railOpen = signal(false);
  protected readonly signingOut = signal(false);

  protected readonly connectionState = this.adminLive.connectionState;

  protected readonly connectionLabelKey = computed(() => {
    switch (this.connectionState()) {
      case 'connected':
        return 'layouts.admin.connection.connected';
      case 'connecting':
        return 'layouts.admin.connection.connecting';
      case 'reconnecting':
        return 'layouts.admin.connection.reconnecting';
      case 'disconnected':
      default:
        return 'layouts.admin.connection.disconnected';
    }
  });

  protected readonly navGroups: readonly AdminNavGroup[] = [
    {
      sectionKey: 'layouts.admin.sections.operations',
      items: [
        { key: 'layouts.admin.nav.dashboard', path: '', icon: LayoutDashboard },
        { key: 'layouts.admin.nav.orders', path: 'orders', icon: Package },
        { key: 'layouts.admin.nav.commissions', path: 'commissions', icon: Palette },
      ],
    },
    {
      sectionKey: 'layouts.admin.sections.catalog',
      items: [
        { key: 'layouts.admin.nav.artworks', path: 'artworks', icon: Image },
        { key: 'layouts.admin.nav.categories', path: 'categories', icon: Layers },
        { key: 'layouts.admin.nav.mediums', path: 'mediums', icon: SlidersHorizontal },
      ],
    },
    {
      sectionKey: 'layouts.admin.sections.commerce',
      items: [
        { key: 'layouts.admin.nav.promos', path: 'promos', icon: Tag },
        { key: 'layouts.admin.nav.shipping', path: 'shipping', icon: Truck },
        { key: 'layouts.admin.nav.storefront', path: 'storefront', icon: Sparkles },
        { key: 'layouts.admin.nav.settings', path: 'settings', icon: Settings },
      ],
    },
  ];

  constructor() {
    this.adminLive.activate();
    this.destroyRef.onDestroy(() => {
      this.adminLive.deactivate();
    });
  }

  protected onEscape(): void {
    if (this.railOpen()) {
      this.railOpen.set(false);
    }
  }

  protected toggleSound(): void {
    this.adminLive.toggleSound();
  }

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
