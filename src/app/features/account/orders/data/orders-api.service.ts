import { HttpClient, HttpContext, HttpParams, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService, type OrderStatusValue, type PagedResponse } from '../../../../core/api';
import type { AppLanguage } from '../../../../core/i18n';
import { GALLERY_API_CONTRACT, SKIP_ERROR_TOAST } from '../../../../core/interceptors';
import type {
  CancelMyOrderRequest,
  CustomerReviewDto,
  CustomerReviewListItemDto,
  EditReviewRequest,
  OrderDetailDto,
  OrderSummaryDto,
  PaymentInitiationDto,
  SubmitReviewRequest,
} from './orders.models';

export interface ListMyOrdersParams {
  readonly status?: OrderStatusValue | null;
  readonly page?: number;
  readonly pageSize?: number;
}

/**
 * Typed HTTP client for Customer Orders, Invoices, and Verified Reviews:
 * - `GET /api/v1/me/orders`
 * - `GET /api/v1/me/orders/{id}`
 * - `POST /api/v1/me/orders/{id}/cancel`
 * - `POST /api/v1/me/orders/{id}/payments`
 * - `GET /api/v1/me/orders/{id}/invoice?lang=en|ar`
 * - `GET /api/v1/me/reviews`, `POST /api/v1/me/reviews`, `PUT /api/v1/me/reviews/{id}`
 */
@Injectable({ providedIn: 'root' })
export class OrdersApiService {
  private readonly api = inject(ApiClientService);
  private readonly http = inject(HttpClient);

  listMyOrders(params: ListMyOrdersParams = {}): Observable<PagedResponse<OrderSummaryDto>> {
    return this.api.get<PagedResponse<OrderSummaryDto>>('/me/orders', {
      params: {
        status: params.status ?? undefined,
        page: params.page ?? 1,
        pageSize: params.pageSize ?? 15,
      },
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  getMyOrderById(orderId: string): Observable<OrderDetailDto> {
    return this.api.get<OrderDetailDto>(`/me/orders/${encodeURIComponent(orderId)}`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  cancelMyOrder(orderId: string, note?: string | null): Observable<OrderDetailDto> {
    const trimmed = note?.trim() ?? '';
    return this.api.post<OrderDetailDto, CancelMyOrderRequest>(
      `/me/orders/${encodeURIComponent(orderId)}/cancel`,
      { note: trimmed.length > 0 ? trimmed : null },
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  initiatePayment(orderId: string): Observable<PaymentInitiationDto> {
    return this.api.post<PaymentInitiationDto, Record<string, never>>(
      `/me/orders/${encodeURIComponent(orderId)}/payments`,
      {},
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  downloadInvoice(orderId: string, lang: AppLanguage): Observable<HttpResponse<Blob>> {
    const url = `${GALLERY_API_CONTRACT.apiPrefix}/me/orders/${encodeURIComponent(orderId)}/invoice`;
    const params = new HttpParams().set('lang', lang);
    return this.http.get(url, {
      params,
      responseType: 'blob',
      observe: 'response',
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  listMyReviews(page = 1, pageSize = 100): Observable<PagedResponse<CustomerReviewListItemDto>> {
    return this.api.get<PagedResponse<CustomerReviewListItemDto>>('/me/reviews', {
      params: { page, pageSize },
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  submitReview(request: SubmitReviewRequest): Observable<CustomerReviewDto> {
    return this.api.post<CustomerReviewDto, SubmitReviewRequest>('/me/reviews', request, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  editReview(reviewId: string, request: EditReviewRequest): Observable<CustomerReviewDto> {
    return this.api.put<CustomerReviewDto, EditReviewRequest>(
      `/me/reviews/${encodeURIComponent(reviewId)}`,
      request,
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }
}
