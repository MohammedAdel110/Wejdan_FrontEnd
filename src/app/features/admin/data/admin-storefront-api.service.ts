import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../../../core/api';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors';
import type {
  AdminArtworkSummaryDto,
  AdminBannerDto,
  FeaturedArtworkItemInput,
  SaveBannerRequest,
  UpdateFeaturedCurationRequest,
} from './admin-catalog.models';

/**
 * Typed HTTP client for Store Admin Banners & Featured Curation
 * (`/api/v1/admin/banners`, `/api/v1/admin/featured`).
 * Verified against `Gallery.Api/Controllers/AdminCatalogControllers.cs`.
 */
@Injectable({ providedIn: 'root' })
export class AdminStorefrontApiService {
  private readonly api = inject(ApiClientService);

  listBanners(): Observable<readonly AdminBannerDto[]> {
    return this.api.get<readonly AdminBannerDto[]>('/admin/banners', {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  createBanner(request: SaveBannerRequest): Observable<AdminBannerDto> {
    return this.api.post<AdminBannerDto, SaveBannerRequest>('/admin/banners', request, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  updateBanner(id: string, request: SaveBannerRequest): Observable<AdminBannerDto> {
    return this.api.put<AdminBannerDto, SaveBannerRequest>(
      `/admin/banners/${encodeURIComponent(id)}`,
      request,
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  deleteBanner(id: string): Observable<void> {
    return this.api.delete<void>(`/admin/banners/${encodeURIComponent(id)}`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  updateFeaturedCuration(
    items: readonly FeaturedArtworkItemInput[],
  ): Observable<readonly AdminArtworkSummaryDto[]> {
    return this.api.put<readonly AdminArtworkSummaryDto[], UpdateFeaturedCurationRequest>(
      '/admin/featured',
      { items },
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }
}
