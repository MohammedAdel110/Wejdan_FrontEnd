import { HttpClient, HttpContext, type HttpEvent } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService, type PagedResponse } from '../../../core/api';
import { GALLERY_API_CONTRACT, SKIP_ERROR_TOAST } from '../../../core/interceptors';
import type {
  AdminArtworkDetailDto,
  AdminArtworkFilterParams,
  AdminArtworkMediaDto,
  AdminArtworkSummaryDto,
  ArtworkDeleteResultDto,
  ReorderArtworkMediaRequest,
  SaveArtworkRequest,
  UpdateArtworkMediaRequest,
} from './admin-catalog.models';

/**
 * Typed HTTP client for Store Admin Artworks, Variants & Media (`/api/v1/admin/artworks`).
 * Verified against `Gallery.Api/Controllers/AdminCatalogControllers.cs`.
 */
@Injectable({ providedIn: 'root' })
export class AdminArtworksApiService {
  private readonly api = inject(ApiClientService);
  private readonly http = inject(HttpClient);

  listArtworks(
    filter: AdminArtworkFilterParams = {},
  ): Observable<PagedResponse<AdminArtworkSummaryDto>> {
    return this.api.get<PagedResponse<AdminArtworkSummaryDto>>('/admin/artworks', {
      params: {
        categoryId: filter.categoryId ?? undefined,
        mediumId: filter.mediumId ?? undefined,
        publicationStatus: filter.publicationStatus ?? undefined,
        editionType: filter.editionType ?? undefined,
        q: filter.q ?? undefined,
        page: filter.page ?? 1,
        pageSize: filter.pageSize ?? 20,
      },
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  getArtworkById(id: string): Observable<AdminArtworkDetailDto> {
    return this.api.get<AdminArtworkDetailDto>(`/admin/artworks/${encodeURIComponent(id)}`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  createArtwork(request: SaveArtworkRequest): Observable<AdminArtworkDetailDto> {
    return this.api.post<AdminArtworkDetailDto, SaveArtworkRequest>('/admin/artworks', request, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  updateArtwork(id: string, request: SaveArtworkRequest): Observable<AdminArtworkDetailDto> {
    return this.api.put<AdminArtworkDetailDto, SaveArtworkRequest>(
      `/admin/artworks/${encodeURIComponent(id)}`,
      request,
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  publishArtwork(id: string): Observable<AdminArtworkDetailDto> {
    return this.api.post<AdminArtworkDetailDto, Record<string, never>>(
      `/admin/artworks/${encodeURIComponent(id)}/publish`,
      {},
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  archiveArtwork(id: string): Observable<AdminArtworkDetailDto> {
    return this.api.post<AdminArtworkDetailDto, Record<string, never>>(
      `/admin/artworks/${encodeURIComponent(id)}/archive`,
      {},
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  deleteArtwork(id: string): Observable<ArtworkDeleteResultDto> {
    return this.api.delete<ArtworkDeleteResultDto>(`/admin/artworks/${encodeURIComponent(id)}`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  uploadMedia(
    artworkId: string,
    file: File,
    options?: {
      readonly altEn?: string | null;
      readonly altAr?: string | null;
      readonly isCover?: boolean;
    },
  ): Observable<HttpEvent<AdminArtworkMediaDto>> {
    const formData = new FormData();
    formData.append('file', file, file.name);
    if (options?.altEn?.trim()) {
      formData.append('altEn', options.altEn.trim());
    }
    if (options?.altAr?.trim()) {
      formData.append('altAr', options.altAr.trim());
    }
    if (options?.isCover !== undefined) {
      formData.append('isCover', String(options.isCover));
    }

    return this.http.post<AdminArtworkMediaDto>(
      `${GALLERY_API_CONTRACT.apiPrefix}/admin/artworks/${encodeURIComponent(artworkId)}/media`,
      formData,
      {
        reportProgress: true,
        observe: 'events',
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  updateMedia(
    artworkId: string,
    mediaId: string,
    request: UpdateArtworkMediaRequest,
  ): Observable<AdminArtworkMediaDto> {
    return this.api.patch<AdminArtworkMediaDto, UpdateArtworkMediaRequest>(
      `/admin/artworks/${encodeURIComponent(artworkId)}/media/${encodeURIComponent(mediaId)}`,
      request,
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  deleteMedia(artworkId: string, mediaId: string): Observable<void> {
    return this.api.delete<void>(
      `/admin/artworks/${encodeURIComponent(artworkId)}/media/${encodeURIComponent(mediaId)}`,
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  reorderMedia(
    artworkId: string,
    orderedMediaIds: readonly string[],
  ): Observable<readonly AdminArtworkMediaDto[]> {
    return this.api.put<readonly AdminArtworkMediaDto[], ReorderArtworkMediaRequest>(
      `/admin/artworks/${encodeURIComponent(artworkId)}/media/order`,
      { orderedMediaIds },
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  retryMedia(artworkId: string, mediaId: string): Observable<AdminArtworkMediaDto> {
    return this.api.post<AdminArtworkMediaDto, Record<string, never>>(
      `/admin/artworks/${encodeURIComponent(artworkId)}/media/${encodeURIComponent(mediaId)}/retry`,
      {},
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }
}
