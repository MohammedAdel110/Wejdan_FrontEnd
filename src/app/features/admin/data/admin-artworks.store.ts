import { HttpEventType } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom, lastValueFrom, tap } from 'rxjs';
import { MediaProcessingStatus } from '../../../core/api';
import {
  type AppHttpError,
  ErrorTranslationService,
  isAppHttpError,
} from '../../../core/error-handling';
import { ToastService } from '../../../shared/ui';
import { AdminArtworksApiService } from './admin-artworks-api.service';
import {
  ARTWORK_MEDIA_LIMITS,
  type AdminArtworkDetailDto,
  type AdminArtworkFilterParams,
  type AdminArtworkMediaDto,
  type AdminArtworkSummaryDto,
  type ArtworkDeleteResultDto,
  type SaveArtworkRequest,
  type UpdateArtworkMediaRequest,
} from './admin-catalog.models';
import type { AdminMutationResult } from './admin-orders.store';

export interface SaveArtworkResult extends AdminMutationResult {
  readonly artwork?: AdminArtworkDetailDto;
  readonly fieldErrors?: Readonly<Record<string, readonly string[]>>;
}

export interface DeleteArtworkResult extends AdminMutationResult {
  readonly outcome?: ArtworkDeleteResultDto['outcome'];
}

const DEFAULT_PAGE_SIZE = 20;

/**
 * Signal-based store for Store Admin Artworks Catalog, Variants & Media Studio (`FE-10`).
 */
