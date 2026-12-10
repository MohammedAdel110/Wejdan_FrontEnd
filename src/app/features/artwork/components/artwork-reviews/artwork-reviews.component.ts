import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LucideAngularModule, MessageSquareQuote, ShieldCheck } from 'lucide-angular';
import { PublicReviewDto } from '../../../../core/api';
import { AppHttpError } from '../../../../core/error-handling';
import { BdiDirective } from '../../../../shared/directives';
import { CairoDatePipe } from '../../../../shared/pipes';
import {
  UiEmptyStateComponent,
  UiErrorStateComponent,
  UiPaginationComponent,
  UiSkeletonComponent,
} from '../../../../shared/ui';

@Component({
  selector: 'app-artwork-reviews',
  standalone: true,
  imports: [
    TranslocoPipe,
    LucideAngularModule,
    BdiDirective,
    CairoDatePipe,
    UiEmptyStateComponent,
    UiErrorStateComponent,
    UiPaginationComponent,
    UiSkeletonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './artwork-reviews.component.html',
  styleUrl: './artwork-reviews.component.css',
})
export class ArtworkReviewsComponent {
  readonly ratingAverage = input(0);
  readonly ratingCount = input(0);
  readonly reviews = input<readonly PublicReviewDto[]>([]);
  readonly page = input(1);
  readonly pageSize = input(10);
  readonly totalCount = input(0);
  readonly loading = input(false);
  readonly error = input<AppHttpError | null>(null);

  readonly pageChange = output<number>();
  readonly retry = output<void>();

  protected readonly VerifiedIcon = ShieldCheck;
  protected readonly EmptyQuoteIcon = MessageSquareQuote;

  protected readonly stars = [1, 2, 3, 4, 5] as const;
  protected readonly skeletonSlots = [1, 2, 3] as const;

  protected readonly formattedAverage = computed(() => {
    const avg = this.ratingAverage();
    return Number.isFinite(avg) && avg > 0 ? avg.toFixed(1) : '0.0';
  });

  protected readonly roundedStars = computed(() => Math.round(this.ratingAverage()));

  protected readonly effectiveCount = computed(() =>
    Math.max(this.ratingCount(), this.totalCount()),
  );

  protected readonly showPagination = computed(() => this.totalCount() > this.pageSize());
}
