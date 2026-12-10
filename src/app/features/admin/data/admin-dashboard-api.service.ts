import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  ApiClientService,
  type PagedResponse,
  type PaymentAnomalyStatusValue,
} from '../../../core/api';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors';
import type {
  AdminDashboardDto,
  PaymentAnomalyDto,
  ResolvePaymentAnomalyRequest,
} from './admin.models';

/**
 * Typed HTTP client for Store Admin Dashboard & Payment Anomalies:
 * - `GET /api/v1/admin/dashboard`
 * - `GET /api/v1/admin/payments/anomalies`
 * - `POST /api/v1/admin/payments/anomalies/{id}/resolve`
 */
@Injectable({ providedIn: 'root' })
export class AdminDashboardApiService {
  private readonly api = inject(ApiClientService);

  getDashboard(): Observable<AdminDashboardDto> {
    return this.api.get<AdminDashboardDto>('/admin/dashboard', {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  listPaymentAnomalies(params?: {
    readonly status?: PaymentAnomalyStatusValue | null;
    readonly page?: number;
    readonly pageSize?: number;
  }): Observable<PagedResponse<PaymentAnomalyDto>> {
    return this.api.get<PagedResponse<PaymentAnomalyDto>>('/admin/payments/anomalies', {
      params: {
        status: params?.status ?? undefined,
        page: params?.page ?? 1,
        pageSize: params?.pageSize ?? 5,
      },
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  resolvePaymentAnomaly(anomalyId: string, resolutionNote: string): Observable<PaymentAnomalyDto> {
    return this.api.post<PaymentAnomalyDto, ResolvePaymentAnomalyRequest>(
      `/admin/payments/anomalies/${encodeURIComponent(anomalyId)}/resolve`,
      { resolutionNote: resolutionNote.trim() },
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }
}
