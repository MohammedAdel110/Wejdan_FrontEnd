import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  Ban,
  FileSearch,
  LayoutDashboard,
  LogOut,
  LucideAngularModule,
  type LucideIconData,
  Menu,
  MessageSquareWarning,
  ShieldCheck,
  UserCog,
  Users,
  X,
} from 'lucide-angular';
import { AuthStore } from '../../core/auth';
import { LanguageService } from '../../core/i18n';
import { AuthSessionService } from '../../features/auth/data';
import { BdiDirective } from '../../shared/directives';
import {
  BrandLogoComponent,
  LanguageSwitcherComponent,
  SkipLinkComponent,
  ThemeToggleComponent,
} from '../../shared/ui';

interface SuperNavItem {
  readonly key: string;
  readonly path: string;
  readonly icon: LucideIconData;
}

interface SuperNavGroup {
  readonly sectionKey: string;
  readonly items: readonly SuperNavItem[];
}

@Component({
  selector: 'app-super-admin-layout',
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
  templateUrl: './super-admin-layout.component.html',
  styleUrl: './super-admin-layout.component.css',
})
export class SuperAdminLayoutComponent {
  protected readonly language = inject(LanguageService);
  protected readonly authStore = inject(AuthStore);
  private readonly authSession = inject(AuthSessionService);

  protected readonly ShieldIcon = ShieldCheck;
  protected readonly LogoutIcon = LogOut;
  protected readonly MenuIcon = Menu;
  protected readonly CloseIcon = X;

  protected readonly railOpen = signal(false);
  protected readonly signingOut = signal(false);

  protected readonly navGroups: readonly SuperNavGroup[] = [
    {
      sectionKey: 'layouts.superAdmin.sections.governance',
      items: [
        { key: 'layouts.superAdmin.nav.overview', path: '', icon: LayoutDashboard },
        { key: 'layouts.superAdmin.nav.staff', path: 'staff', icon: UserCog },
      ],
    },
    {
      sectionKey: 'layouts.superAdmin.sections.moderation',
      items: [
        { key: 'layouts.superAdmin.nav.customers', path: 'customers', icon: Users },
        { key: 'layouts.superAdmin.nav.blacklist', path: 'blacklist', icon: Ban },
        { key: 'layouts.superAdmin.nav.reviews', path: 'reviews', icon: MessageSquareWarning },
      ],
    },
    {
      sectionKey: 'layouts.superAdmin.sections.compliance',
      items: [{ key: 'layouts.superAdmin.nav.audit', path: 'audit', icon: FileSearch }],
    },
  ];

  protected onEscape(): void {
    if (this.railOpen()) {
      this.railOpen.set(false);
    }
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
