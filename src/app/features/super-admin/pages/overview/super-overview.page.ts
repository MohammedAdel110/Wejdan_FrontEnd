import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  LucideAngularModule,
  MessageSquareWarning,
  RefreshCw,
  UserCog,
} from 'lucide-angular';
import { LanguageService } from '../../../../core/i18n';
import { BdiDirective } from '../../../../shared/directives';
import { CairoDatePipe } from '../../../../shared/pipes';
import {
  UiBadgeComponent,
  UiButtonComponent,
  UiEmptyStateComponent,
  UiErrorStateComponent,
  UiSkeletonComponent,
  UiTableComponent,
} from '../../../../shared/ui';
import { SuperOverviewStore, auditActionVariant } from '../../data';

@Component({
  selector: 'app-super-overview-page',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoPipe,
    LucideAngularModule,
    BdiDirective,
    CairoDatePipe,
    UiBadgeComponent,
    UiButtonComponent,
    UiEmptyStateComponent,
    UiErrorStateComponent,
    UiSkeletonComponent,
    UiTableComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './super-overview.page.html',
  styleUrl: './super-overview.page.css',
})
export class SuperOverviewPageComponent {
  protected readonly store = inject(SuperOverviewStore);
  protected readonly language = inject(LanguageService);

  protected readonly StaffIcon = UserCog;
  protected readonly AlertIcon = AlertTriangle;
  protected readonly BanIcon = Ban;
  protected readonly ReviewIcon = MessageSquareWarning;
  protected readonly ArrowIcon = ArrowRight;
  protected readonly RefreshIcon = RefreshCw;

  protected readonly actionVariant = auditActionVariant;

  constructor() {
    void this.store.load();
  }

  protected refresh(): void {
    void this.store.load();
  }
}
