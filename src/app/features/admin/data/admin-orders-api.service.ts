import { HttpClient, HttpContext, HttpParams, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService, type PagedResponse } from '../../../core/api';
import type { AppLanguage } from '../../../core/i18n';
import { GALLERY_API_CONTRACT, SKIP_ERROR_TOAST } from '../../../core/interceptors';
import type { GovernorateDto } from '../../account/data/profile-api.models';
import type {
  AdminOrderFilterParams,
  AdvanceOrderStatusRequest,
  CancelAdminOrderRequest,
  OrderDetailDto,
  OrderSummaryDto,
  RecordOrderRefundRequest,
} from './admin.models';

/**
 * Typed HTTP client for Store Admin Orders Fulfilment & Refund Recording:
 * - `GET /api/v1/admin/orders`
 * - `GET /api/v1/admin/orders/{id}`
 * - `POST /api/v1/admin/orders/{id}/status`
 * - `POST /api/v1/admin/orders/{id}/cancel`
 * - `POST /api/v1/admin/orders/{id}/refund-record`
 * - `GET /api/v1/admin/orders/{id}/invoice?lang=en|ar`
 * - `GET /api/v1/governorates`
 */
@Injectable({ providedIn: 'root' })
export class AdminOrdersApiService {
  private readonly api = inject(ApiClientService);
  private readonly http = inject(HttpClient);

  listOrders(filter: AdminOrderFilterParams = {}): Observable<PagedResponse<OrderSummaryDto>> {
    return this.api.get<PagedResponse<OrderSummaryDto>>('/admin/orders', {
      params: {
        status: filter.status ?? undefined,
        paymentStatus: filter.paymentStatus ?? undefined,
        paymentMethod: filter.paymentMethod ?? undefined,
        governorateId: filter.governorateId ?? undefined,
        fromUtc: filter.fromUtc ?? undefined,
        toUtc: filter.toUtc ?? undefined,
        orderNumber: filter.orderNumber ?? undefined,
        phone: filter.phone ?? undefined,
        page: filter.page ?? 1,
        pageSize: filter.pageSize ?? 20,
      },
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  getOrderById(orderId: string): Observable<OrderDetailDto> {
    return this.api.get<OrderDetailDto>(`/admin/orders/${encodeURIComponent(orderId)}`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  advanceStatus(orderId: string, request: AdvanceOrderStatusRequest): Observable<OrderDetailDto> {
    const trimmedNote = request.note?.trim() ?? '';
    return this.api.post<OrderDetailDto, AdvanceOrderStatusRequest>(
      `/admin/orders/${encodeURIComponent(orderId)}/status`,
      {
        targetStatus: request.targetStatus,
        note: trimmedNote.length > 0 ? trimmedNote : null,
      },
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  cancelOrder(orderId: string, request: CancelAdminOrderRequest): Observable<OrderDetailDto> {
    const trimmedReason = request.reason?.trim() ?? request.note?.trim() ?? '';
    return this.api.post<OrderDetailDto, CancelAdminOrderRequest>(
      `/admin/orders/${encodeURIComponent(orderId)}/cancel`,
      {
        reasonCode: request.reasonCode ?? null,
        reason: trimmedReason.length > 0 ? trimmedReason : null,
      },
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  recordRefund(orderId: string, request: RecordOrderRefundRequest): Observable<OrderDetailDto> {
    const trimmedNote = request.note?.trim() ?? '';
    return this.api.post<OrderDetailDto, RecordOrderRefundRequest>(
      `/admin/orders/${encodeURIComponent(orderId)}/refund-record`,
      {
        amount: request.amount,
        gatewayRefundReference: request.gatewayRefundReference.trim(),
        note: trimmedNote.length > 0 ? trimmedNote : null,
      },
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  downloadInvoice(orderId: string, lang: AppLanguage): Observable<HttpResponse<Blob>> {
    const url = `${GALLERY_API_CONTRACT.apiPrefix}/admin/orders/${encodeURIComponent(orderId)}/invoice`;
    const params = new HttpParams().set('lang', lang);
    return this.http.get(url, {
      params,
      responseType: 'blob',
      observe: 'response',
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  listGovernorates(): Observable<readonly GovernorateDto[]> {
    return this.api.get<readonly GovernorateDto[]>('/governorates', {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }
}
