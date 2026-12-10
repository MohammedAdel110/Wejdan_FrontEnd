import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { Info, LucideAngularModule, Star } from 'lucide-angular';
import { ReviewVisibility } from '../../../../../core/api';
import { LanguageService } from '../../../../../core/i18n';
import { BdiDirective } from '../../../../../shared/directives';
import { UiButtonComponent, UiModalComponent } from '../../../../../shared/ui';
import type { CustomerReviewListItemDto } from '../../data';

export interface ReviewSubmitPayload {
  readonly rating: number;
  readonly text: string;
}

const MAX_REVIEW_LENGTH = 1000;
const STAR_VALUES = [1, 2, 3, 4, 5] as const;

/**
 * Accessible Verified Buyer Review Modal (`FR-REV-01`, `BR-43`).
 * Supports keyboard-navigable 1–5 star radiogroup, plain-text review body (<= 1000 chars),
 * and explicit edit-moderation notice.
 */
@Component({
  selector: 'app-review-form-modal',
  standalone: true,
  imports: [
    FormsModule,
    TranslocoPipe,
    LucideAngularModule,
    BdiDirective,
    UiButtonComponent,
    UiModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-modal
      [(open)]="open"
      [eyebrow]="'orders.reviews.eyebrow' | transloco"
      [title]="
        (isEditMode() ? 'orders.reviews.editTitle' : 'orders.reviews.writeTitle') | transloco
      "
      size="sm"
      (closed)="onModalClosed()"
    >
      <form class="rf-form" (ngSubmit)="onSubmit()">
        <p class="rf-artwork-title">{{ artworkTitle() }}</p>

        <div class="rf-field">
          <span id="review-stars-label" class="rf-label">
            {{ 'orders.reviews.ratingLabel' | transloco }}
          </span>
          <div class="rf-stars" role="radiogroup" aria-labelledby="review-stars-label">
            @for (star of starValues; track star) {
              <button
                type="button"
                role="radio"
                class="rf-star-btn"
                [class.is-filled]="star <= (hoveredRating() || rating())"
                [attr.aria-checked]="rating() === star"
                [attr.tabindex]="rating() === star || (rating() === 0 && star === 1) ? 0 : -1"
                [attr.aria-label]="'orders.reviews.starAria' | transloco: { count: star }"
                (mouseenter)="hoveredRating.set(star)"
                (mouseleave)="hoveredRating.set(0)"
                (keydown)="onStarsKeydown($event)"
                (click)="selectRating(star)"
              >
                <lucide-icon [img]="StarIcon" [size]="24" [strokeWidth]="1.5" aria-hidden="true" />
              </button>
            }
            @if (rating() > 0) {
              <span class="rf-rating-value tabular-nums">
                <bdi appBdi>{{ rating() }} / 5</bdi>
              </span>
            }
          </div>
          @if (validationError()) {
            <p class="rf-error" role="alert">{{ validationError()! | transloco }}</p>
          }
        </div>

        <div class="rf-field">
          <div class="rf-label-row">
            <label for="verified-review-text" class="rf-label">
              {{ 'orders.reviews.textLabel' | transloco }}
            </label>
            <span
              class="rf-counter tabular-nums"
              [class.rf-counter--over]="text().length > maxLength"
            >
              <bdi appBdi>{{ text().length }} / {{ maxLength }}</bdi>
            </span>
          </div>
          <textarea
            id="verified-review-text"
            name="reviewText"
            class="rf-textarea"
            rows="4"
            [maxlength]="maxLength"
            [ngModel]="text()"
            (ngModelChange)="text.set($event)"
            [placeholder]="'orders.reviews.textPlaceholder' | transloco"
          ></textarea>
        </div>

        @if (isEditMode()) {
          <div class="rf-notice" role="note">
            <lucide-icon [img]="InfoIcon" [size]="15" [strokeWidth]="1.6" aria-hidden="true" />
            <span>
              {{
                (isHiddenReview() ? 'orders.reviews.hiddenEditNotice' : 'orders.reviews.editNotice')
                  | transloco
              }}
            </span>
          </div>
        }

        @if (serverError()) {
          <div class="rf-server-error" role="alert">
            {{ serverError() }}
          </div>
        }
      </form>

      <div uiModalFooter class="rf-footer">
        <ui-button variant="secondary" size="md" [disabled]="submitting()" (pressed)="close()">
          {{ 'common.cancel' | transloco }}
        </ui-button>
        <ui-button
          variant="primary"
          size="md"
          [loading]="submitting()"
          [disabled]="!canSubmit()"
          (pressed)="onSubmit()"
        >
          {{ (isEditMode() ? 'orders.reviews.saveChanges' : 'orders.reviews.submit') | transloco }}
        </ui-button>
      </div>
    </ui-modal>
  `,
  styles: `
    .rf-form {
      display: flex;
      flex-direction: column;
      gap: var(--space-5);
    }

    .rf-artwork-title {
      margin: 0;
      font-family: var(--font-display);
      font-size: 1.125rem;
      color: var(--ink);
      padding-block-end: var(--space-3);
      border-block-end: 1px solid var(--sand-hairline);
    }

    .rf-field {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
    }

    .rf-label-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
    }

    .rf-label {
      font-size: 0.8125rem;
      font-weight: 600;
      color: var(--ink);
    }

    .rf-counter {
      font-size: 0.75rem;
      color: var(--ink-muted);
    }

    .rf-counter--over {
      color: var(--danger);
      font-weight: 600;
    }

    .rf-stars {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
    }

    .rf-star-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      inline-size: 2.5rem;
      block-size: 2.5rem;
      padding: 0;
      border: 1px solid transparent;
      border-radius: var(--radius-xs);
      background: transparent;
      color: var(--sand-strong);
      cursor: pointer;
      transition:
        color var(--duration-fast) var(--ease-gallery),
        background-color var(--duration-fast) var(--ease-gallery);
    }

    .rf-star-btn:hover,
    .rf-star-btn.is-filled {
      color: var(--brand-ribbon);
    }

    .rf-star-btn.is-filled ::ng-deep svg {
      fill: currentColor;
    }

    .rf-star-btn:focus-visible {
      outline: 2px solid var(--brand-ribbon-ring);
      outline-offset: 2px;
    }

    .rf-rating-value {
      margin-inline-start: var(--space-2);
      font-size: 0.875rem;
      font-weight: 600;
      color: var(--ink);
    }

    .rf-textarea {
      inline-size: 100%;
      padding: var(--space-3);
      border: 1px solid var(--sand-strong);
      border-radius: var(--radius-xs);
      background-color: var(--bg);
      color: var(--ink);
      font-family: var(--font-body);
      font-size: 0.9375rem;
      line-height: 1.6;
      resize: vertical;
    }

    .rf-textarea:focus {
      outline: none;
      border-color: var(--brand-ribbon);
      box-shadow: 0 0 0 3px var(--brand-ribbon-soft);
    }

    .rf-notice {
      display: flex;
      align-items: flex-start;
      gap: var(--space-2);
      padding: var(--space-3);
      border: 1px solid var(--sand-hairline);
      border-radius: var(--radius-xs);
      background-color: var(--surface);
      color: var(--ink-muted);
      font-size: 0.8125rem;
      line-height: 1.5;
    }

    .rf-error {
      margin: 0;
      font-size: 0.8125rem;
      color: var(--danger);
    }

    .rf-server-error {
      padding: var(--space-3);
      border: 1px solid var(--danger-border);
      border-radius: var(--radius-xs);
      background-color: var(--danger-soft);
      color: var(--danger);
      font-size: 0.8125rem;
    }

    .rf-footer {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: var(--space-3);
      inline-size: 100%;
    }
  `,
})
export class ReviewFormModalComponent {
  private readonly language = inject(LanguageService);

  readonly open = model(false);
  readonly artworkTitle = input('');
  readonly existingReview = input<CustomerReviewListItemDto | null>(null);
  readonly submitting = input(false);
  readonly serverError = input<string | null>(null);

  readonly submitted = output<ReviewSubmitPayload>();

  protected readonly StarIcon = Star;
  protected readonly InfoIcon = Info;
  protected readonly starValues = STAR_VALUES;
  protected readonly maxLength = MAX_REVIEW_LENGTH;

  protected readonly rating = signal(0);
  protected readonly hoveredRating = signal(0);
  protected readonly text = signal('');
  protected readonly validationError = signal<string | null>(null);

  protected readonly isEditMode = computed(() => this.existingReview() !== null);
  protected readonly isHiddenReview = computed(
    () => this.existingReview()?.visibility === ReviewVisibility.Hidden,
  );

  protected readonly canSubmit = computed(
    () =>
      !this.submitting() &&
      this.rating() >= 1 &&
      this.rating() <= 5 &&
      this.text().length <= MAX_REVIEW_LENGTH,
  );

  constructor() {
    effect(() => {
      const isOpen = this.open();
      const existing = this.existingReview();
      if (isOpen) {
        this.rating.set(existing?.rating ?? 0);
        this.text.set(existing?.text ?? '');
        this.hoveredRating.set(0);
        this.validationError.set(null);
      }
    });
  }

  protected selectRating(value: number): void {
    this.rating.set(value);
    this.validationError.set(null);
  }

  protected onStarsKeydown(event: KeyboardEvent): void {
    const isRtl = this.language.isRtl();
    const increaseKey = isRtl ? 'ArrowLeft' : 'ArrowRight';
    const decreaseKey = isRtl ? 'ArrowRight' : 'ArrowLeft';

    if (event.key === increaseKey || event.key === 'ArrowUp') {
      event.preventDefault();
      this.selectRating(Math.min(5, Math.max(1, this.rating() + 1)));
    } else if (event.key === decreaseKey || event.key === 'ArrowDown') {
      event.preventDefault();
      this.selectRating(Math.max(1, (this.rating() || 2) - 1));
    } else if (event.key === 'Home') {
      event.preventDefault();
      this.selectRating(1);
    } else if (event.key === 'End') {
      event.preventDefault();
      this.selectRating(5);
    }
  }

  protected onSubmit(): void {
    if (this.rating() < 1 || this.rating() > 5) {
      this.validationError.set('orders.reviews.ratingRequired');
      return;
    }
    if (this.text().length > MAX_REVIEW_LENGTH) {
      this.validationError.set('orders.reviews.textTooLong');
      return;
    }
    this.validationError.set(null);
    this.submitted.emit({
      rating: this.rating(),
      text: this.text().trim(),
    });
  }

  protected close(): void {
    this.open.set(false);
  }

  protected onModalClosed(): void {
    this.validationError.set(null);
  }
}
