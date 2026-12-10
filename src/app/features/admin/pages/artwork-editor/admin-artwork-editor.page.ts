import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  Archive,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  LucideAngularModule,
  Save,
  Trash2,
} from 'lucide-angular';
import {
  EditionType,
  type EditionTypeValue,
  FramingMode,
  type FramingModeValue,
  MediaProcessingStatus,
  PublicationStatus,
} from '../../../../core/api';
import { LanguageService } from '../../../../core/i18n';
import {
  ConfirmDialogService,
  UiBadgeComponent,
  UiButtonComponent,
  UiCheckboxComponent,
  UiErrorStateComponent,
  UiFieldComponent,
  UiInputComponent,
  UiSelectComponent,
  type UiSelectOption,
  UiSkeletonComponent,
  UiTextareaComponent,
} from '../../../../shared/ui';
import { ArtworkMediaManagerComponent } from '../../components/artwork-media-manager/artwork-media-manager.component';
import {
  type ArtworkVariantDraft,
  ArtworkVariantsManagerComponent,
  createEmptyVariantDraft,
} from '../../components/artwork-variants-manager/artwork-variants-manager.component';
import {
  type AdminArtworkDetailDto,
  AdminArtworksStore,
  AdminCategoriesStore,
  AdminMediumsStore,
  AdminStorefrontStore,
  type SaveArtworkRequest,
  availabilityStatusKey,
  availabilityStatusVariant,
  publicationStatusKey,
  publicationStatusVariant,
  slugifyTitle,
} from '../../data';

