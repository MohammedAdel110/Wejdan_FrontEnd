import { HttpClient, HttpContext, type HttpEvent } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  ApiClientService,
  type CustomRequestStatusValue,
  type PagedResponse,
} from '../../../../core/api';
import { GALLERY_API_CONTRACT, SKIP_ERROR_TOAST } from '../../../../core/interceptors';
import type { OrderDetailDto } from '../../../checkout/data/checkout.models';
import type {
  ApproveCommissionQuoteRequest,
  CustomRequestDetailDto,
  CustomRequestSummaryDto,
  SubmitCommissionPayload,
} from './commissions.models';

export interface ListMyCommissionsParams {
  readonly status?: CustomRequestStatusValue | null;
  readonly page?: number;
  readonly pageSize?: number;
}

/**
 * Typed HTTP client for `/api/v1/me/commissions` (`CustomerCommissionsController`).
 */
@Injectable({ providedIn: 'root' })
export class CommissionsApiService {
  private readonly api = inject(ApiClientService);
  private readonly http = inject(HttpClient);

  submitCommission(
    payload: SubmitCommissionPayload,
  ): Observable<HttpEvent<CustomRequestDetailDto>> {
    const formData = new FormData();
    formData.append('file', payload.file, payload.file.name);
    formData.append('widthCm', String(payload.widthCm));
    formData.append('heightCm', String(payload.heightCm));
    formData.append('mediumId', payload.mediumId);
    formData.append('wantsFrame', String(payload.wantsFrame));
    if (payload.notes.trim().length > 0) {
      formData.append('notes', payload.notes.trim());
    }

    return this.http.post<CustomRequestDetailDto>(
      `${GALLERY_API_CONTRACT.apiPrefix}/me/commissions`,
      formData,
      {
        reportProgress: true,
        observe: 'events',
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  listMyCommissions(
    params: ListMyCommissionsParams = {},
  ): Observable<PagedResponse<CustomRequestSummaryDto>> {
    return this.api.get<PagedResponse<CustomRequestSummaryDto>>('/me/commissions', {
      params: {
        status: params.status ?? undefined,
        page: params.page ?? 1,
        pageSize: params.pageSize ?? 15,
      },
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  getMyCommissionById(requestId: string): Observable<CustomRequestDetailDto> {
    return this.api.get<CustomRequestDetailDto>(
      `/me/commissions/${encodeURIComponent(requestId)}`,
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  approveQuote(
    requestId: string,
    request: ApproveCommissionQuoteRequest,
  ): Observable<OrderDetailDto> {
    return this.api.post<OrderDetailDto, ApproveCommissionQuoteRequest>(
      `/me/commissions/${encodeURIComponent(requestId)}/approve`,
      request,
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  rejectQuote(requestId: string): Observable<CustomRequestDetailDto> {
    return this.api.post<CustomRequestDetailDto, Record<string, never>>(
      `/me/commissions/${encodeURIComponent(requestId)}/reject`,
      {},
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  withdrawCommission(requestId: string): Observable<CustomRequestDetailDto> {
    return this.api.post<CustomRequestDetailDto, Record<string, never>>(
      `/me/commissions/${encodeURIComponent(requestId)}/withdraw`,
      {},
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }
}
