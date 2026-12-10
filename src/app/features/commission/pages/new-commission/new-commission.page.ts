import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AlertTriangle,
  ArrowRight,
  Frame,
  LucideAngularModule,
  Palette,
  Ruler,
  Sparkles,
} from 'lucide-angular';
import { firstValueFrom } from 'rxjs';
import {
  CatalogApiService,
  FramingMode,
  type PublicArtworkDetailDto,
  type PublicMediumDto,
} from '../../../../core/api';
import { LanguageService } from '../../../../core/i18n';
import { BdiDirective } from '../../../../shared/directives';
import {
  UiButtonComponent,
  UiFieldComponent,
  UiSelectComponent,
  type UiSelectOption,
  UiSkeletonComponent,
} from '../../../../shared/ui';
import {
  COMMISSION_DIMENSION_PRESETS,
  COMMISSION_LIMITS,
  CommissionsStore,
  type DimensionPreset,
} from '../../../account/commissions/data';
import {
  ReferenceImageDropzoneComponent,
  type SelectedReferenceImage,
} from '../../components/reference-image-dropzone/reference-image-dropzone.component';

/**
 * Custom Commission Request Page (`/:lang/commission/new`, RenderMode.Client).
 * Guarded by `authGuard`, `roleGuard(['Customer'])`, and `profileCompleteGuard`.
 * Implements FR-COM-01, FR-COM-02, FR-COM-03, and BR-35 (`?inspiredBy=<slug>`).
 */
