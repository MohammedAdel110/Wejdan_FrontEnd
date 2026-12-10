import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import {
  ArtworkAvailability,
  CatalogApiService,
  EditionType,
  FramingMode,
  PublicArtworkDetailDto,
  PublicArtworkMediaDto,
  PublicArtworkVariantDto,
  PublicReviewDto,
} from '../../../core/api';
import { AppHttpError, isAppHttpError } from '../../../core/error-handling';
import { CartStore } from '../../cart/data';

export const ARTWORK_REVIEWS_PAGE_SIZE = 10;

@Injectable()
export class ArtworkDetailStore {
  private readonly catalogApi = inject(CatalogApiService);
  private readonly cartStore = inject(CartStore);
  private readonly destroyRef = inject(DestroyRef);

  private readonly _artwork = signal<PublicArtworkDetailDto | null>(null);
  private readonly _loading = signal(false);
  private readonly _notFound = signal(false);
  private readonly _error = signal<AppHttpError | null>(null);
  private readonly _selectedVariantId = signal<string | null>(null);
  private readonly _isFramed = signal(false);
  private readonly _selectedMediaIndex = signal(0);

  private readonly _reviews = signal<readonly PublicReviewDto[]>([]);
  private readonly _reviewsPage = signal(1);
  private readonly _reviewsTotalCount = signal(0);
  private readonly _reviewsLoading = signal(false);
  private readonly _reviewsError = signal<AppHttpError | null>(null);

  private currentSlug: string | null = null;
  private artworkSub: Subscription | null = null;
  private reviewsSub: Subscription | null = null;

  readonly reviewsPageSize = ARTWORK_REVIEWS_PAGE_SIZE;

  readonly artwork = this._artwork.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly notFound = this._notFound.asReadonly();
  readonly error = this._error.asReadonly();
  readonly selectedVariantId = this._selectedVariantId.asReadonly();
  readonly isFramed = this._isFramed.asReadonly();
  readonly selectedMediaIndex = this._selectedMediaIndex.asReadonly();

  readonly reviews = this._reviews.asReadonly();
  readonly reviewsPage = this._reviewsPage.asReadonly();
  readonly reviewsTotalCount = this._reviewsTotalCount.asReadonly();
  readonly reviewsLoading = this._reviewsLoading.asReadonly();
  readonly reviewsError = this._reviewsError.asReadonly();

  readonly orderedMedia = computed<readonly PublicArtworkMediaDto[]>(() => {
    const media = this._artwork()?.media ?? [];
    return [...media].sort((a, b) => {
      if (a.isCover !== b.isCover) {
        return a.isCover ? -1 : 1;
      }
      return a.sortOrder - b.sortOrder;
    });
  });

  readonly activeMedia = computed<PublicArtworkMediaDto | null>(() => {
    const list = this.orderedMedia();
    if (list.length === 0) {
      return null;
    }
    const idx = Math.min(Math.max(0, this._selectedMediaIndex()), list.length - 1);
    return list[idx] ?? list[0] ?? null;
  });

  readonly isOriginal = computed(() => this._artwork()?.editionType === EditionType.Original);
  readonly isMultiCopy = computed(() => this._artwork()?.editionType === EditionType.MultiCopy);

  readonly isSoldOriginal = computed(() => {
    const art = this._artwork();
    if (!art) {
      return false;
    }
    return (
      art.isSoldOriginal ||
      (art.editionType === EditionType.Original && art.availability === ArtworkAvailability.Sold)
    );
  });

  readonly isReservedOriginal = computed(() => {
    const art = this._artwork();
    if (!art) {
      return false;
    }
    return (
      art.editionType === EditionType.Original && art.availability === ArtworkAvailability.Reserved
    );
  });

  readonly activeVariant = computed<PublicArtworkVariantDto | null>(() => {
    const art = this._artwork();
    if (!art || art.editionType !== EditionType.MultiCopy || art.variants.length === 0) {
      return null;
    }
    const selectedId = this._selectedVariantId();
    if (selectedId) {
      const matched = art.variants.find((v) => v.id === selectedId);
      if (matched) {
        return matched;
      }
    }
    return art.variants.find((v) => v.inStock && v.stock > 0) ?? art.variants[0] ?? null;
  });

  readonly isOutOfStockMultiCopy = computed(() => {
    const art = this._artwork();
    if (!art || art.editionType !== EditionType.MultiCopy) {
      return false;
    }
    return !art.variants.some((v) => v.inStock && v.stock > 0);
  });