@Component({
  selector: 'app-admin-artwork-editor-page',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoPipe,
    LucideAngularModule,
    UiBadgeComponent,
    UiButtonComponent,
    UiCheckboxComponent,
    UiErrorStateComponent,
    UiFieldComponent,
    UiInputComponent,
    UiSelectComponent,
    UiSkeletonComponent,
    UiTextareaComponent,
    ArtworkVariantsManagerComponent,
    ArtworkMediaManagerComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-artwork-editor.page.html',
  styleUrl: './admin-artwork-editor.page.css',
})
export class AdminArtworkEditorPageComponent {
  protected readonly store = inject(AdminArtworksStore);
  protected readonly categoriesStore = inject(AdminCategoriesStore);
  protected readonly mediumsStore = inject(AdminMediumsStore);
  protected readonly storefrontStore = inject(AdminStorefrontStore);
  protected readonly language = inject(LanguageService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly transloco = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly EditionType = EditionType;
  protected readonly FramingMode = FramingMode;
  protected readonly PublicationStatus = PublicationStatus;

  protected readonly BackIcon = ArrowLeft;
  protected readonly SaveIcon = Save;
  protected readonly PublishIcon = CheckCircle2;
  protected readonly ArchiveIcon = Archive;
  protected readonly TrashIcon = Trash2;
  protected readonly ExternalIcon = ExternalLink;

  protected readonly pubKey = publicationStatusKey;
  protected readonly pubVariant = publicationStatusVariant;
  protected readonly availKey = availabilityStatusKey;
  protected readonly availVariant = availabilityStatusVariant;

  protected readonly artworkId = signal<string | null>(null);
  protected readonly isEditMode = computed(() => this.artworkId() !== null);

  // Form fields
  protected readonly titleEn = signal('');
  protected readonly titleAr = signal('');
  protected readonly descriptionEn = signal('');
  protected readonly descriptionAr = signal('');
  protected readonly slug = signal('');
  protected readonly slugTouched = signal(false);
  protected readonly categoryId = signal('');
  protected readonly mediumId = signal('');
  protected readonly editionType = signal<EditionTypeValue>(EditionType.Original);
  protected readonly widthCm = signal('60');
  protected readonly heightCm = signal('80');
  protected readonly basePrice = signal('3500');
  protected readonly framingMode = signal<FramingModeValue>(FramingMode.Both);
  protected readonly framingSurcharge = signal('400');
  protected readonly variants = signal<readonly ArtworkVariantDraft[]>([]);

  protected readonly formError = signal<string | null>(null);

  protected readonly categoryOptions = computed<readonly UiSelectOption[]>(() => {
    const isRtl = this.language.isRtl();
    return this.categoriesStore.categories().map((c) => ({
      value: c.id,
      label: isRtl ? c.nameAr : c.nameEn,
    }));
  });

  protected readonly mediumOptions = computed<readonly UiSelectOption[]>(() => {
    const isRtl = this.language.isRtl();
    return this.mediumsStore.mediums().map((m) => ({
      value: m.id,
      label: isRtl ? m.nameAr : m.nameEn,
    }));
  });

  protected readonly editionOptions = computed<readonly UiSelectOption[]>(() => {
    this.language.lang();
    return [
      {
        value: String(EditionType.Original),
        label: this.transloco.translate('admin.artworks.edition.original'),
      },
      {
        value: String(EditionType.MultiCopy),
        label: this.transloco.translate('admin.artworks.edition.multiCopy'),
      },
    ];
  });

  protected readonly framingOptions = computed<readonly UiSelectOption[]>(() => {
    this.language.lang();
    return [
      {
        value: String(FramingMode.Unframed),
        label: this.transloco.translate('admin.artworks.framing.unframed'),
      },
      {
        value: String(FramingMode.Framed),
        label: this.transloco.translate('admin.artworks.framing.framed'),
      },
      {
        value: String(FramingMode.Both),
        label: this.transloco.translate('admin.artworks.framing.both'),
      },
    ];
  });

  protected readonly showFramingSurcharge = computed(
    () => this.framingMode() !== FramingMode.Unframed,
  );

  protected readonly isMultiCopy = computed(() => this.editionType() === EditionType.MultiCopy);

  protected readonly canPublish = computed(() => {
    const art = this.store.selectedArtwork();
    if (!art || art.publicationStatus === PublicationStatus.Published) {
      return false;
    }
    const hasBilingual =
      art.titleEn.trim().length > 0 &&
      art.titleAr.trim().length > 0 &&
      art.descriptionEn.trim().length > 0 &&
      art.descriptionAr.trim().length > 0;
    const hasReadyMedia = art.media.some((m) => m.processingStatus === MediaProcessingStatus.Ready);
    const hasVariantOk =
      art.editionType === EditionType.Original || art.variants.some((v) => v.isActive);
    return hasBilingual && hasReadyMedia && hasVariantOk;
  });

  private hydratedArtworkId: string | null = null;

  constructor() {
    void this.categoriesStore.ensureLoaded();
    void this.mediumsStore.ensureLoaded();

    const sub = this.route.paramMap.subscribe((params) => {
      const id = params.get('id');
      if (id && id !== 'new') {
        this.artworkId.set(id);
        this.hydratedArtworkId = null;
        void this.store.loadArtworkDetail(id);
      } else {
        this.artworkId.set(null);
        this.hydratedArtworkId = null;
        this.store.clearDetail();
        this.resetForCreate();
      }
    });

    effect(() => {
      const detail = this.store.selectedArtwork();
      if (detail && detail.id === this.artworkId() && this.hydratedArtworkId !== detail.id) {
        this.hydrateFromDetail(detail);
        this.hydratedArtworkId = detail.id;
      }
    });

    // Pre-select first active category/medium when creating new
    effect(() => {
      if (!this.isEditMode()) {
        if (!this.categoryId() && this.categoriesStore.categories().length > 0) {
          this.categoryId.set(this.categoriesStore.categories()[0].id);
        }
        if (!this.mediumId() && this.mediumsStore.mediums().length > 0) {
          this.mediumId.set(this.mediumsStore.mediums()[0].id);
        }
      }
    });

    this.destroyRef.onDestroy(() => {
      sub.unsubscribe();
      this.store.clearDetail();
    });
  }

  protected onTitleEnChange(value: string): void {
    this.titleEn.set(value);
    if (!this.isEditMode() && !this.slugTouched()) {
      this.slug.set(slugifyTitle(value));
    }
  }

  protected onSlugChange(value: string): void {
    this.slugTouched.set(true);
    this.slug.set(value);
  }

  protected onEditionChange(value: string): void {
    const next = Number(value) as EditionTypeValue;
    this.editionType.set(next);
    if (next === EditionType.MultiCopy && this.variants().length === 0) {
      this.variants.set([
        createEmptyVariantDraft({
          widthCm: Number(this.widthCm()) || 40,
          heightCm: Number(this.heightCm()) || 60,
          price: Number(this.basePrice()) || 1500,
          framingSurcharge: this.showFramingSurcharge() ? Number(this.framingSurcharge()) || 0 : 0,
        }),
      ]);
    }
  }

  protected onFramingModeChange(value: string): void {
    const next = Number(value) as FramingModeValue;
    this.framingMode.set(next);
    if (next === FramingMode.Unframed) {
      this.framingSurcharge.set('0');
      this.variants.update((list) => list.map((v) => ({ ...v, framingSurcharge: 0 })));
    }
  }

  protected async submit(event?: Event): Promise<void> {
    event?.preventDefault();
    this.formError.set(null);

    const validationErr = this.validateForm();
    if (validationErr) {
      this.formError.set(validationErr);
      return;
    }

    const payload = this.buildPayload();
    const id = this.artworkId();

    if (id) {
      const res = await this.store.updateArtwork(id, payload);
      if (res.ok && res.artwork) {
        this.hydrateFromDetail(res.artwork);
      } else if (res.errorMessage) {
        this.formError.set(res.errorMessage);
      }
    } else {
      const res = await this.store.createArtwork(payload);
      if (res.ok && res.artwork) {
        await this.router.navigate(this.language.link('admin', 'artworks', res.artwork.id), {
          replaceUrl: true,
        });
      } else if (res.errorMessage) {
        this.formError.set(res.errorMessage);
      }
    }
  }

  protected async publish(): Promise<void> {
    const id = this.artworkId();
    if (!id) {
      return;
    }
    await this.store.publishArtwork(id);
  }

  protected async archive(): Promise<void> {
    const id = this.artworkId();
    if (!id) {
      return;
    }
    const confirmed = await this.confirmDialog.confirm({
      eyebrow: this.transloco.translate('admin.artworks.editor.archiveConfirmEyebrow'),
      title: this.transloco.translate('admin.artworks.editor.archiveConfirmTitle'),
      message: this.transloco.translate('admin.artworks.editor.archiveConfirmMessage'),
      confirmLabel: this.transloco.translate('admin.artworks.editor.archiveCta'),
      cancelLabel: this.transloco.translate('common.cancel'),
      variant: 'danger',
    });
    if (!confirmed) {
      return;
    }
    await this.store.archiveArtwork(id);
  }

  protected async confirmDelete(): Promise<void> {
    const id = this.artworkId();
    if (!id) {
      return;
    }
    const confirmed = await this.confirmDialog.confirm({
      eyebrow: this.transloco.translate('admin.artworks.editor.deleteConfirmEyebrow'),
      title: this.transloco.translate('admin.artworks.editor.deleteConfirmTitle'),
      message: this.transloco.translate('admin.artworks.editor.deleteConfirmMessage'),
      confirmLabel: this.transloco.translate('common.delete'),
      cancelLabel: this.transloco.translate('common.cancel'),
      variant: 'danger',
    });
    if (!confirmed) {
      return;
    }
    const res = await this.store.deleteArtwork(id);
    if (res.ok) {
      await this.router.navigate(this.language.link('admin', 'artworks'));
    }
  }

  protected async toggleCurationFlag(field: 'hero' | 'highlight', checked: boolean): Promise<void> {
    const art = this.store.selectedArtwork();
    if (!art) {
      return;
    }
    const nextHero = field === 'hero' ? checked : art.isFeaturedHero;
    const nextHighlight = field === 'highlight' ? checked : art.isHighlight;
    const res = await this.storefrontStore.setArtworkCurationFlags(
      art.id,
      nextHero,
      nextHighlight,
      art.featuredOrder,
    );
    if (res.ok) {
      this.store.patchSelectedCuration(nextHero, nextHighlight, art.featuredOrder);
    }
  }

  protected reload(): void {
    const id = this.artworkId();
    if (id) {
      void this.store.loadArtworkDetail(id);
    }
  }

  private validateForm(): string | null {
    if (!this.titleEn().trim() && !this.titleAr().trim()) {
      return this.transloco.translate('admin.artworks.editor.errors.titleRequired');
    }
    if (!this.categoryId()) {
      return this.transloco.translate('admin.artworks.editor.errors.categoryRequired');
    }
    if (!this.mediumId()) {
      return this.transloco.translate('admin.artworks.editor.errors.mediumRequired');
    }
    const w = Number(this.widthCm());
    const h = Number(this.heightCm());
    const p = Number(this.basePrice());
    const surcharge = this.showFramingSurcharge() ? Number(this.framingSurcharge()) : 0;

    if (!Number.isFinite(w) || w <= 0 || !Number.isFinite(h) || h <= 0) {
      return this.transloco.translate('admin.artworks.editor.errors.dimensionsInvalid');
    }
    if (!Number.isFinite(p) || p <= 0) {
      return this.transloco.translate('admin.artworks.editor.errors.priceInvalid');
    }
    if (!Number.isFinite(surcharge) || surcharge < 0) {
      return this.transloco.translate('admin.artworks.editor.errors.surchargeInvalid');
    }

    if (this.isMultiCopy()) {
      for (const v of this.variants()) {
        if (!v.labelEn.trim() || !v.labelAr.trim()) {
          return this.transloco.translate('admin.artworks.editor.errors.variantLabelsRequired');
        }
        if (v.widthCm <= 0 || v.heightCm <= 0 || v.price <= 0 || v.stock < 0) {
          return this.transloco.translate('admin.artworks.editor.errors.variantValuesInvalid');
        }
        if (this.showFramingSurcharge() && v.framingSurcharge < 0) {
          return this.transloco.translate('admin.artworks.editor.errors.surchargeInvalid');
        }
      }
    }

    return null;
  }

  private buildPayload(): SaveArtworkRequest {
    const framingAllowed = this.showFramingSurcharge();
    return {
      categoryId: this.categoryId(),
      mediumId: this.mediumId(),
      titleEn: this.titleEn().trim() || null,
      titleAr: this.titleAr().trim() || null,
      descriptionEn: this.descriptionEn().trim() || null,
      descriptionAr: this.descriptionAr().trim() || null,
      slug: this.slug().trim() || null,
      widthCm: Number(this.widthCm()),
      heightCm: Number(this.heightCm()),
      editionType: this.editionType(),
      basePrice: Number(this.basePrice()),
      framingMode: this.framingMode(),
      framingSurcharge: framingAllowed ? Number(this.framingSurcharge()) || 0 : 0,
      variants: this.isMultiCopy()
        ? this.variants().map((v) => ({
            id: v.id,
            labelEn: v.labelEn.trim(),
            labelAr: v.labelAr.trim(),
            widthCm: Number(v.widthCm),
            heightCm: Number(v.heightCm),
            price: Number(v.price),
            framingSurcharge: framingAllowed ? Number(v.framingSurcharge) || 0 : 0,
            stock: Math.max(0, Math.floor(Number(v.stock))),
            isActive: v.isActive,
          }))
        : [],
    };
  }

  private hydrateFromDetail(detail: AdminArtworkDetailDto): void {
    this.titleEn.set(detail.titleEn ?? '');
    this.titleAr.set(detail.titleAr ?? '');
    this.descriptionEn.set(detail.descriptionEn ?? '');
    this.descriptionAr.set(detail.descriptionAr ?? '');
    this.slug.set(detail.slug ?? '');
    this.slugTouched.set(true);
    this.categoryId.set(detail.categoryId);
    this.mediumId.set(detail.mediumId);
    this.editionType.set(detail.editionType);
    this.widthCm.set(String(detail.widthCm));
    this.heightCm.set(String(detail.heightCm));
    this.basePrice.set(String(detail.basePrice));
    this.framingMode.set(detail.framingMode);
    this.framingSurcharge.set(String(detail.framingSurcharge));
    this.variants.set(
      detail.variants.map((v) =>
        createEmptyVariantDraft({
          id: v.id,
          labelEn: v.labelEn,
          labelAr: v.labelAr,
          widthCm: v.widthCm,
          heightCm: v.heightCm,
          price: v.price,
          framingSurcharge: v.framingSurcharge,
          stock: v.stock,
          isActive: v.isActive,
        }),
      ),
    );
  }

  private resetForCreate(): void {
    this.titleEn.set('');
    this.titleAr.set('');
    this.descriptionEn.set('');
    this.descriptionAr.set('');
    this.slug.set('');
    this.slugTouched.set(false);
    this.editionType.set(EditionType.Original);
    this.widthCm.set('60');
    this.heightCm.set('80');
    this.basePrice.set('3500');
    this.framingMode.set(FramingMode.Both);
    this.framingSurcharge.set('400');
    this.variants.set([]);
    this.formError.set(null);
  }
}
