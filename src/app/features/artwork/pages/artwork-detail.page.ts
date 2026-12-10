import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  ArrowRight,
  Check,
  ChevronRight,
  Clock,
  Info,
  LucideAngularModule,
  Palette,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-angular';
import { FramingMode } from '../../../core/api';
import { AppLanguage, LanguageService } from '../../../core/i18n';
import { GsapContext, MotionService } from '../../../core/motion';
import { SeoService } from '../../../core/seo';
import { BdiDirective } from '../../../shared/directives';
import { MoneyPipe } from '../../../shared/pipes';
import {
  ToastService,
  UiBadgeComponent,
  UiButtonComponent,
  UiErrorStateComponent,
  UiSkeletonComponent,
} from '../../../shared/ui';
import { CartStore } from '../../cart/data';
import { ArtworkGalleryComponent } from '../components/artwork-gallery/artwork-gallery.component';
import { ArtworkReviewsComponent } from '../components/artwork-reviews/artwork-reviews.component';
import { ArtworkWallPreviewComponent } from '../components/artwork-wall-preview/artwork-wall-preview.component';
import { ArtworkZoomModalComponent } from '../components/artwork-zoom-modal/artwork-zoom-modal.component';
import { ArtworkDetailStore } from '../data/artwork-detail.store';
import { FRAME_BORDER_CM, formatCmValue } from '../utils/wall-preview.math';