  readonly canChooseFraming = computed(() => this._artwork()?.framingMode === FramingMode.Both);

  readonly effectiveWidthCm = computed(() => {
    const art = this._artwork();
    if (!art) {
      return 60;
    }
    if (art.editionType === EditionType.MultiCopy) {
      return this.activeVariant()?.widthCm ?? art.widthCm;
    }
    return art.widthCm;
  });

  readonly effectiveHeightCm = computed(() => {
    const art = this._artwork();
    if (!art) {
      return 80;
    }
    if (art.editionType === EditionType.MultiCopy) {
      return this.activeVariant()?.heightCm ?? art.heightCm;
    }
    return art.heightCm;
  });

  readonly baseDisplayPrice = computed(() => {
    const art = this._artwork();
    if (!art) {
      return 0;
    }
    if (art.editionType === EditionType.MultiCopy) {
      return this.activeVariant()?.price ?? art.basePrice;
    }
    return art.basePrice;
  });

  readonly activeFramingSurcharge = computed(() => {
    const art = this._artwork();
    if (!art) {
      return 0;
    }
    if (art.editionType === EditionType.MultiCopy) {
      return this.activeVariant()?.framingSurcharge ?? art.framingSurcharge;
    }
    return art.framingSurcharge;
  });

  /**
   * Exact parity with `Gallery.Domain.Entities.Artwork.PriceFor`:
   * - Unframed: base price
   * - Framed: base price + framing surcharge
   * - Both: base price + (isFramed ? framing surcharge : 0)
   */
  readonly livePrice = computed(() => {
    const art = this._artwork();
    if (!art) {
      return 0;
    }
    const base = this.baseDisplayPrice();
    const surcharge = this.activeFramingSurcharge();

    if (art.framingMode === FramingMode.Unframed) {
      return base;
    }
    if (art.framingMode === FramingMode.Framed) {
      return base + surcharge;
    }
    return this._isFramed() ? base + surcharge : base;
  });

  readonly isStaffAccount = this.cartStore.isStaffAccount;

  readonly canPurchase = computed(() => {
    const art = this._artwork();
    if (!art || this.isStaffAccount()) {
      return false;
    }
    if (art.editionType === EditionType.Original) {
      return art.availability === ArtworkAvailability.Available;
    }
    const variant = this.activeVariant();
    return Boolean(variant && variant.inStock && variant.stock > 0);
  });

