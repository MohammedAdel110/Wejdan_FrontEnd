import { HttpClient, HttpContext, HttpParams, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService, PagedResponse } from '../../../core/api';
import { AppLanguage } from '../../../core/i18n';
import { GALLERY_API_CONTRACT, SKIP_ERROR_TOAST } from '../../../core/interceptors';
import type {
  CheckoutQuoteDto,
  CheckoutQuoteRequest,
  OrderDetailDto,
  OrderSummaryDto,
  PaymentInitiationDto,
  PlaceOrderRequest,
} from './checkout.models';

/**
 * Typed HTTP client for `/api/v1/me/checkout` and `/api/v1/me/orders`
 * (`CheckoutController` & `CustomerOrdersController`).
 */
@Injectable({ providedIn: 'root' })
export class CheckoutApiService {
  private readonly api = inject(ApiClientService);
  private readonly http = inject(HttpClient);

  getQuote(request: CheckoutQuoteRequest): Observable<CheckoutQuoteDto> {
    return this.api.post<CheckoutQuoteDto, CheckoutQuoteRequest>(
      '/me/checkout/quote',
      {
        addressId: request.addressId ?? null,
        governorateId: request.governorateId ?? null,
        promoCode: request.promoCode ?? null,
      },
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  placeOrder(request: PlaceOrderRequest, idempotencyKey: string): Observable<OrderDetailDto> {
    return this.api.post<OrderDetailDto, PlaceOrderRequest>('/me/orders', request, {
      idempotencyKey,
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  listMyOrders(page = 1, pageSize = 25): Observable<PagedResponse<OrderSummaryDto>> {
    return this.api.get<PagedResponse<OrderSummaryDto>>('/me/orders', {
      params: { page, pageSize },
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  getMyOrderById(orderId: string): Observable<OrderDetailDto> {
    return this.api.get<OrderDetailDto>(`/me/orders/${encodeURIComponent(orderId)}`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  retryOrderPayment(orderId: string): Observable<PaymentInitiationDto> {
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
}
