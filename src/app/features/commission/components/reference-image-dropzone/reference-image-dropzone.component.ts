import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  InjectionToken,
  PLATFORM_ID,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  Image as ImageIcon,
  Lock,
  LucideAngularModule,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-angular';
import { BdiDirective } from '../../../../shared/directives';
import { UiButtonComponent } from '../../../../shared/ui';
import {
  type ImageValidationErrorCode,
  validateCommissionFileBasics,
  validateImageMegapixels,
} from '../../../account/commissions/data';

export interface ImageDimensions {
  readonly width: number;
  readonly height: number;
}

export type ImageDimensionReader = (file: File) => Promise<ImageDimensions>;

async function defaultReadImageDimensions(file: File): Promise<ImageDimensions> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    try {
      return { width: bitmap.width, height: bitmap.height };
    } finally {
      bitmap.close();
    }
  }

  return new Promise<ImageDimensions>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('IMAGE_DECODE_FAILED'));
    };
    img.src = url;
  });
}

export const IMAGE_DIMENSION_READER = new InjectionToken<ImageDimensionReader>(
  'IMAGE_DIMENSION_READER',
  {
    providedIn: 'root',
    factory: () => defaultReadImageDimensions,
  },
);

export interface SelectedReferenceImage {
  readonly file: File;
  readonly widthPx: number;
  readonly heightPx: number;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Museum-grade Reference Image Dropzone (`FR-COM-01`, `FR-COM-02`).
 * - Strictly accepts JPEG, PNG, WebP.
 * - Pre-validates <= 10 MB and <= 40 MP before upload.
 * - Instant local preview (`.no-rtl-flip`), real upload progress bar, and Law 151 privacy note.
 */
@Component({
  selector: 'app-reference-image-dropzone',
  standalone: true,
  imports: [TranslocoPipe, LucideAngularModule, BdiDirective, UiButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="dz-wrap">
      <input
        #fileInput
        type="file"
        class="sr-only"
        accept="image/jpeg,image/png,image/webp"
        [disabled]="disabled() || uploading()"
        (change)="onFileInputChange($event)"
      />

      @if (!selected()) {
        <div
          class="dz-zone"
          [class.is-dragging]="dragging()"
          [class.is-invalid]="!!errorCode()"
          role="button"
          tabindex="0"
          [attr.aria-label]="'commissions.upload.dropzoneAria' | transloco"
          (click)="openPicker()"
          (keydown.enter)="openPicker()"
          (keydown.space)="$event.preventDefault(); openPicker()"
          (dragover)="onDragOver($event)"
          (dragleave)="onDragLeave()"
          (drop)="onDrop($event)"
        >
          <span class="dz-zone__icon" aria-hidden="true">
            <lucide-icon [img]="UploadIcon" [size]="24" [strokeWidth]="1.5" />
          </span>
          <p class="dz-zone__title">{{ 'commissions.upload.title' | transloco }}</p>
          <p class="dz-zone__hint">{{ 'commissions.upload.hint' | transloco }}</p>
          <span class="dz-zone__specs tabular-nums">
            <bdi appBdi>JPEG · PNG · WebP · Max 10 MB · Max 40 MP</bdi>
          </span>
        </div>
      } @else {
        <div class="dz-preview">
          <div class="dz-preview__media">
            @if (previewUrl(); as url) {
              <img
                class="dz-preview__img no-rtl-flip"
                [src]="url"
                [alt]="'commissions.upload.previewAlt' | transloco"
              />
            } @else {
              <lucide-icon [img]="ImageIcon" [size]="28" [strokeWidth]="1.4" aria-hidden="true" />
            }
          </div>

          <div class="dz-preview__body">
            <p class="dz-preview__name">
              <bdi appBdi>{{ selected()!.file.name }}</bdi>
            </p>
            <p class="dz-preview__meta tabular-nums">
              <bdi appBdi>
                {{ formattedSize() }} · {{ selected()!.widthPx }} × {{ selected()!.heightPx }} px
              </bdi>
            </p>

            @if (uploading()) {
              <div
                class="dz-progress"
                role="progressbar"
                [attr.aria-valuenow]="progress()"
                aria-valuemin="0"
                aria-valuemax="100"
              >
                <div class="dz-progress__track">
                  <div class="dz-progress__fill" [style.inline-size.%]="progress()"></div>
                </div>
                <span class="dz-progress__label tabular-nums">
                  <bdi appBdi>{{ progress() }}%</bdi>
                </span>
              </div>
            } @else {
              <div class="dz-preview__actions">
                <ui-button
                  variant="secondary"
                  size="sm"
                  [disabled]="disabled()"
                  (pressed)="openPicker()"
                >
                  <lucide-icon
                    [img]="ReplaceIcon"
                    [size]="14"
                    [strokeWidth]="1.6"
                    aria-hidden="true"
                  />
                  <span>{{ 'commissions.upload.replace' | transloco }}</span>
                </ui-button>
                <ui-button
                  variant="ghost"
                  size="sm"
                  [disabled]="disabled()"
                  (pressed)="clearSelection()"
                >
                  <lucide-icon
                    [img]="TrashIcon"
                    [size]="14"
                    [strokeWidth]="1.6"
                    aria-hidden="true"
                  />
                  <span>{{ 'commissions.upload.remove' | transloco }}</span>
                </ui-button>
              </div>
            }
          </div>
        </div>
      }

      @if (errorCode(); as code) {
        <p class="dz-error" role="alert">
          {{ 'errors.' + code | transloco }}
        </p>
      }

      <p class="dz-privacy">
        <lucide-icon [img]="LockIcon" [size]="14" [strokeWidth]="1.6" aria-hidden="true" />
        <span>{{ 'commissions.upload.privacyNote' | transloco }}</span>
      </p>
    </div>
  `,
  styles: `
    .dz-wrap {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
    }

    .dz-zone {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: var(--space-2);
      padding-block: var(--space-10);
      padding-inline: var(--space-6);
      background-color: var(--surface);
      border: 1.5px dashed var(--sand-strong);
      border-radius: var(--radius-xs);
      cursor: pointer;
      transition:
        border-color var(--duration-fast) var(--ease-gallery),
        background-color var(--duration-fast) var(--ease-gallery);
    }

    .dz-zone:hover,
    .dz-zone.is-dragging {
      border-color: var(--brand-ribbon);
      background-color: var(--brand-ribbon-soft);
    }

    .dz-zone.is-invalid {
      border-color: var(--danger);
      background-color: var(--danger-soft);
    }

    .dz-zone__icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      inline-size: 3rem;
      block-size: 3rem;
      border-radius: var(--radius-xs);
      background-color: var(--surface-elevated);
      border: 1px solid var(--sand-hairline);
      color: var(--brand-ribbon-deep);
    }

    .dz-zone__title {
      margin: var(--space-1) 0 0;
      font-size: 0.9375rem;
      font-weight: 600;
      color: var(--ink);
    }

    .dz-zone__hint {
      margin: 0;
      font-size: 0.8125rem;
      color: var(--ink-muted);
    }

    .dz-zone__specs {
      margin-block-start: var(--space-1);
      padding-block: 0.25rem;
      padding-inline: var(--space-3);
      border-radius: var(--radius-xs);
      background-color: var(--surface-elevated);
      border: 1px solid var(--sand-hairline);
      font-size: 0.75rem;
      color: var(--ink-muted);
    }

    .dz-preview {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-4);
      padding: var(--space-4);
      background-color: var(--surface-elevated);
      border: 1px solid var(--sand-strong);
      border-radius: var(--radius-xs);
    }

    .dz-preview__media {
      inline-size: 6.5rem;
      block-size: 6.5rem;
      flex-shrink: 0;
      border-radius: var(--radius-xs);
      border: 1px solid var(--sand-hairline);
      background-color: var(--surface);
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      color: var(--ink-muted);
    }

    .dz-preview__img {
      inline-size: 100%;
      block-size: 100%;
      object-fit: cover;
    }

    .dz-preview__body {
      flex: 1 1 12rem;
      min-inline-size: 0;
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
    }

    .dz-preview__name {
      margin: 0;
      font-size: 0.9375rem;
      font-weight: 600;
      color: var(--ink);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .dz-preview__meta {
      margin: 0;
      font-size: 0.75rem;
      color: var(--ink-muted);
    }

    .dz-preview__actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }

    .dz-progress {
      display: flex;
      align-items: center;
      gap: var(--space-3);
    }

    .dz-progress__track {
      flex: 1;
      block-size: 0.375rem;
      border-radius: var(--radius-xs);
      background-color: var(--surface);
      overflow: hidden;
    }

    .dz-progress__fill {
      block-size: 100%;
      background-color: var(--brand-ribbon);
      transition: inline-size 160ms linear;
    }

    .dz-progress__label {
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--brand-ribbon-deep);
    }