  readonly isOriginalAlreadyInBag = computed(() => {
    const art = this._artwork();
    if (!art || art.editionType !== EditionType.Original) {
      return false;
    }
    return this.cartStore.hasOriginalInBag(art.id);
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.artworkSub?.unsubscribe();
      this.reviewsSub?.unsubscribe();
    });
  }

  /**
   * Loads an artwork detail record by slug and then fetches page 1 of its verified reviews.
   * When `preserveSelection` is true (e.g. language toggle), keeps valid variant/framing/slide state.
   */
  loadBySlug(slug: string, preserveSelection = false): void {
    const cleanSlug = slug.trim();
    if (!cleanSlug) {
      this._artwork.set(null);
      this._notFound.set(true);
      this._error.set(null);
      this._loading.set(false);
      return;
    }

    this.currentSlug = cleanSlug;
    this.artworkSub?.unsubscribe();
    this.reviewsSub?.unsubscribe();

    this._loading.set(true);
    this._notFound.set(false);
    this._error.set(null);

    if (!preserveSelection) {
      this._artwork.set(null);
      this._selectedVariantId.set(null);
      this._isFramed.set(false);
      this._selectedMediaIndex.set(0);
      this._reviews.set([]);
      this._reviewsPage.set(1);
      this._reviewsTotalCount.set(0);
      this._reviewsError.set(null);
    }

    this.artworkSub = this.catalogApi.getArtworkBySlug(cleanSlug).subscribe({
      next: (dto) => {
        this._artwork.set(dto);
        this._loading.set(false);
        this._notFound.set(false);
        this._error.set(null);
        this.initializeSelectionForArtwork(dto, preserveSelection);

        const targetReviewPage = preserveSelection ? this._reviewsPage() : 1;
        this.loadReviews(dto.id, targetReviewPage);
      },
      error: (err: unknown) => {
        this._loading.set(false);
        this._artwork.set(null);

        if (this.isNotFoundError(err)) {
          this._notFound.set(true);
          this._error.set(null);
          return;
        }

        this._notFound.set(false);
        this._error.set(
          isAppHttpError(err)
            ? err
            : {
                status: 0,
                code: 'NETWORK_ERROR',
                message: 'Unable to load artwork.',
                fieldErrors: {},
                extensions: {},
              },
        );
      },
    });
  }

  retry(): void {
    if (this.currentSlug) {
      this.loadBySlug(this.currentSlug, false);
    }
  }

  onLanguageChanged(): void {
    if (this.currentSlug) {
      this.loadBySlug(this.currentSlug, true);
    }
  }

  selectVariant(variantId: string): void {
    const art = this._artwork();
    if (!art || art.editionType !== EditionType.MultiCopy) {
      return;
    }
    const target = art.variants.find((v) => v.id === variantId);
    if (!target || !target.inStock || target.stock <= 0) {
      return;
    }
    this._selectedVariantId.set(target.id);
  }

  setFramed(framed: boolean): void {
    const art = this._artwork();
    if (!art) {
      return;
    }
    if (art.framingMode === FramingMode.Unframed) {
      this._isFramed.set(false);
      return;
    }
    if (art.framingMode === FramingMode.Framed) {
      this._isFramed.set(true);
      return;
    }
    this._isFramed.set(framed);
  }

  selectMedia(index: number): void {
    const count = this.orderedMedia().length;
    if (count === 0) {
      this._selectedMediaIndex.set(0);
      return;
    }
    const clamped = Math.min(Math.max(0, Math.floor(index)), count - 1);
    this._selectedMediaIndex.set(clamped);
  }

  loadReviews(artworkId?: string, page = 1): void {
    const id = artworkId ?? this._artwork()?.id;
    if (!id) {
      return;
    }

    const safePage = Math.max(1, Math.floor(page));
    this.reviewsSub?.unsubscribe();
    this._reviewsLoading.set(true);
    this._reviewsError.set(null);
    this._reviewsPage.set(safePage);

    this.reviewsSub = this.catalogApi
      .getArtworkReviews(id, safePage, ARTWORK_REVIEWS_PAGE_SIZE)
      .subscribe({
        next: (response) => {
          this._reviews.set(response.items ?? []);
          this._reviewsPage.set(response.page || safePage);
          this._reviewsTotalCount.set(response.totalCount ?? 0);
          this._reviewsLoading.set(false);
        },
        error: (err: unknown) => {
          this._reviewsLoading.set(false);
          this._reviewsError.set(
            isAppHttpError(err)
              ? err
              : {
                  status: 0,
                  code: 'NETWORK_ERROR',
                  message: 'Unable to load reviews.',
                  fieldErrors: {},
                  extensions: {},
                },
          );
        },
      });
  }

  retryReviews(): void {
    this.loadReviews(this._artwork()?.id, this._reviewsPage());
  }

  private initializeSelectionForArtwork(
    dto: PublicArtworkDetailDto,
    preserveSelection: boolean,
  ): void {
    // Variant selection
    if (dto.editionType === EditionType.MultiCopy) {
      const existingId = preserveSelection ? this._selectedVariantId() : null;
      const preserved = existingId
        ? dto.variants.find((v) => v.id === existingId && v.inStock && v.stock > 0)
        : null;
      const firstAvailable = dto.variants.find((v) => v.inStock && v.stock > 0);
      const fallback = dto.variants[0] ?? null;
      this._selectedVariantId.set(preserved?.id ?? firstAvailable?.id ?? fallback?.id ?? null);
    } else {
      this._selectedVariantId.set(null);
    }

    // Framing selection
    if (dto.framingMode === FramingMode.Framed) {
      this._isFramed.set(true);
    } else if (dto.framingMode === FramingMode.Unframed) {
      this._isFramed.set(false);
    } else if (!preserveSelection) {
      this._isFramed.set(false);
    }

    // Media index bounds
    if (!preserveSelection) {
      this._selectedMediaIndex.set(0);
    } else {
      const count = dto.media.length;
      if (this._selectedMediaIndex() >= count) {
        this._selectedMediaIndex.set(0);
      }
    }
  }

  private isNotFoundError(err: unknown): boolean {
    if (isAppHttpError(err)) {
      return err.status === 404 || err.code === 'ARTWORK_NOT_FOUND';
    }
    if (typeof err === 'object' && err !== null && 'status' in err) {
      return (err as { status?: number }).status === 404;
    }
    return false;
  }
}
