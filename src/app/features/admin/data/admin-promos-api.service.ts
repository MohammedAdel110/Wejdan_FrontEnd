import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService, type PagedResponse } from '../../../core/api';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors';
import type {
  AdminPromoCodeDto,
  AdminPromoFilterParams,
  PromoCodeUsageReportDto,
  SavePromoCodeRequest,
} from './admin-catalog.models';

/**
 * Typed HTTP client for Store Admin Promo Codes (`/api/v1/admin/promos`).
 * Verified against `Gallery.Api/Controllers/AdminCommerceControllers.cs`.
 */
@Injectable({ providedIn: 'root' })
export class AdminPromosApiService {
  private readonly api = inject(ApiClientService);

  list(filter: AdminPromoFilterParams = {}): Observable<PagedResponse<AdminPromoCodeDto>> {
    return this.api.get<PagedResponse<AdminPromoCodeDto>>('/admin/promos', {
      params: {
        isActive: filter.isActive ?? undefined,
        showOnLanding: filter.showOnLanding ?? undefined,
        q: filter.q ?? undefined,
        page: filter.page ?? 1,
        pageSize: filter.pageSize ?? 25,
      },
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  getById(id: string): Observable<AdminPromoCodeDto> {
    return this.api.get<AdminPromoCodeDto>(`/admin/promos/${encodeURIComponent(id)}`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  create(request: SavePromoCodeRequest): Observable<AdminPromoCodeDto> {
    return this.api.post<AdminPromoCodeDto, SavePromoCodeRequest>('/admin/promos', request, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  update(id: string, request: SavePromoCodeRequest): Observable<AdminPromoCodeDto> {
    return this.api.put<AdminPromoCodeDto, SavePromoCodeRequest>(
      `/admin/promos/${encodeURIComponent(id)}`,
      request,
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  deactivate(id: string): Observable<AdminPromoCodeDto> {
    return this.api.post<AdminPromoCodeDto, Record<string, never>>(
      `/admin/promos/${encodeURIComponent(id)}/deactivate`,
      {},
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  delete(id: string): Observable<void> {
    return this.api.delete<void>(`/admin/promos/${encodeURIComponent(id)}`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  getUsageReport(id: string): Observable<PromoCodeUsageReportDto> {
    return this.api.get<PromoCodeUsageReportDto>(`/admin/promos/${encodeURIComponent(id)}/usages`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }
}
