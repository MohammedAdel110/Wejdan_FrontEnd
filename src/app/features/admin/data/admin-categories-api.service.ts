import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../../../core/api';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors';
import type {
  AdminCategoryDto,
  ReorderIdsRequest,
  SaveCategoryRequest,
} from './admin-catalog.models';

/**
 * Typed HTTP client for Store Admin Categories (`/api/v1/admin/categories`).
 * Verified against `Gallery.Api/Controllers/AdminCatalogControllers.cs`.
 */
@Injectable({ providedIn: 'root' })
export class AdminCategoriesApiService {
  private readonly api = inject(ApiClientService);

  list(): Observable<readonly AdminCategoryDto[]> {
    return this.api.get<readonly AdminCategoryDto[]>('/admin/categories', {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  create(request: SaveCategoryRequest): Observable<AdminCategoryDto> {
    return this.api.post<AdminCategoryDto, SaveCategoryRequest>('/admin/categories', request, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  update(id: string, request: SaveCategoryRequest): Observable<AdminCategoryDto> {
    return this.api.put<AdminCategoryDto, SaveCategoryRequest>(
      `/admin/categories/${encodeURIComponent(id)}`,
      request,
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  delete(id: string): Observable<void> {
    return this.api.delete<void>(`/admin/categories/${encodeURIComponent(id)}`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  reorder(orderedIds: readonly string[]): Observable<readonly AdminCategoryDto[]> {
    return this.api.put<readonly AdminCategoryDto[], ReorderIdsRequest>(
      '/admin/categories/order',
      { orderedIds },
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }
}