@Component({
  selector: 'app-artwork-detail-page',
  standalone: true,
  providers: [ArtworkDetailStore],
  imports: [
    RouterLink,
    TranslocoPipe,
    LucideAngularModule,
    BdiDirective,
    MoneyPipe,
    UiBadgeComponent,
    UiButtonComponent,
    UiErrorStateComponent,
    UiSkeletonComponent,
    ArtworkGalleryComponent,
    ArtworkWallPreviewComponent,
    ArtworkZoomModalComponent,
    ArtworkReviewsComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './artwork-detail.page.html',
  styleUrl: './artwork-detail.page.css',
})
export class ArtworkDetailPageComponent {
  protected readonly store = inject(ArtworkDetailStore);
  protected readonly cartStore = inject(CartStore);
  protected readonly language = inject(LanguageService);
  private readonly route = inject(ActivatedRoute);
  private readonly seo = inject(SeoService);
  private readonly transloco = inject(TranslocoService);
  private readonly toast = inject(ToastService);
  private readonly motion = inject(MotionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly pageHostRef = viewChild<ElementRef<HTMLElement>>('artworkPageRoot');
  private readonly wallPreviewSectionRef = viewChild<ElementRef<HTMLElement>>('wallPreviewSection');
  private readonly reviewsSectionRef = viewChild<ElementRef<HTMLElement>>('reviewsSection');

  protected readonly FramingMode = FramingMode;
  protected readonly BagIcon = ShoppingBag;
  protected readonly CheckIcon = Check;
  protected readonly ArrowIcon = ArrowRight;
  protected readonly CrumbSepIcon = ChevronRight;
  protected readonly ClockIcon = Clock;
  protected readonly InfoIcon = Info;
  protected readonly ProvenanceIcon = ShieldCheck;
  protected readonly CommissionIcon = Palette;

  protected readonly zoomModalOpen = signal(false);
  protected readonly addingToBag = signal(false);
  protected readonly activeSlug = signal('');

  protected readonly dimensionsText = computed(
    () =>
      `${formatCmValue(this.store.effectiveWidthCm())} × ${formatCmValue(this.store.effectiveHeightCm())} cm`,
  );

  protected readonly framedDimensionsText = computed(() => {
    const w = this.store.effectiveWidthCm() + FRAME_BORDER_CM * 2;
    const h = this.store.effectiveHeightCm() + FRAME_BORDER_CM * 2;
    return `${formatCmValue(w)} × ${formatCmValue(h)} cm`;
  });

  protected readonly formattedRatingAverage = computed(() => {
    const avg = this.store.artwork()?.ratingAverage ?? 0;
    return avg > 0 ? avg.toFixed(1) : '0.0';
  });

  protected readonly wallImageUrl = computed(() => {
    const active = this.store.activeMedia();
    if (!active) {
      return null;
    }
    const candidate = active.detailUrl || active.cardUrl || active.thumbUrl;
    return candidate && candidate.trim().length > 0 ? candidate.trim() : null;
  });

  private lastLang: AppLanguage | null = null;
  private gsapCtx: GsapContext | null = null;

  constructor() {
    const paramSub = this.route.paramMap.subscribe((params) => {
      const slug = params.get('slug') ?? '';
      this.activeSlug.set(slug);
      this.zoomModalOpen.set(false);
      this.store.loadBySlug(slug, false);
    });

    this.destroyRef.onDestroy(() => {
      paramSub.unsubscribe();
      this.gsapCtx?.revert();
      this.seo.clearJsonLd();
    });

    // Reload localized payload when language toggles in-place
    effect(() => {
      const lang = this.language.lang();
      if (this.lastLang !== null && this.lastLang !== lang) {
        this.store.onLanguageChanged();
      }
      this.lastLang = lang;
    });

    // Synchronize SSR/browser meta tags & Schema.org Product JSON-LD
    effect(() => {
      const lang = this.language.lang();
      const artwork = this.store.artwork();
      const notFound = this.store.notFound();
      const livePrice = this.store.livePrice();

      if (artwork) {
        this.applyArtworkSeo(artwork, livePrice, lang);
      } else if (notFound) {
        this.applyNotFoundSeo(lang);
      }
    });

    // Subtle SSR-safe museum editorial entrance reveal
    afterNextRender(() => {
      if (!this.motion.canAnimate()) {
        return;
      }
      void this.motion.loadGsap().then((runtime) => {
        const root = this.pageHostRef()?.nativeElement;
        if (!runtime || !root) {
          return;
        }
        this.gsapCtx?.revert();
        this.gsapCtx = runtime.gsap.context(() => {
          const targets = root.querySelectorAll('[data-artwork-reveal]');
          if (targets.length > 0) {
            runtime.gsap.from(targets, {
              y: 18,
              opacity: 0,
              duration: 0.65,
              stagger: 0.08,
              ease: 'power3.out',
              clearProps: 'transform,opacity',
            });
          }
        }, root);
      });
    });
  }

  protected openZoomModal(): void {
    if (!this.store.activeMedia()) {
      return;
    }
    this.zoomModalOpen.set(true);
  }

  protected closeZoomModal(): void {
    this.zoomModalOpen.set(false);
  }

  protected scrollToWallPreview(): void {
    if (!this.isBrowser) {
      return;
    }
    const el = this.wallPreviewSectionRef()?.nativeElement;
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  protected scrollToReviews(): void {
    if (!this.isBrowser) {
      return;
    }
    const el = this.reviewsSectionRef()?.nativeElement;
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  protected onReviewsPageChange(nextPage: number): void {
    this.store.loadReviews(this.store.artwork()?.id, nextPage);
    this.scrollToReviews();
  }

  protected async onAddToBag(): Promise<void> {
    const artwork = this.store.artwork();
    if (!artwork || !this.store.canPurchase() || this.addingToBag()) {
      return;
    }

    const activeVariant = this.store.activeVariant();
    const coverMedia = this.store.orderedMedia()[0] ?? null;

    this.addingToBag.set(true);
    try {
      const result = await this.cartStore.addItem({
        artworkId: artwork.id,
        slug: artwork.slug,
        title: artwork.title,
        editionType: artwork.editionType,
        variantId: activeVariant?.id ?? null,
        variantLabel: activeVariant?.label ?? null,
        widthCm: this.store.effectiveWidthCm(),
        heightCm: this.store.effectiveHeightCm(),
        isFramed: this.store.isFramed(),
        quantity: 1,
        unitPrice: this.store.livePrice(),
        availableStock: this.store.isOriginal() ? 1 : (activeVariant?.stock ?? 0),
        coverThumbUrl: coverMedia?.thumbUrl || coverMedia?.cardUrl || null,
      });

      const lang = this.language.lang();
      const viewBagLabel = this.transloco.translate('artwork.toast.viewBag', {}, lang);

      if (result.ok) {
        this.toast.success(
          this.transloco.translate('artwork.toast.addedToBag', { title: artwork.title }, lang),
          {
            action: {
              label: viewBagLabel,
              route: this.language.link('cart'),
            },
          },
        );
        return;
      }

      if (result.reason === 'ORIGINAL_ALREADY_IN_CART') {
        this.toast.info(this.transloco.translate('errors.ORIGINAL_ALREADY_IN_CART', {}, lang), {
          action: {
            label: viewBagLabel,
            route: this.language.link('cart'),
          },
        });
        return;
      }

      if (result.reason === 'OUT_OF_STOCK') {
        this.toast.warning(this.transloco.translate('errors.OUT_OF_STOCK', {}, lang));
        return;
      }

      if (result.reason === 'ARTWORK_UNAVAILABLE') {
        this.toast.warning(this.transloco.translate('errors.ARTWORK_UNAVAILABLE', {}, lang));
        return;
      }

      this.toast.error(result.message || this.transloco.translate('common.errorGeneric', {}, lang));
    } finally {
      this.addingToBag.set(false);
    }
  }

  protected formatVariantDimensions(widthCm: number, heightCm: number): string {
    return `${formatCmValue(widthCm)} × ${formatCmValue(heightCm)} cm`;
  }

  private applyArtworkSeo(
    artwork: NonNullable<ReturnType<ArtworkDetailStore['artwork']>>,
    livePrice: number,
    lang: AppLanguage,
  ): void {
    const brandSuffix = lang === 'ar' ? 'وجدان للفنون المعاصرة' : 'Wejdan Contemporary Art';
    const title = `${artwork.title} — ${brandSuffix}`;
    const rawDesc = artwork.description?.trim();
    const fallbackDesc =
      lang === 'ar'
        ? `${artwork.title} (${formatCmValue(artwork.widthCm)} × ${formatCmValue(artwork.heightCm)} سم) — ${artwork.mediumName} من معرض وجدان في مصر.`
        : `${artwork.title} (${formatCmValue(artwork.widthCm)} × ${formatCmValue(artwork.heightCm)} cm) — ${artwork.mediumName} at Wejdan Gallery Egypt.`;
    const description = rawDesc ? rawDesc.slice(0, 160) : fallbackDesc;

    const images = this.store
      .orderedMedia()
      .map((m) => m.detailUrl || m.cardUrl || m.thumbUrl)
      .filter((u) => Boolean(u && u.trim().length > 0));

    this.seo.update({
      title,
      description,
      routePath: `artworks/${artwork.slug}`,
      ogType: 'product',
      imageUrl: images[0] ?? null,
      preserveJsonLd: true,
    });

    this.seo.setProductJsonLd({
      name: artwork.title,
      description: rawDesc || fallbackDesc,
      routePath: `artworks/${artwork.slug}`,
      sku: artwork.slug,
      category: artwork.categoryName || undefined,
      images,
      price: livePrice,
      priceCurrency: 'EGP',
      inStock: artwork.isAvailableForPurchase,
      ratingAverage: artwork.ratingAverage,
      ratingCount: artwork.ratingCount,
    });
  }

  private applyNotFoundSeo(lang: AppLanguage): void {
    const title =
      lang === 'ar'
        ? 'العمل الفني غير موجود — وجدان للفنون المعاصرة'
        : 'Artwork Not Found — Wejdan Contemporary Art';
    const description =
      lang === 'ar'
        ? 'تعذر العثور على هذا العمل الفني في معرض وجدان.'
        : 'The requested artwork could not be found in the Wejdan Gallery collection.';

    this.seo.update({
      title,
      description,
      routePath: `artworks/${this.activeSlug()}`,
      ogType: 'website',
    });
  }
}
