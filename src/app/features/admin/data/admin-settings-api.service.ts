import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../../../core/api';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors';
import type {
  CodSettingsDto,
  StoreProfileSettingsDto,
  UpdateCodSettingsRequest,
  UpdateStoreProfileSettingsRequest,
} from './admin-catalog.models';

/**
 * Typed HTTP client for Store Admin Profile Settings & COD Policy
 * (`/api/v1/admin/settings`, `/api/v1/admin/cod-settings`).
 * Verified against `AdminAndSuperControllers.cs` & `AdminCommerceControllers.cs`.
 */
@Injectable({ providedIn: 'root' })
export class AdminSettingsApiService {
  private readonly api = inject(ApiClientService);

  getProfileSettings(): Observable<StoreProfileSettingsDto> {
    return this.api.get<StoreProfileSettingsDto>('/admin/settings', {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  updateProfileSettings(
    request: UpdateStoreProfileSettingsRequest,
  ): Observable<StoreProfileSettingsDto> {
    return this.api.put<StoreProfileSettingsDto, UpdateStoreProfileSettingsRequest>(
      '/admin/settings',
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
