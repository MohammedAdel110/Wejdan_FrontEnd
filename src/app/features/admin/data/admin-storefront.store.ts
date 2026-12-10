import { Injectable, computed, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import {
  type AppHttpError,
  ErrorTranslationService,
  isAppHttpError,
} from '../../../core/error-handling';
import { ToastService } from '../../../shared/ui';
import { AdminArtworksApiService } from './admin-artworks-api.service';
import type {
  AdminArtworkSummaryDto,
  AdminBannerDto,
  AdminPromoCodeDto,
  FeaturedArtworkItemInput,
  SaveBannerRequest,
} from './admin-catalog.models';
import type { AdminMutationResult } from './admin-orders.store';
import { AdminPromosApiService } from './admin-promos-api.service';
import { AdminStorefrontApiService } from './admin-storefront-api.service';

/**
 * Signal-based store for Storefront Curation (Announcement Banners, Hero/Highlights,
 * and Promoted Home Promo Codes — `FR-STR-01`).
 */
@Injectable({ providedIn: 'root' })
export class AdminStorefrontStore {
  private readonly api = inject(AdminStorefrontApiService);
  private readonly artworksApi = inject(AdminArtworksApiService);
  private readonly promosApi = inject(AdminPromosApiService);
  private readonly errorTranslator = inject(ErrorTranslationService);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);

  private readonly _banners = signal<readonly AdminBannerDto[]>([]);
  private readonly _featuredArtworks = signal<readonly AdminArtworkSummaryDto[]>([]);
  private readonly _promotedPromos = signal<readonly AdminPromoCodeDto[]>([]);

  private readonly _loading = signal(false);
  private readonly _error = signal<AppHttpError | null>(null);
  private readonly _initialized = signal(false);
  private readonly _savingBanner = signal(false);
  private readonly _deletingBannerId = signal<string | null>(null);
  private readonly _savingFeatured = signal(false);

  readonly banners = this._banners.asReadonly();
  readonly featuredArtworks = this._featuredArtworks.asReadonly();
  readonly promotedPromos = this._promotedPromos.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();
  readonly initialized = this._initialized.asReadonly();
  readonly savingBanner = this._savingBanner.asReadonly();
  readonly deletingBannerId = this._deletingBannerId.asReadonly();
  readonly savingFeatured = this._savingFeatured.asReadonly();

  readonly heroArtworks = computed(() =>
    this._featuredArtworks()
      .filter((a) => a.isFeaturedHero)
      .sort((a, b) => a.featuredOrder - b.featuredOrder),
  );

  readonly highlightArtworks = computed(() =>
    this._featuredArtworks()
      .filter((a) => a.isHighlight)
      .sort((a, b) => a.featuredOrder - b.featuredOrder),
  );

  async load(): Promise<void> {
    this._loading.set(true);
    this._error.set(null);

    try {
      const [banners, artworksPage, promosPage] = await Promise.all([
        firstValueFrom(this.api.listBanners()),
        firstValueFrom(this.artworksApi.listArtworks({ page: 1, pageSize: 100 })),
        firstValueFrom(this.promosApi.list({ showOnLanding: true, page: 1, pageSize: 50 })),
      ]);

      this._banners.set([...banners].sort((a, b) => a.sortOrder - b.sortOrder));
      this._featuredArtworks.set(
        artworksPage.items
          .filter((a) => a.isFeaturedHero || a.isHighlight)
          .sort((a, b) => a.featuredOrder - b.featuredOrder),
      );
      this._promotedPromos.set(promosPage.items);
      this._initialized.set(true);
      this._error.set(null);
    } catch (err: unknown) {
      this._error.set(this.toAppError(err));
    } finally {
      this._loading.set(false);
    }
  }

  async createBanner(request: SaveBannerRequest): Promise<AdminMutationResult> {
    if (this._savingBanner()) {
      return { ok: false };
    }
    this._savingBanner.set(true);
    try {
      const created = await firstValueFrom(this.api.createBanner(request));
      this._banners.update((list) => [...list, created].sort((a, b) => a.sortOrder - b.sortOrder));
      this.toast.success(this.transloco.translate('admin.storefront.banners.createdToast'));
      return { ok: true };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      this.toast.error(message);
      return { ok: false, errorMessage: message };
    } finally {
      this._savingBanner.set(false);
    }
  }

  async updateBanner(id: string, request: SaveBannerRequest): Promise<AdminMutationResult> {
    if (this._savingBanner()) {
      return { ok: false };
    }
    this._savingBanner.set(true);
    try {
      const updated = await firstValueFrom(this.api.updateBanner(id, request));
      this._banners.update((list) =>
        list
          .map((b) => (b.id === updated.id ? updated : b))
          .sort((a, b) => a.sortOrder - b.sortOrder),
      );
      this.toast.success(this.transloco.translate('admin.storefront.banners.updatedToast'));
      return { ok: true };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      this.toast.error(message);
      return { ok: false, errorMessage: message };
    } finally {
      this._savingBanner.set(false);
    }
  }

  async deleteBanner(id: string): Promise<AdminMutationResult> {
    if (this._deletingBannerId() !== null) {
      return { ok: false };
    }
    this._deletingBannerId.set(id);
    try {
      await firstValueFrom(this.api.deleteBanner(id));
      this._banners.update((list) => list.filter((b) => b.id !== id));
      this.toast.success(this.transloco.translate('admin.storefront.banners.deletedToast'));
      return { ok: true };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      this.toast.error(message);
      return { ok: false, errorMessage: message };
    } finally {
      this._deletingBannerId.set(null);
    }
  }

  /**
   * Safely merges a single artwork's Hero / Highlight flags into the existing curated list
   * before calling `PUT /api/v1/admin/featured`, preserving all other curated pieces.
   */
  async setArtworkCurationFlags(
    artworkId: string,
    isFeaturedHero: boolean,
    isHighlight: boolean,
    featuredOrder?: number,
  ): Promise<AdminMutationResult> {
    if (this._savingFeatured()) {
      return { ok: false };
    }
    this._savingFeatured.set(true);
    try {
      let current = this._featuredArtworks();
      if (!this._initialized()) {
        const page = await firstValueFrom(
          this.artworksApi.listArtworks({ page: 1, pageSize: 100 }),
        );
        current = page.items.filter((a) => a.isFeaturedHero || a.isHighlight);
      }

      const nextItems: FeaturedArtworkItemInput[] = current
        .filter((a) => a.id !== artworkId)
        .map((a, idx) => ({
          artworkId: a.id,
          isFeaturedHero: a.isFeaturedHero,
          isHighlight: a.isHighlight,
          featuredOrder: a.featuredOrder >= 0 ? a.featuredOrder : idx,
        }));

      if (isFeaturedHero || isHighlight) {
        const existing = current.find((a) => a.id === artworkId);
        nextItems.push({
          artworkId,
          isFeaturedHero,
          isHighlight,
          featuredOrder: featuredOrder ?? existing?.featuredOrder ?? nextItems.length,
        });
      }

      const refreshed = await firstValueFrom(this.api.updateFeaturedCuration(nextItems));
      this._featuredArtworks.set([...refreshed].sort((a, b) => a.featuredOrder - b.featuredOrder));
      this.toast.success(this.transloco.translate('admin.storefront.featured.updatedToast'));
      return { ok: true };
    } catch (err: unknown) {
      const appErr = this.toAppError(err);
      const message = this.errorTranslator.translate(appErr.code, appErr.message);
      this.toast.error(message);
      return { ok: false, errorMessage: message };
    } finally {
      this._savingFeatured.set(false);
    }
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
