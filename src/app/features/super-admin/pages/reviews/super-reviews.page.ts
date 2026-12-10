import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Eye, EyeOff, LucideAngularModule, RefreshCw, Star, Trash2 } from 'lucide-angular';
import { ReviewVisibility, type ReviewVisibilityValue } from '../../../../core/api';
import { LanguageService } from '../../../../core/i18n';
import { BdiDirective } from '../../../../shared/directives';
import { CairoDatePipe } from '../../../../shared/pipes';
import {
  ConfirmDialogService,
  UiBadgeComponent,
  UiButtonComponent,
  UiEmptyStateComponent,
  UiErrorStateComponent,
  UiFieldComponent,
  UiInputComponent,
  UiModalComponent,
  UiPaginationComponent,
  UiSelectComponent,
  UiTableComponent,
  UiTextareaComponent,
} from '../../../../shared/ui';
import {
  type AdminReviewDto,
  SuperReviewsStore,
  reviewVisibilityKey,
  reviewVisibilityVariant,
} from '../../data';

@Component({
  selector: 'app-super-reviews-page',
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
    UiFieldComponent,
    UiInputComponent,
    UiModalComponent,
    UiPaginationComponent,
    UiSelectComponent,
    UiTableComponent,
    UiTextareaComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './super-reviews.page.html',
  styleUrl: './super-reviews.page.css',
})
export class SuperReviewsPageComponent {
  protected readonly store = inject(SuperReviewsStore);
  protected readonly language = inject(LanguageService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmDialogService);
  private readonly transloco = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly ReviewVisibility = ReviewVisibility;
  protected readonly visibilityKey = reviewVisibilityKey;
  protected readonly visibilityVariant = reviewVisibilityVariant;

  protected readonly RefreshIcon = RefreshCw;
  protected readonly HideIcon = EyeOff;
  protected readonly RestoreIcon = Eye;
  protected readonly DeleteIcon = Trash2;
  protected readonly StarIcon = Star;

  protected readonly selectedVisibility = signal<ReviewVisibilityValue | null>(null);
  protected readonly selectedRating = signal<number | null>(null);
  protected readonly localSearch = signal('');
  protected readonly currentPage = signal(1);
  protected readonly currentPageSize = signal(25);
  protected readonly expandedIds = signal<ReadonlySet<string>>(new Set());

  protected readonly moderatingModal = signal<{
    readonly review: AdminReviewDto;
    readonly mode: 'hide' | 'delete';
  } | null>(null);
  protected readonly moderationReason = signal('');
  protected readonly moderationError = signal<string | null>(null);

  protected readonly visibilityChips: readonly {
    readonly value: ReviewVisibilityValue | null;
    readonly key: string;
  }[] = [
    { value: null, key: 'super.reviews.filters.all' },
    { value: ReviewVisibility.Visible, key: 'super.reviews.filters.visible' },
    { value: ReviewVisibility.Hidden, key: 'super.reviews.filters.hidden' },
    { value: ReviewVisibility.Deleted, key: 'super.reviews.filters.deleted' },
  ];

  protected readonly filteredItems = computed(() => {
    const q = this.localSearch().trim().toLowerCase();
    const list = this.store.items();
    if (!q) {
      return list;
    }
    return list.filter(
      (r) =>
        r.artworkTitleEn.toLowerCase().includes(q) ||
        r.artworkTitleAr.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        r.customerEmail.toLowerCase().includes(q) ||
        r.text.toLowerCase().includes(q),
    );
  });

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const visParam = params.get('visibility');
      const visibility: ReviewVisibilityValue | null =
        visParam === '0' || visParam === '1' || visParam === '2'
          ? (Number(visParam) as ReviewVisibilityValue)
          : null;
      const ratingParam = Number(params.get('rating'));
      const rating = ratingParam >= 1 && ratingParam <= 5 ? ratingParam : null;
      const page = Math.max(1, Number(params.get('page')) || 1);

      this.selectedVisibility.set(visibility);
      this.selectedRating.set(rating);
      this.currentPage.set(page);

      void this.store.load({
        visibility,
        rating,
        page,
        pageSize: this.currentPageSize(),
      });
    });
  }

  protected refresh(): void {
    void this.store.load({
      visibility: this.selectedVisibility(),
      rating: this.selectedRating(),
      page: this.currentPage(),
      pageSize: this.currentPageSize(),
    });
  }

  protected selectVisibility(visibility: ReviewVisibilityValue | null): void {
    this.syncParams(visibility, this.selectedRating(), 1);
  }

  protected onRatingChange(raw: string): void {
    const num = Number(raw);
    this.syncParams(this.selectedVisibility(), num >= 1 && num <= 5 ? num : null, 1);
  }

  protected onPageChange(page: number): void {
    this.syncParams(this.selectedVisibility(), this.selectedRating(), page);
  }

  protected onPageSizeChange(pageSize: number): void {
    this.currentPageSize.set(pageSize);
    void this.store.load({
      visibility: this.selectedVisibility(),
      rating: this.selectedRating(),
      page: 1,
      pageSize,
    });
  }

  protected artworkTitle(review: AdminReviewDto): string {
    return this.language.lang() === 'ar'
      ? review.artworkTitleAr || review.artworkTitleEn
      : review.artworkTitleEn || review.artworkTitleAr;
  }

  protected isExpanded(id: string): boolean {
    return this.expandedIds().has(id);
  }

  protected toggleExpanded(id: string): void {
    this.expandedIds.update((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  protected openModerationModal(review: AdminReviewDto, mode: 'hide' | 'delete'): void {
    this.moderatingModal.set({ review, mode });
    this.moderationReason.set('');
    this.moderationError.set(null);
  }

  protected closeModerationModal(): void {
    this.moderatingModal.set(null);
    this.moderationReason.set('');
    this.moderationError.set(null);
  }

  protected async submitModeration(): Promise<void> {
    const target = this.moderatingModal();
    if (!target) {
      return;
    }
    const trimmed = this.moderationReason().trim();
    if (!trimmed) {
      this.moderationError.set(this.transloco.translate('super.common.reasonRequired'));
      return;
    }

    const res =
      target.mode === 'hide'
        ? await this.store.hide(target.review.id, trimmed)
        : await this.store.softDelete(target.review.id, trimmed);

    if (res.ok) {
      this.closeModerationModal();
    } else if (res.errorMessage) {
      this.moderationError.set(res.errorMessage);
    }
  }

  protected async confirmRestore(review: AdminReviewDto): Promise<void> {
    const confirmed = await this.confirm.confirm({
      eyebrow: this.transloco.translate('super.reviews.confirm.restoreEyebrow'),
      title: this.transloco.translate('super.reviews.confirm.restoreTitle'),
      message: this.transloco.translate('super.reviews.confirm.restoreMessage'),
      confirmLabel: this.transloco.translate('super.reviews.confirm.restoreConfirm'),
      variant: 'primary',
    });
    if (confirmed) {
      await this.store.restore(review.id);
    }
  }

  private syncParams(
    visibility: ReviewVisibilityValue | null,
    rating: number | null,
    page: number,
  ): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        visibility: visibility !== null ? visibility : null,
        rating: rating ?? null,
        page: page > 1 ? page : null,
      },
      queryParamsHandling: 'merge',
    });
  }
}
