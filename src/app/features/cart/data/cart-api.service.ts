import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../../../core/api';
import { SKIP_AUTH_REDIRECT, SKIP_ERROR_TOAST } from '../../../core/interceptors';
import type {
  AddCartItemRequest,
  CartDto,
  GuestCartItemInput,
  UpdateCartItemRequest,
} from './cart.models';

/**
 * Typed HTTP client for `/api/v1/me/cart` endpoints (`CartController`).
 */
@Injectable({ providedIn: 'root' })
export class CartApiService {
  private readonly api = inject(ApiClientService);

  getMyCart(silent = true): Observable<CartDto> {
    const context = new HttpContext().set(SKIP_ERROR_TOAST, silent).set(SKIP_AUTH_REDIRECT, silent);
    return this.api.get<CartDto>('/me/cart', { context });
  }

  addItem(request: AddCartItemRequest): Observable<CartDto> {
    return this.api.post<CartDto, AddCartItemRequest>('/me/cart/items', request, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  updateItem(itemId: string, request: UpdateCartItemRequest): Observable<CartDto> {
    return this.api.patch<CartDto, UpdateCartItemRequest>(
      `/me/cart/items/${encodeURIComponent(itemId)}`,
      request,
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  removeItem(itemId: string): Observable<void> {
    return this.api.delete<void>(`/me/cart/items/${encodeURIComponent(itemId)}`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  mergeGuestCart(items: readonly GuestCartItemInput[]): Observable<CartDto> {
    return this.api.post<CartDto, { items: readonly GuestCartItemInput[] }>(
      '/me/cart/merge',
      { items },
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }
}
