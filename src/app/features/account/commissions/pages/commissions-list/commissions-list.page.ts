import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, PLATFORM_ID, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ArrowRight, LucideAngularModule, Palette, Plus } from 'lucide-angular';
import { LanguageService } from '../../../../../core/i18n';
import { BdiDirective } from '../../../../../shared/directives';
import { CairoDatePipe, MoneyPipe } from '../../../../../shared/pipes';
import {
  UiBadgeComponent,
  UiEmptyStateComponent,
  UiErrorStateComponent,
  UiPaginationComponent,
  UiSkeletonComponent,
} from '../../../../../shared/ui';
import { CommissionsStore, commissionStatusKey, commissionStatusVariant } from '../../data';

/**
 * Customer Commissions List Page (`/:lang/account/commissions`, RenderMode.Client).
 */
@Component({
  selector: 'app-commissions-list-page',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoPipe,
    LucideAngularModule,
    BdiDirective,
    CairoDatePipe,
    MoneyPipe,
    UiBadgeComponent,
    UiEmptyStateComponent,
    UiErrorStateComponent,
    UiPaginationComponent,
    UiSkeletonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './commissions-list.page.html',
  styleUrl: './commissions-list.page.css',
})
export class CommissionsListPageComponent {
  protected readonly store = inject(CommissionsStore);
  protected readonly language = inject(LanguageService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  protected readonly PaletteIcon = Palette;
  protected readonly PlusIcon = Plus;
  protected readonly ArrowIcon = ArrowRight;

  protected readonly statusKey = commissionStatusKey;
  protected readonly statusVariant = commissionStatusVariant;

  constructor() {
    if (this.isBrowser) {
      void this.store.loadCommissions(this.store.page());
    }
  }

  protected onPageChange(nextPage: number): void {
    void this.store.loadCommissions(nextPage);
  }

  protected retry(): void {
    void this.store.loadCommissions(this.store.page());
  }
}