@Component({
  selector: 'app-new-commission-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    LucideAngularModule,
    BdiDirective,
    UiButtonComponent,
    UiFieldComponent,
    UiSelectComponent,
    UiSkeletonComponent,
    ReferenceImageDropzoneComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './new-commission.page.html',
  styleUrl: './new-commission.page.css',
})
export class NewCommissionPageComponent {
  protected readonly store = inject(CommissionsStore);
  protected readonly language = inject(LanguageService);
  private readonly catalogApi = inject(CatalogApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly transloco = inject(TranslocoService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  protected readonly PaletteIcon = Palette;
  protected readonly RulerIcon = Ruler;
  protected readonly FrameIcon = Frame;
  protected readonly SparklesIcon = Sparkles;
  protected readonly AlertIcon = AlertTriangle;
  protected readonly ArrowIcon = ArrowRight;

  protected readonly limits = COMMISSION_LIMITS;
  protected readonly presets = COMMISSION_DIMENSION_PRESETS;

  protected readonly loadingMediums = signal(false);
  protected readonly mediums = signal<readonly PublicMediumDto[]>([]);
  protected readonly inspiredArtwork = signal<PublicArtworkDetailDto | null>(null);
  protected readonly selectedImage = signal<SelectedReferenceImage | null>(null);
  protected readonly sizeMode = signal<'preset' | 'custom'>('preset');
  protected readonly activePresetId = signal<string | null>('60x80');
  protected readonly submitError = signal<string | null>(null);
  protected readonly showLimitAction = signal(false);
  protected readonly imageRequiredError = signal(false);
  protected readonly liveAnnouncement = signal('');

  protected readonly form = this.fb.nonNullable.group({
    widthCm: [
      60,
      [
        Validators.required,
        Validators.min(COMMISSION_LIMITS.minDimensionCm),
        Validators.max(COMMISSION_LIMITS.maxDimensionCm),
      ],
    ],
    heightCm: [
      80,
      [
        Validators.required,
        Validators.min(COMMISSION_LIMITS.minDimensionCm),
        Validators.max(COMMISSION_LIMITS.maxDimensionCm),
      ],
    ],
    mediumId: ['', [Validators.required]],
    wantsFrame: [false],
    notes: ['', [Validators.maxLength(COMMISSION_LIMITS.maxNotesLength)]],
  });

  protected readonly mediumOptions = computed<readonly UiSelectOption[]>(() =>
    this.mediums().map((m) => ({
      value: m.id,
      label: m.name,
    })),
  );

  protected readonly notesLength = computed(() => {
    // Reactively read via signal updated on input
    return this._notesLen();
  });
  private readonly _notesLen = signal(0);

  constructor() {
    this.form.controls.notes.valueChanges.subscribe((val) => {
      this._notesLen.set((val ?? '').length);
    });

    if (this.isBrowser) {
      void this.bootstrap();
    }
  }

  protected selectPreset(preset: DimensionPreset): void {
    this.sizeMode.set('preset');
    this.activePresetId.set(preset.id);
    this.form.patchValue({
      widthCm: preset.widthCm,
      heightCm: preset.heightCm,
    });
  }

  protected enableCustomSize(): void {
    this.sizeMode.set('custom');
    this.activePresetId.set(null);
  }

  protected setFraming(wantsFrame: boolean): void {
    this.form.controls.wantsFrame.setValue(wantsFrame);
  }

  protected onImageSelected(image: SelectedReferenceImage | null): void {
    this.selectedImage.set(image);
    if (image) {
      this.imageRequiredError.set(false);
    }
  }

  protected async onSubmit(): Promise<void> {
    this.submitError.set(null);
    this.showLimitAction.set(false);

    const image = this.selectedImage();
    if (!image) {
      this.imageRequiredError.set(true);
    }

    if (this.form.invalid || !image) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    const outcome = await this.store.submitCommission({
      file: image.file,
      widthCm: Number(raw.widthCm),
      heightCm: Number(raw.heightCm),
      mediumId: raw.mediumId,
      wantsFrame: raw.wantsFrame,
      notes: raw.notes.trim(),
    });

    if (outcome.ok) {
      this.liveAnnouncement.set(this.transloco.translate('commissions.toast.submitted'));
      await this.router.navigate(
        this.language.link('account', 'commissions', outcome.commission.id),
      );
    } else {
      this.submitError.set(outcome.message);
      this.showLimitAction.set(
        outcome.error.code === 'COMMISSION_OPEN_LIMIT_REACHED' ||
          outcome.error.code === 'RATE_LIMITED',
      );
    }
  }

  private async bootstrap(): Promise<void> {
    this.loadingMediums.set(true);
    const inspiredSlug = this.route.snapshot.queryParamMap.get('inspiredBy')?.trim() || null;

    try {
      const mediums = await firstValueFrom(this.catalogApi.getMediums());
      this.mediums.set(mediums);
      if (!this.form.controls.mediumId.value && mediums.length > 0) {
        this.form.controls.mediumId.setValue(mediums[0]!.id);
      }
    } catch {
      // Mediums fallback handled by form validation
    } finally {
      this.loadingMediums.set(false);
    }

    if (inspiredSlug) {
      await this.loadInspiredArtwork(inspiredSlug);
    }
  }

  private async loadInspiredArtwork(slug: string): Promise<void> {
    try {
      const artwork = await firstValueFrom(this.catalogApi.getArtworkBySlug(slug));
      this.inspiredArtwork.set(artwork);

      const patch: Partial<{
        widthCm: number;
        heightCm: number;
        mediumId: string;
        wantsFrame: boolean;
        notes: string;
      }> = {};

      if (
        artwork.widthCm >= COMMISSION_LIMITS.minDimensionCm &&
        artwork.widthCm <= COMMISSION_LIMITS.maxDimensionCm &&
        artwork.heightCm >= COMMISSION_LIMITS.minDimensionCm &&
        artwork.heightCm <= COMMISSION_LIMITS.maxDimensionCm
      ) {
        patch.widthCm = artwork.widthCm;
        patch.heightCm = artwork.heightCm;
        const matchedPreset = this.presets.find(
          (p) => p.widthCm === artwork.widthCm && p.heightCm === artwork.heightCm,
        );
        if (matchedPreset) {
          this.sizeMode.set('preset');
          this.activePresetId.set(matchedPreset.id);
        } else {
          this.sizeMode.set('custom');
          this.activePresetId.set(null);
        }
      }

      if (this.mediums().some((m) => m.id === artwork.mediumId)) {
        patch.mediumId = artwork.mediumId;
      }

      if (artwork.framingMode === FramingMode.Framed) {
        patch.wantsFrame = true;
      }

      if (!this.form.controls.notes.value.trim()) {
        const key = 'commissions.new.inspiredPrefillNote';
        const translated = this.transloco.translate(key, { title: artwork.title });
        patch.notes =
          translated && translated !== key ? translated : `Inspired by "${artwork.title}"`;
      }

      this.form.patchValue(patch);
      this._notesLen.set(this.form.controls.notes.value.length);
    } catch {
      // Softly ignore invalid or unpublished slug per BR-35
    }
  }
}
