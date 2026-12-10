import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../../../core/api';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors';
import type {
  AdminShippingConfigDto,
  CodSettingsDto,
  GovernorateDto,
  UpdateCodSettingsRequest,
  UpdateShippingRateRequest,
} from './admin-catalog.models';

/**
 * Typed HTTP client for Store Admin Shipping Rates & Global COD Settings
 * (`/api/v1/admin/shipping-rates`, `/api/v1/admin/cod-settings`).
 * Verified against `Gallery.Api/Controllers/AdminCommerceControllers.cs`.
 */
@Injectable({ providedIn: 'root' })
export class AdminShippingApiService {
  private readonly api = inject(ApiClientService);

  getShippingConfig(): Observable<AdminShippingConfigDto> {
    return this.api.get<AdminShippingConfigDto>('/admin/shipping-rates', {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  updateShippingRate(
    governorateId: string,
    request: UpdateShippingRateRequest,
  ): Observable<GovernorateDto> {
    return this.api.put<GovernorateDto, UpdateShippingRateRequest>(
      `/admin/shipping-rates/${encodeURIComponent(governorateId)}`,
      request,
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  getCodSettings(): Observable<CodSettingsDto> {
    return this.api.get<CodSettingsDto>('/admin/cod-settings', {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  updateCodSettings(request: UpdateCodSettingsRequest): Observable<CodSettingsDto> {
    return this.api.put<CodSettingsDto, UpdateCodSettingsRequest>('/admin/cod-settings', request, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }
}
