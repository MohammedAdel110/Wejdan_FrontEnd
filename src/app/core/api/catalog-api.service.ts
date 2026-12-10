import { HttpContext } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { SKIP_ERROR_TOAST } from '../interceptors/http-context.tokens';
import { ApiClientService } from './api-client.service';
import type { PagedResponse } from './api-models';
import type {
  HomeResponseDto,
  PublicArtworkCardDto,
  PublicArtworkDetailDto,
  PublicArtworksQuery,
  PublicCategoryDto,
  PublicMediumDto,
  PublicReviewDto,
  PublicStoreIntroDto,
} from './catalog.models';

/**
 * Typed public catalog & storefront API client matching `PublicCatalogController`.
 * Also exposes the most recently loaded `storeIntro` signal for layout chrome (footer colophon).
 */
@Injectable({ providedIn: 'root' })
export class CatalogApiService {
  private readonly api = inject(ApiClientService);

  private readonly _storeIntro = signal<PublicStoreIntroDto | null>(null);
  readonly storeIntro = this._storeIntro.asReadonly();

  getHome(): Observable<HomeResponseDto> {
    return this.api
      .get<HomeResponseDto>('/home', {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .pipe(
        tap((response) => {
          if (response?.storeIntro) {
            this._storeIntro.set(response.storeIntro);
          }
        }),
      );
  }

  getArtworks(query: PublicArtworksQuery): Observable<PagedResponse<PublicArtworkCardDto>> {
    return this.api.get<PagedResponse<PublicArtworkCardDto>>('/artworks', {
      params: {
        category: query.category,
        medium: query.medium,
        minPrice: query.minPrice,
        maxPrice: query.maxPrice,
        minWidth: query.minWidth,
        maxWidth: query.maxWidth,
        minHeight: query.minHeight,
        maxHeight: query.maxHeight,
        framing: query.framing,
        availability:
          query.availability && query.availability !== 'All' ? query.availability : undefined,
        q: query.q,
        sort: query.sort,
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 24,
      },
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  getCategories(): Observable<readonly PublicCategoryDto[]> {
    return this.api.get<readonly PublicCategoryDto[]>('/categories', {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  getMediums(): Observable<readonly PublicMediumDto[]> {
    return this.api.get<readonly PublicMediumDto[]>('/mediums', {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  getArtworkBySlug(slug: string): Observable<PublicArtworkDetailDto> {
    return this.api.get<PublicArtworkDetailDto>(`/artworks/${encodeURIComponent(slug.trim())}`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  getArtworkReviews(
    artworkIdOrSlug: string,
    page = 1,
    pageSize = 10,
  ): Observable<PagedResponse<PublicReviewDto>> {
    return this.api.get<PagedResponse<PublicReviewDto>>(
      `/artworks/${encodeURIComponent(artworkIdOrSlug.trim())}/reviews`,
      {
        params: { page, pageSize },
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }
}
