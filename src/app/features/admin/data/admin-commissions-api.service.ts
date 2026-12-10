import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  ApiClientService,
  type CustomRequestStatusValue,
  type PagedResponse,
} from '../../../core/api';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors';
import type {
  AdminCustomRequestDetailDto,
  AdminCustomRequestSummaryDto,
  DeclineCommissionRequest,
  SendCommissionQuoteRequest,
} from './admin.models';

export interface ListAdminCommissionsParams {
  readonly status?: CustomRequestStatusValue | null;
  readonly page?: number;
  readonly pageSize?: number;
}

/**
 * Typed HTTP client for Store Admin Commissions & Quote Versioning:
 * - `GET /api/v1/admin/commissions`
 * - `GET /api/v1/admin/commissions/{id}`
 * - `POST /api/v1/admin/commissions/{id}/quotes`
 * - `POST /api/v1/admin/commissions/{id}/decline`
 */
@Injectable({ providedIn: 'root' })
export class AdminCommissionsApiService {
  private readonly api = inject(ApiClientService);

  listCommissions(
    params: ListAdminCommissionsParams = {},
  ): Observable<PagedResponse<AdminCustomRequestSummaryDto>> {
    return this.api.get<PagedResponse<AdminCustomRequestSummaryDto>>('/admin/commissions', {
      params: {
        status: params.status ?? undefined,
        page: params.page ?? 1,
        pageSize: params.pageSize ?? 20,
      },
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  getCommissionById(requestId: string): Observable<AdminCustomRequestDetailDto> {
    return this.api.get<AdminCustomRequestDetailDto>(
      `/admin/commissions/${encodeURIComponent(requestId)}`,
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  sendQuote(
    requestId: string,
    payload: SendCommissionQuoteRequest,
  ): Observable<AdminCustomRequestDetailDto> {
    const trimmedMessage = payload.message?.trim() ?? '';
    return this.api.post<AdminCustomRequestDetailDto, SendCommissionQuoteRequest>(
      `/admin/commissions/${encodeURIComponent(requestId)}/quotes`,
      {
        totalPrice: payload.totalPrice,
        depositPercent: payload.depositPercent,
        durationDays: payload.durationDays,
        message: trimmedMessage.length > 0 ? trimmedMessage : null,
        validDays: payload.validDays ?? null,
      },
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  declineCommission(
    requestId: string,
    reason?: string | null,
  ): Observable<AdminCustomRequestDetailDto> {
    const trimmed = reason?.trim() ?? '';
    return this.api.post<AdminCustomRequestDetailDto, DeclineCommissionRequest>(
      `/admin/commissions/${encodeURIComponent(requestId)}/decline`,
      {
        reason: trimmed.length > 0 ? trimmed : null,
      },
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }
}