    .dz-error {
      margin: 0;
      font-size: 0.8125rem;
      color: var(--danger);
    }

    .dz-privacy {
      margin: 0;
      display: flex;
      align-items: flex-start;
      gap: var(--space-2);
      font-size: 0.75rem;
      line-height: 1.5;
      color: var(--ink-muted);
    }
  `,
})
export class ReferenceImageDropzoneComponent {
  private readonly dimensionReader = inject(IMAGE_DIMENSION_READER);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly destroyRef = inject(DestroyRef);

  private readonly fileInputRef = viewChild<ElementRef<HTMLInputElement>>('fileInput');

  readonly uploading = input(false);
  readonly progress = input(0);
  readonly disabled = input(false);

  readonly fileSelected = output<SelectedReferenceImage | null>();
  readonly validationFailed = output<ImageValidationErrorCode>();

  protected readonly UploadIcon = Upload;
  protected readonly ImageIcon = ImageIcon;
  protected readonly ReplaceIcon = RefreshCw;
  protected readonly TrashIcon = Trash2;
  protected readonly LockIcon = Lock;

  protected readonly dragging = signal(false);
  protected readonly selected = signal<SelectedReferenceImage | null>(null);
  protected readonly previewUrl = signal<string | null>(null);
  protected readonly errorCode = signal<ImageValidationErrorCode | null>(null);

  protected readonly formattedSize = computed(() => {
    const file = this.selected()?.file;
    return file ? formatFileSize(file.size) : '';
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.revokePreview());
  }

  protected openPicker(): void {
    if (this.disabled() || this.uploading()) {
      return;
    }
    this.fileInputRef()?.nativeElement.click();
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    if (!this.disabled() && !this.uploading()) {
      this.dragging.set(true);
    }
  }

  protected onDragLeave(): void {
    this.dragging.set(false);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    if (this.disabled() || this.uploading()) {
      return;
    }
    const file = event.dataTransfer?.files?.[0] ?? null;
    if (file) {
      void this.handleCandidateFile(file);
    }
  }

  protected onFileInputChange(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0] ?? null;
    inputEl.value = '';
    if (file) {
      void this.handleCandidateFile(file);
    }
  }

  async handleCandidateFile(file: File): Promise<boolean> {
    const basicError = validateCommissionFileBasics(file);
    if (basicError) {
      this.errorCode.set(basicError);
      this.validationFailed.emit(basicError);
      return false;
    }

    try {
      const dims = await this.dimensionReader(file);
      const mpError = validateImageMegapixels(dims.width, dims.height);
      if (mpError) {
        this.errorCode.set(mpError);
        this.validationFailed.emit(mpError);
        return false;
      }

      this.revokePreview();
      if (this.isBrowser && typeof URL.createObjectURL === 'function') {
        this.previewUrl.set(URL.createObjectURL(file));
      }

      const value: SelectedReferenceImage = {
        file,
        widthPx: dims.width,
        heightPx: dims.height,
      };
      this.selected.set(value);
      this.errorCode.set(null);
      this.fileSelected.emit(value);
      return true;
    } catch {
      this.errorCode.set('IMAGE_DECODE_FAILED');
      this.validationFailed.emit('IMAGE_DECODE_FAILED');
      return false;
    }
  }

  clearSelection(): void {
    this.revokePreview();
    this.selected.set(null);
    this.errorCode.set(null);
    this.fileSelected.emit(null);
  }

  private revokePreview(): void {
    const url = this.previewUrl();
    if (url && this.isBrowser && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url);
    }
    this.previewUrl.set(null);
  }
}
