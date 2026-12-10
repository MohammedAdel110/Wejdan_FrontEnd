import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../../../core/api';
import type { CurrentUserDto } from '../../../core/auth';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors';
import type {
  AddressDto,
  AddressRequest,
  GovernorateDto,
  UpdateProfileRequest,
} from './profile-api.models';

/**
 * Typed HTTP client for `/api/v1/me/profile`, `/api/v1/me/addresses`,
 * and `/api/v1/governorates` (`ProfileController` & `GovernoratesController`).
 */
@Injectable({ providedIn: 'root' })
export class ProfileApiService {
  private readonly api = inject(ApiClientService);

  getGovernorates(): Observable<readonly GovernorateDto[]> {
    return this.api.get<readonly GovernorateDto[]>('/governorates', {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  updateProfile(request: UpdateProfileRequest): Observable<CurrentUserDto> {
    return this.api.put<CurrentUserDto, UpdateProfileRequest>('/me/profile', request, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  listAddresses(): Observable<readonly AddressDto[]> {
    return this.api.get<readonly AddressDto[]>('/me/addresses', {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  createAddress(request: AddressRequest): Observable<AddressDto> {
    return this.api.post<AddressDto, AddressRequest>('/me/addresses', request, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  updateAddress(id: string, request: AddressRequest): Observable<AddressDto> {
    return this.api.put<AddressDto, AddressRequest>(`/me/addresses/${id}`, request, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  deleteAddress(id: string): Observable<void> {
    return this.api.delete<void>(`/me/addresses/${id}`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }
}
