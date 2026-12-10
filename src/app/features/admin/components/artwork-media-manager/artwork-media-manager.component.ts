import { type CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  GripVertical,
  ImagePlus,
  LucideAngularModule,
  RefreshCw,
  Star,
  Trash2,
} from 'lucide-angular';
import { MediaProcessingStatus } from '../../../../core/api';
import {
  ConfirmDialogService,
  ToastService,
  UiBadgeComponent,
  UiButtonComponent,
} from '../../../../shared/ui';
import {
  ARTWORK_MEDIA_LIMITS,
  type AdminArtworkMediaDto,
  AdminArtworksStore,
  mediaStatusKey,
  mediaStatusVariant,
} from '../../data';

const POLL_INTERVAL_MS = 2500;
const MAX_POLL_TICKS = 40;

@Component({
  selector: 'app-artwork-media-manager',
  standalone: true,
  imports: [
    DragDropModule,
    TranslocoPipe,
    LucideAngularModule,
    UiBadgeComponent,
    UiButtonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './artwork-media-manager.component.html',
  styleUrl: './artwork-media-manager.component.css',
})
export class ArtworkMediaManagerComponent {
  protected readonly store = inject(AdminArtworksStore);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly artworkId = input.required<string>();
  readonly media = input.required<readonly AdminArtworkMediaDto[]>();

  protected readonly MediaStatus = MediaProcessingStatus;
  protected readonly maxImages = ARTWORK_MEDIA_LIMITS.maxImages;
  protected readonly statusKey = mediaStatusKey;
  protected readonly statusVariant = mediaStatusVariant;

  protected readonly UploadIcon = ImagePlus;
  protected readonly StarIcon = Star;
  protected readonly GripIcon = GripVertical;
  protected readonly UpIcon = ArrowUp;
  protected readonly DownIcon = ArrowDown;
  protected readonly TrashIcon = Trash2;
  protected readonly RetryIcon = RefreshCw;
  protected readonly AlertIcon = AlertTriangle;

  protected readonly isDraggingOver = signal(false);
  protected readonly validationError = signal<string | null>(null);
  protected readonly editingAltId = signal<string | null>(null);
  protected readonly altEnDraft = signal('');
  protected readonly altArDraft = signal('');

  protected readonly sortedMedia = computed(() =>
    [...this.media()].sort((a, b) => a.sortOrder - b.sortOrder),
  );

  protected readonly isAtLimit = computed(
    () => this.media().length >= ARTWORK_MEDIA_LIMITS.maxImages,
  );

  protected readonly hasPendingItems = computed(() =>
    this.media().some(
      (m) =>
        m.processingStatus === MediaProcessingStatus.Pending ||
        m.processingStatus === MediaProcessingStatus.Processing,
    ),
  );

  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private pollTicks = 0;

  constructor() {
    effect(() => {
      const pending = this.hasPendingItems();
      const id = this.artworkId();
      if (!this.isBrowser) {
        return;
      }
      if (pending && id) {
        this.startPolling(id);
      } else {
        this.stopPolling();
      }
    });

    this.destroyRef.onDestroy(() => {
      this.stopPolling();
    });
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    if (!this.isAtLimit() && !this.store.uploadingMedia()) {
      this.isDraggingOver.set(true);
    }
  }

  protected onDragLeave(): void {
    this.isDraggingOver.set(false);
  }

  protected async onDropFiles(event: DragEvent): Promise<void> {
    event.preventDefault();
    this.isDraggingOver.set(false);
    if (this.isAtLimit() || this.store.uploadingMedia()) {
      return;
    }
    const files = event.dataTransfer?.files;
    if (files && files.length > 0) {
      await this.handleFileSelection(files);
    }
  }

  protected async onFilePicked(event: Event): Promise<void> {
    const inputEl = event.target as HTMLInputElement;
    if (inputEl.files && inputEl.files.length > 0) {
      await this.handleFileSelection(inputEl.files);
      inputEl.value = '';
    }
  }

  protected async setAsCover(item: AdminArtworkMediaDto): Promise<void> {
    if (item.isCover) {
      return;
    }
    await this.store.updateMedia(this.artworkId(), item.id, { isCover: true });
  }

  protected startEditAlt(item: AdminArtworkMediaDto): void {
    this.editingAltId.set(item.id);
    this.altEnDraft.set(item.altEn ?? '');
    this.altArDraft.set(item.altAr ?? '');
  }

  protected cancelEditAlt(): void {
    this.editingAltId.set(null);
  }

  protected async saveAlt(item: AdminArtworkMediaDto): Promise<void> {
    const res = await this.store.updateMedia(this.artworkId(), item.id, {
      altEn: this.altEnDraft().trim(),
      altAr: this.altArDraft().trim(),
    });
    if (res.ok) {
      this.editingAltId.set(null);
    }
  }

  protected async retryProcessing(item: AdminArtworkMediaDto): Promise<void> {
    await this.store.retryMedia(this.artworkId(), item.id);
  }

  protected async confirmDelete(item: AdminArtworkMediaDto): Promise<void> {
    const confirmed = await this.confirmDialog.confirm({
      eyebrow: this.transloco.translate('admin.artworks.media.deleteEyebrow'),
      title: this.transloco.translate('admin.artworks.media.deleteTitle'),
      message: this.transloco.translate('admin.artworks.media.deleteMessage'),
      confirmLabel: this.transloco.translate('common.delete'),
      cancelLabel: this.transloco.translate('common.cancel'),
      variant: 'danger',
    });
    if (!confirmed) {
      return;
    }
    await this.store.deleteMedia(this.artworkId(), item.id);
  }

  protected async onReorderDrop(event: CdkDragDrop<AdminArtworkMediaDto[]>): Promise<void> {
    if (event.previousIndex === event.currentIndex) {
      return;
    }
    const items = [...this.sortedMedia()];
    moveItemInArray(items, event.previousIndex, event.currentIndex);
    await this.store.reorderMedia(
      this.artworkId(),
      items.map((m) => m.id),
    );
  }

  protected async moveMedia(index: number, delta: -1 | 1): Promise<void> {
    const targetIndex = index + delta;
    const items = [...this.sortedMedia()];
    if (targetIndex < 0 || targetIndex >= items.length) {
      return;
    }
    moveItemInArray(items, index, targetIndex);
    await this.store.reorderMedia(
      this.artworkId(),
      items.map((m) => m.id),
    );
  }

  protected formatMegabytes(bytes: number): string {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  private async handleFileSelection(fileList: FileList): Promise<void> {
    this.validationError.set(null);
    const remainingSlots = ARTWORK_MEDIA_LIMITS.maxImages - this.media().length;
    if (remainingSlots <= 0) {
      this.validationError.set(this.transloco.translate('admin.artworks.media.maxLimitReached'));
      return;
    }

    const candidates = Array.from(fileList).slice(0, remainingSlots);
    if (fileList.length > remainingSlots) {
      this.toast.info(
        this.transloco.translate('admin.artworks.media.slotCapNotice', {
          count: remainingSlots,
        }),
      );
    }

    for (const file of candidates) {
      const errorMsg = await this.validateImageFile(file);
      if (errorMsg) {
        this.validationError.set(errorMsg);
        this.toast.error(errorMsg);
        continue;
      }

      const res = await this.store.uploadMedia(this.artworkId(), file, {
        isCover: this.media().length === 0 ? true : undefined,
      });
      if (!res.ok && res.errorMessage) {
        this.validationError.set(res.errorMessage);
      }
    }
  }

  private async validateImageFile(file: File): Promise<string | null> {
    if (!ARTWORK_MEDIA_LIMITS.acceptedMimeTypes.includes(file.type)) {
      return this.transloco.translate('admin.artworks.media.invalidTypeError');
    }
    if (file.size <= 0) {
      return this.transloco.translate('errors.IMAGE_EMPTY');
    }
    if (file.size > ARTWORK_MEDIA_LIMITS.maxBytes) {
      return this.transloco.translate('admin.artworks.media.tooLargeError');
    }

    const pixels = await this.readImagePixels(file);
    if (pixels !== null && pixels > ARTWORK_MEDIA_LIMITS.maxPixels) {
      return this.transloco.translate('admin.artworks.media.megapixelsError');
    }

    return null;
  }

  private async readImagePixels(file: File): Promise<number | null> {
    if (!this.isBrowser || typeof createImageBitmap !== 'function') {
      return null;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const pixels = bitmap.width * bitmap.height;
      bitmap.close();
      return pixels;
    } catch {
      return null;
    }
  }

  private startPolling(artworkId: string): void {
    if (this.pollTimer !== null) {
      return;
    }
    this.pollTicks = 0;
    this.pollTimer = setInterval(() => {
      if (!this.hasPendingItems() || this.pollTicks >= MAX_POLL_TICKS) {
        this.stopPolling();
        return;
      }
      this.pollTicks++;
      void this.store.loadArtworkDetail(artworkId, { silent: true });
    }, POLL_INTERVAL_MS);
  }

  private stopPolling(): void {
    if (this.pollTimer !== null) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    this.pollTicks = 0;
  }
}
