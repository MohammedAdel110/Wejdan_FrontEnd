import type { EditionTypeValue, FramingModeValue } from '../../../core/api';

/**
 * Exact backend contracts verified from:
 * - `Gallery.Api/Controllers/CustomerCartAndCheckoutControllers.cs`
 * - `Gallery.Application/Cart/CartCommandsAndQueries.cs`
 */

export interface AddCartItemRequest {
  readonly artworkId: string;
  readonly variantId: string | null;
  readonly isFramed: boolean;
  readonly quantity: number;
}

export interface UpdateCartItemRequest {
  readonly quantity: number;
  readonly isFramed?: boolean | null;
}

export interface GuestCartItemInput {
  readonly artworkId: string;
  readonly variantId: string | null;
  readonly isFramed: boolean;
  readonly quantity: number;
}

export interface CartWarningDto {
  readonly cartItemId: string | null;
  readonly artworkId: string;
  readonly code: string;
  readonly message: string;
  readonly oldPrice: number | null;
  readonly newPrice: number | null;
  readonly availableStock: number | null;
}

export interface CartItemDto {
  readonly id: string;
  readonly artworkId: string;
  readonly slug: string;
  readonly title: string;
  readonly titleEn: string;
  readonly titleAr: string;
  readonly editionType: EditionTypeValue;
  readonly variantId: string | null;
  readonly variantLabel: string | null;
  readonly widthCm: number;
  readonly heightCm: number;
  readonly isFramed: boolean;
  readonly quantity: number;
  readonly priceWhenAdded: number;
  readonly currentUnitPrice: number;
  readonly lineSubtotal: number;
  readonly priceChanged: boolean;
  readonly isAvailable: boolean;
  readonly availableStock: number | null;
  readonly coverThumbUrl: string | null;
}

export interface CartDto {
  readonly cartId: string;
  readonly items: readonly CartItemDto[];
  readonly subtotal: number;
  readonly totalQuantity: number;
  readonly hasWarnings: boolean;
  readonly warnings: readonly CartWarningDto[];
}

/**
 * Persisted guest cart item in `localStorage['wejdan.guest_cart']`.
 * Carries the exact `GuestCartItemInput` fields for seamless `POST /api/v1/me/cart/merge`
 * alongside lightweight display metadata for `/cart`.
 */
export interface GuestCartItem extends GuestCartItemInput {
  readonly slug: string;
  readonly title: string;
  readonly editionType: EditionTypeValue;
  readonly variantLabel: string | null;
  readonly widthCm: number;
  readonly heightCm: number;
  readonly unitPrice: number;
  readonly availableStock: number | null;
  readonly coverThumbUrl: string | null;
  readonly addedAtUtc: string;
}

/**
 * Revalidated cart row model rendered uniformly for both Customers and Guests on `/:lang/cart`.
 */
export interface CartDisplayItem {
  readonly id: string;
  readonly artworkId: string;
  readonly slug: string;
  readonly title: string;
  readonly editionType: EditionTypeValue;
  readonly variantId: string | null;
  readonly variantLabel: string | null;
  readonly widthCm: number;
  readonly heightCm: number;
  readonly isFramed: boolean;
  readonly canToggleFraming: boolean;
  readonly framingSurcharge: number;
  readonly quantity: number;
  readonly priceWhenAdded: number;
  readonly currentUnitPrice: number;
  readonly lineSubtotal: number;
  readonly priceChanged: boolean;
  readonly isAvailable: boolean;
  readonly availableStock: number | null;
  readonly coverThumbUrl: string | null;
}

export interface CartPromoPreview {
  readonly code: string;
  readonly discountAmount: number;
  readonly eligibleSubtotal: number;
  readonly subtotal: number;
}

export interface ArtworkFramingMeta {
  readonly framingMode: FramingModeValue;
  readonly framingSurcharge: number;
  readonly variantSurcharges: Readonly<Record<string, number>>;
}

export interface AddToBagPayload {
  readonly artworkId: string;
  readonly slug: string;
  readonly title: string;
  readonly editionType: EditionTypeValue;
  readonly variantId: string | null;
  readonly variantLabel: string | null;
  readonly widthCm: number;
  readonly heightCm: number;
  readonly isFramed: boolean;
  readonly quantity?: number;
  readonly unitPrice: number;
  readonly availableStock: number | null;
  readonly coverThumbUrl: string | null;
}

export type AddToBagFailureReason =
  | 'STAFF_FORBIDDEN'
  | 'ORIGINAL_ALREADY_IN_CART'
  | 'OUT_OF_STOCK'
  | 'ARTWORK_UNAVAILABLE'
  | 'API_ERROR';

export interface AddToBagResult {
  readonly ok: boolean;
  readonly reason?: AddToBagFailureReason;
  readonly errorCode?: string;
  readonly message?: string;
}

export interface CartActionResult {
  readonly ok: boolean;
  readonly errorCode?: string;
  readonly message?: string;
}