@Injectable({ providedIn: 'root' })
export class AdminArtworksStore {
  private readonly api = inject(AdminArtworksApiService);
  private readonly errorTranslator = inject(ErrorTranslationService);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);

  // List state
  private readonly _artworks = signal<readonly AdminArtworkSummaryDto[]>([]);
  private readonly _filter = signal<AdminArtworkFilterParams>({
    page: 1,
    pageSize: DEFAULT_PAGE_SIZE,
  });
  private readonly _page = signal(1);
  private readonly _pageSize = signal(DEFAULT_PAGE_SIZE);
  private readonly _totalCount = signal(0);
  private readonly _loadingList = signal(false);
  private readonly _listError = signal<AppHttpError | null>(null);
  private readonly _listInitialized = signal(false);

  // Editor / Detail state
  private readonly _selectedArtwork = signal<AdminArtworkDetailDto | null>(null);
  private readonly _activeArtworkId = signal<string | null>(null);
  private readonly _loadingDetail = signal(false);
  private readonly _detailError = signal<AppHttpError | null>(null);
  private readonly _detailNotFound = signal(false);

  // Mutation states
  private readonly _saving = signal(false);
  private readonly _changingStatus = signal(false);
  private readonly _deleting = signal(false);
  private readonly _uploadingMedia = signal(false);
  private readonly _uploadProgress = signal(0);
  private readonly _mutatingMediaId = signal<string | null>(null);
  private readonly _reorderingMedia = signal(false);

  readonly artworks = this._artworks.asReadonly();
  readonly filter = this._filter.asReadonly();
  readonly page = this._page.asReadonly();
  readonly pageSize = this._pageSize.asReadonly();
  readonly totalCount = this._totalCount.asReadonly();
  readonly loadingList = this._loadingList.asReadonly();
  readonly listError = this._listError.asReadonly();
  readonly listInitialized = this._listInitialized.asReadonly();

  readonly selectedArtwork = this._selectedArtwork.asReadonly();
  readonly loadingDetail = this._loadingDetail.asReadonly();
  readonly detailError = this._detailError.asReadonly();
  readonly detailNotFound = this._detailNotFound.asReadonly();

  readonly saving = this._saving.asReadonly();
  readonly changingStatus = this._changingStatus.asReadonly();
  readonly deleting = this._deleting.asReadonly();
  readonly uploadingMedia = this._uploadingMedia.asReadonly();
  readonly uploadProgress = this._uploadProgress.asReadonly();
  readonly mutatingMediaId = this._mutatingMediaId.asReadonly();
  readonly reorderingMedia = this._reorderingMedia.asReadonly();

  readonly isListEmpty = computed(
    () =>
      this._listInitialized() &&
      !this._loadingList() &&
      !this._listError() &&
      this._artworks().length === 0,
  );

  readonly hasPendingMedia = computed(() => {
    const artwork = this._selectedArtwork();
    if (!artwork) {
      return false;
    }
    return artwork.media.some(
      (m) =>
        m.processingStatus === MediaProcessingStatus.Pending ||
        m.processingStatus === MediaProcessingStatus.Processing,
    );
  });

  readonly canUploadMoreMedia = computed(() => {
    const artwork = this._selectedArtwork();
    return Boolean(artwork && artwork.media.length < ARTWORK_MEDIA_LIMITS.maxImages);
  });

  async loadArtworks(
    filter: AdminArtworkFilterParams = this._filter(),
    options?: { readonly silent?: boolean },
  ): Promise<void> {
    const silent = options?.silent ?? false;
    const normalizedFilter: AdminArtworkFilterParams = {
      ...filter,
      page: filter.page ?? 1,
      pageSize: filter.pageSize ?? this._pageSize(),
    };
    this._filter.set(normalizedFilter);

    if (!silent) {
      this._loadingList.set(true);
      this._listError.set(null);
    }

    try {
      const response = await firstValueFrom(this.api.listArtworks(normalizedFilter));
      this._artworks.set(response.items);
      this._page.set(response.page);
      this._pageSize.set(response.pageSize);
      this._totalCount.set(response.totalCount);
      this._listInitialized.set(true);
      this._listError.set(null);
    } catch (err: unknown) {
      if (!silent) {
        this._listError.set(this.toAppError(err));
      }
    } finally {
      if (!silent) {
        this._loadingList.set(false);
      }
    }
  }

  async loadArtworkDetail(
    artworkId: string,
    options?: { readonly silent?: boolean },
  ): Promise<AdminArtworkDetailDto | null> {
    const silent = options?.silent ?? false;
    this._activeArtworkId.set(artworkId);

    if (!silent) {
      this._loadingDetail.set(true);
      this._detailError.set(null);
      this._detailNotFound.set(false);
    }

    try {
      const detail = await firstValueFrom(this.api.getArtworkById(artworkId));
      if (this._activeArtworkId() !== artworkId) {
        return null;
      }
      this._selectedArtwork.set(detail);
      this._detailError.set(null);
      this._detailNotFound.set(false);
      return detail;
    } catch (err: unknown) {
      if (this._activeArtworkId() !== artworkId) {
        return null;
      }
      const appErr = this.toAppError(err);
      if (!silent) {
        if (appErr.status === 404 || appErr.code === 'ARTWORK_NOT_FOUND') {
          this._detailNotFound.set(true);
          this._selectedArtwork.set(null);
        } else {
          this._detailError.set(appErr);
        }
      }
      return null;
    } finally {
      if (!silent) {
        this._loadingDetail.set(false);
      }
    }
  }

  clearDetail(): void {
    this._activeArtworkId.set(null);
    this._selectedArtwork.set(null);
    this._detailError.set(null);
    this._detailNotFound.set(false);
  }

  async createArtwork(request: SaveArtworkRequest): Promise<SaveArtworkResult> {
    if (this._saving()) {
      return { ok: false };
    }
    this._saving.set(true);
    try {
      const created = await firstValueFrom(this.api.createArtwork(request));
      this._activeArtworkId.set(created.id);
      this._selectedArtwork.set(created);
      this.toast.success(this.transloco.translate('admin.artworks.editor.createdToast'));
      return { ok: true, artwork: created };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      this.toast.error(message);
      return { ok: false, errorMessage: message, fieldErrors: appErr.fieldErrors };
    } finally {
      this._saving.set(false);
    }
  }

  async updateArtwork(id: string, request: SaveArtworkRequest): Promise<SaveArtworkResult> {
    if (this._saving()) {
      return { ok: false };
    }
    this._saving.set(true);
    try {
      const updated = await firstValueFrom(this.api.updateArtwork(id, request));
      this._selectedArtwork.set(updated);
      this.syncListItem(updated);
      this.toast.success(this.transloco.translate('admin.artworks.editor.savedToast'));
      return { ok: true, artwork: updated };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      this.toast.error(message);
      return { ok: false, errorMessage: message, fieldErrors: appErr.fieldErrors };
    } finally {
      this._saving.set(false);
    }
  }

  async publishArtwork(id: string): Promise<AdminMutationResult> {
    if (this._changingStatus()) {
      return { ok: false };
    }
    this._changingStatus.set(true);
    try {
      const updated = await firstValueFrom(this.api.publishArtwork(id));
      this._selectedArtwork.set(updated);
      this.syncListItem(updated);
      this.toast.success(this.transloco.translate('admin.artworks.editor.publishedToast'));
      return { ok: true };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      this.toast.error(message);
      return { ok: false, errorMessage: message };
    } finally {
      this._changingStatus.set(false);
    }
  }

  async archiveArtwork(id: string): Promise<AdminMutationResult> {
    if (this._changingStatus()) {
      return { ok: false };
    }
    this._changingStatus.set(true);
    try {
      const updated = await firstValueFrom(this.api.archiveArtwork(id));
      this._selectedArtwork.set(updated);
      this.syncListItem(updated);
      this.toast.success(this.transloco.translate('admin.artworks.editor.archivedToast'));
      return { ok: true };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      this.toast.error(message);
      return { ok: false, errorMessage: message };
    } finally {
      this._changingStatus.set(false);
    }
  }

  async deleteArtwork(id: string): Promise<DeleteArtworkResult> {
    if (this._deleting()) {
      return { ok: false };
    }
    this._deleting.set(true);
    try {
      const res = await firstValueFrom(this.api.deleteArtwork(id));
      if (res.outcome === 'SoftDeleted') {
        this._artworks.update((list) => list.filter((a) => a.id !== id));
        this._totalCount.update((c) => Math.max(0, c - 1));
        this.toast.success(this.transloco.translate('admin.artworks.editor.deletedToast'));
      } else {
        this._artworks.update((list) =>
          list.map((a) =>
            a.id === id
              ? {
                  ...a,
                  publicationStatus: res.publicationStatus,
                  isFeaturedHero: false,
                  isHighlight: false,
                }
              : a,
          ),
        );
        this.toast.info(this.transloco.translate('admin.artworks.editor.archivedOnDeleteToast'));
      }
      return { ok: true, outcome: res.outcome };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      this.toast.error(message);
      return { ok: false, errorMessage: message };
    } finally {
      this._deleting.set(false);
    }
  }

  async uploadMedia(
    artworkId: string,
    file: File,
    options?: {
      readonly altEn?: string | null;
      readonly altAr?: string | null;
      readonly isCover?: boolean;
    },
  ): Promise<AdminMutationResult> {
    const current = this._selectedArtwork();
    if (
      current &&
      current.id === artworkId &&
      current.media.length >= ARTWORK_MEDIA_LIMITS.maxImages
    ) {
      const msg = this.transloco.translate('admin.artworks.media.maxLimitReached');
      this.toast.error(msg);
      return { ok: false, errorMessage: msg };
    }

    if (this._uploadingMedia()) {
      return { ok: false };
    }

    this._uploadingMedia.set(true);
    this._uploadProgress.set(0);

    try {
      let uploaded: AdminArtworkMediaDto | null = null;
      await lastValueFrom(
        this.api.uploadMedia(artworkId, file, options).pipe(
          tap((event) => {
            if (event.type === HttpEventType.UploadProgress) {
              const total = event.total ?? file.size;
              if (total > 0) {
                this._uploadProgress.set(Math.min(100, Math.round((event.loaded / total) * 100)));
              }
            } else if (event.type === HttpEventType.Response && event.body) {
              this._uploadProgress.set(100);
              uploaded = event.body;
            }
          }),
        ),
      );

      if (uploaded) {
        const addedMedia: AdminArtworkMediaDto = uploaded;
        this._selectedArtwork.update((artwork) => {
          if (!artwork || artwork.id !== artworkId) {
            return artwork;
          }
          const baseList = addedMedia.isCover
            ? artwork.media.map((m) => ({ ...m, isCover: false }))
            : [...artwork.media];
          const nextMedia = [...baseList, addedMedia].sort((a, b) => a.sortOrder - b.sortOrder);
          return { ...artwork, media: nextMedia };
        });
        this.toast.success(this.transloco.translate('admin.artworks.media.uploadedToast'));
      }
      return { ok: true };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      this.toast.error(message);
      return { ok: false, errorMessage: message };
    } finally {
      this._uploadingMedia.set(false);
      this._uploadProgress.set(0);
    }
  }

  async updateMedia(
    artworkId: string,
    mediaId: string,
    request: UpdateArtworkMediaRequest,
  ): Promise<AdminMutationResult> {
    if (this._mutatingMediaId() !== null) {
      return { ok: false };
    }
    this._mutatingMediaId.set(mediaId);
    try {
      const updated = await firstValueFrom(this.api.updateMedia(artworkId, mediaId, request));
      this._selectedArtwork.update((artwork) => {
        if (!artwork || artwork.id !== artworkId) {
          return artwork;
        }
        const nextMedia = artwork.media
          .map((m) => {
            if (m.id === updated.id) {
              return updated;
            }
            return updated.isCover ? { ...m, isCover: false } : m;
          })
          .sort((a, b) => a.sortOrder - b.sortOrder);
        return { ...artwork, media: nextMedia };
      });
      this.toast.success(
        this.transloco.translate(
          request.isCover
            ? 'admin.artworks.media.coverUpdatedToast'
            : 'admin.artworks.media.updatedToast',
        ),
      );
      return { ok: true };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      this.toast.error(message);
      return { ok: false, errorMessage: message };
    } finally {
      this._mutatingMediaId.set(null);
    }
  }

  async deleteMedia(artworkId: string, mediaId: string): Promise<AdminMutationResult> {
    if (this._mutatingMediaId() !== null) {
      return { ok: false };
    }
    this._mutatingMediaId.set(mediaId);
    try {
      await firstValueFrom(this.api.deleteMedia(artworkId, mediaId));
      // Reload silently so fallback cover promotion computed by backend stays in sync
      await this.loadArtworkDetail(artworkId, { silent: true });
      this.toast.success(this.transloco.translate('admin.artworks.media.deletedToast'));
      return { ok: true };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      this.toast.error(message);
      return { ok: false, errorMessage: message };
    } finally {
      this._mutatingMediaId.set(null);
    }
  }

  async reorderMedia(
    artworkId: string,
    orderedMediaIds: readonly string[],
  ): Promise<AdminMutationResult> {
    const current = this._selectedArtwork();
    if (!current || current.id !== artworkId || this._reorderingMedia()) {
      return { ok: false };
    }

    const previousMedia = current.media;
    const byId = new Map(previousMedia.map((m) => [m.id, m]));
    const optimistic = orderedMediaIds
      .map((id, index) => {
        const item = byId.get(id);
        return item ? { ...item, sortOrder: index } : null;
      })
      .filter((m): m is AdminArtworkMediaDto => m !== null);

    this._selectedArtwork.set({ ...current, media: optimistic });
    this._reorderingMedia.set(true);

    try {
      const persisted = await firstValueFrom(this.api.reorderMedia(artworkId, orderedMediaIds));
      this._selectedArtwork.update((artwork) =>
        artwork && artwork.id === artworkId ? { ...artwork, media: persisted } : artwork,
      );
      this.toast.success(this.transloco.translate('admin.artworks.media.reorderedToast'));
      return { ok: true };
    } catch (err: unknown) {
      this._selectedArtwork.update((artwork) =>
        artwork && artwork.id === artworkId ? { ...artwork, media: previousMedia } : artwork,
      );
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      this.toast.error(message);
      return { ok: false, errorMessage: message };
    } finally {
      this._reorderingMedia.set(false);
    }
  }

  async retryMedia(artworkId: string, mediaId: string): Promise<AdminMutationResult> {
    if (this._mutatingMediaId() !== null) {
      return { ok: false };
    }
    this._mutatingMediaId.set(mediaId);
    try {
      const updated = await firstValueFrom(this.api.retryMedia(artworkId, mediaId));
      this._selectedArtwork.update((artwork) => {
        if (!artwork || artwork.id !== artworkId) {
          return artwork;
        }
        return {
          ...artwork,
          media: artwork.media.map((m) => (m.id === updated.id ? updated : m)),
        };
      });
      this.toast.info(this.transloco.translate('admin.artworks.media.retryQueuedToast'));
      return { ok: true };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      this.toast.error(message);
      return { ok: false, errorMessage: message };
    } finally {
      this._mutatingMediaId.set(null);
    }
  }

  patchSelectedCuration(
    isFeaturedHero: boolean,
    isHighlight: boolean,
    featuredOrder: number,
  ): void {
    this._selectedArtwork.update((artwork) =>
      artwork ? { ...artwork, isFeaturedHero, isHighlight, featuredOrder } : artwork,
    );
  }

  private syncListItem(detail: AdminArtworkDetailDto): void {
    const cover =
      detail.media.find((m) => m.isCover && m.processingStatus === MediaProcessingStatus.Ready) ??
      detail.media.find((m) => m.processingStatus === MediaProcessingStatus.Ready) ??
      null;

    this._artworks.update((list) =>
      list.map((item) =>
        item.id === detail.id
          ? {
              ...item,
              categoryId: detail.categoryId,
              categoryNameEn: detail.categoryNameEn,
              categoryNameAr: detail.categoryNameAr,
              mediumId: detail.mediumId,
              mediumNameEn: detail.mediumNameEn,
              mediumNameAr: detail.mediumNameAr,
              titleEn: detail.titleEn,
              titleAr: detail.titleAr,
              slug: detail.slug,
              widthCm: detail.widthCm,
              heightCm: detail.heightCm,
              editionType: detail.editionType,
              basePrice: detail.basePrice,
              framingMode: detail.framingMode,
              framingSurcharge: detail.framingSurcharge,
              publicationStatus: detail.publicationStatus,
              availability: detail.availability,
              isFeaturedHero: detail.isFeaturedHero,
              isHighlight: detail.isHighlight,
              featuredOrder: detail.featuredOrder,
              variantCount: detail.variants.length,
              mediaCount: detail.media.length,
              coverThumbUrl: cover?.thumbUrl ?? item.coverThumbUrl,
              updatedAtUtc: detail.updatedAtUtc,
            }
          : item,
      ),
    );
  }

  private toAppError(err: unknown): AppHttpError {
    if (isAppHttpError(err)) {
      return err;
    }
    return {
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Unable to communicate with the gallery server.',
      fieldErrors: {},
      extensions: {},
    };
  }
}
