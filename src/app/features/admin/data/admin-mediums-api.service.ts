import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../../../core/api';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors';
import type { AdminMediumDto, ReorderIdsRequest, SaveMediumRequest } from './admin-catalog.models';

/**
 * Typed HTTP client for Store Admin Mediums (`/api/v1/admin/mediums`).
 * Verified against `Gallery.Api/Controllers/AdminCatalogControllers.cs`.
 */
@Injectable({ providedIn: 'root' })
export class AdminMediumsApiService {
  private readonly api = inject(ApiClientService);

  list(): Observable<readonly AdminMediumDto[]> {
    return this.api.get<readonly AdminMediumDto[]>('/admin/mediums', {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  create(request: SaveMediumRequest): Observable<AdminMediumDto> {
    return this.api.post<AdminMediumDto, SaveMediumRequest>('/admin/mediums', request, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  update(id: string, request: SaveMediumRequest): Observable<AdminMediumDto> {
    return this.api.put<AdminMediumDto, SaveMediumRequest>(
      `/admin/mediums/${encodeURIComponent(id)}`,
      request,
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  delete(id: string): Observable<void> {
    return this.api.delete<void>(`/admin/mediums/${encodeURIComponent(id)}`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  reorder(orderedIds: readonly string[]): Observable<readonly AdminMediumDto[]> {
    return this.api.put<readonly AdminMediumDto[], ReorderIdsRequest>(
      '/admin/mediums/order',
      { orderedIds },
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }
}
