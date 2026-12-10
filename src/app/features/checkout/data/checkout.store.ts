import { isPlatformBrowser } from '@angular/common';
import { Injectable, InjectionToken, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { PaymentMethod, PaymentMethodValue } from '../../../core/api';
import {
  AppHttpError,
  ErrorTranslationService,
  isAppHttpError,
} from '../../../core/error-handling';
import { AddressDto, AddressRequest, GovernorateDto, ProfileApiService } from '../../account/data';
import { CartApiService, CartDto, CartItemDto, CartStore } from '../../cart/data';
import { CheckoutApiService } from './checkout-api.service';
import {
  CheckoutQuoteDto,
  CheckoutQuoteLineDto,
  OrderDetailDto,
  PENDING_PAYMENT_ORDER_STORAGE_KEY,
  PriceChangedConflictState,
} from './checkout.models';

export type BrowserRedirectFn = (url: string) => void;

export const BROWSER_REDIRECT_FN = new InjectionToken<BrowserRedirectFn>('BROWSER_REDIRECT_FN', {
  providedIn: 'root',
  factory: () => (url: string) => {
    window.location.assign(url);
  },
});

export interface EnrichedCheckoutLine extends CheckoutQuoteLineDto {
  readonly coverThumbUrl: string | null;
  readonly widthCm: number;
  readonly heightCm: number;
  readonly slug: string | null;
}

export interface AvailabilityConflictState {
  readonly code: string;
  readonly message: string;
}

export type PlaceOrderOutcome =
  | { readonly kind: 'cod'; readonly order: OrderDetailDto }
  | {
      readonly kind: 'online_redirect';
      readonly order: OrderDetailDto;
      readonly checkoutUrl: string;
    }
  | { readonly kind: 'online_init_failed'; readonly order: OrderDetailDto }
  | { readonly kind: 'profile_incomplete' }
  | { readonly kind: 'conflict_handled' }
  | { readonly kind: 'error'; readonly message: string };

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `wejdan-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function buildLineKey(artworkId: string, variantId: string | null, isFramed: boolean): string {
  return `${artworkId}:${variantId ?? 'orig'}:${isFramed ? '1' : '0'}`;
}

/**
 * Signal-based Checkout state & atomic order orchestration (`FR-CHK-01`, `FR-CHK-02`, `FR-CHK-03`, `BR-16`, `BR-17`).
 */
@Injectable()
export class CheckoutStore {
  private readonly checkoutApi = inject(CheckoutApiService);
  private readonly profileApi = inject(ProfileApiService);
  private readonly cartApi = inject(CartApiService);
  private readonly cartStore = inject(CartStore);
  private readonly errorTranslator = inject(ErrorTranslationService);
  private readonly redirectFn = inject(BROWSER_REDIRECT_FN);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly _loadingInitial = signal(false);
  private readonly _initialError = signal<AppHttpError | null>(null);
  private readonly _cart = signal<CartDto | null>(null);
  private readonly _addresses = signal<readonly AddressDto[]>([]);
  private readonly _governorates = signal<readonly GovernorateDto[]>([]);
  private readonly _selectedAddressId = signal<string | null>(null);
  private readonly _paymentMethod = signal<PaymentMethodValue>(PaymentMethod.Online);

  private readonly _quote = signal<CheckoutQuoteDto | null>(null);
  private readonly _loadingQuote = signal(false);
  private readonly _quoteError = signal<AppHttpError | null>(null);

  private readonly _appliedPromoInput = signal<string | null>(null);
  private readonly _applyingPromo = signal(false);
  private readonly _promoErrorMessage = signal<string | null>(null);

  private readonly _savingAddress = signal(false);
  private readonly _placingOrder = signal(false);
  private readonly _placeOrderError = signal<string | null>(null);
  private readonly _priceChangedConflict = signal<PriceChangedConflictState | null>(null);
  private readonly _availabilityConflict = signal<AvailabilityConflictState | null>(null);

  // Stable Idempotency-Key bound to exact checkout payload signature (FR-CHK-02)
  private currentIdempotencySignature: string | null = null;
  private currentIdempotencyKey: string | null = null;

  readonly loadingInitial = this._loadingInitial.asReadonly();
  readonly initialError = this._initialError.asReadonly();
  readonly cart = this._cart.asReadonly();
  readonly addresses = this._addresses.asReadonly();
  readonly governorates = this._governorates.asReadonly();
  readonly selectedAddressId = this._selectedAddressId.asReadonly();
  readonly paymentMethod = this._paymentMethod.asReadonly();

  readonly quote = this._quote.asReadonly();
  readonly loadingQuote = this._loadingQuote.asReadonly();
  readonly quoteError = this._quoteError.asReadonly();

  readonly appliedPromoInput = this._appliedPromoInput.asReadonly();
  readonly applyingPromo = this._applyingPromo.asReadonly();
  readonly promoErrorMessage = this._promoErrorMessage.asReadonly();

  readonly savingAddress = this._savingAddress.asReadonly();
  readonly placingOrder = this._placingOrder.asReadonly();
  readonly placeOrderError = this._placeOrderError.asReadonly();
  readonly priceChangedConflict = this._priceChangedConflict.asReadonly();
  readonly availabilityConflict = this._availabilityConflict.asReadonly();

  readonly governoratesById = computed<ReadonlyMap<string, GovernorateDto>>(() => {
    const map = new Map<string, GovernorateDto>();
    for (const gov of this._governorates()) {
      map.set(gov.id, gov);
    }
    return map;
  });

  readonly sortedAddresses = computed<readonly AddressDto[]>(() => {
    const list = [...this._addresses()];
    list.sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
    return list;
  });

  readonly selectedAddress = computed<AddressDto | null>(() => {
    const id = this._selectedAddressId();
    if (!id) {
      return null;
    }
    return this._addresses().find((a) => a.id === id) ?? null;
  });

  readonly selectedGovernorate = computed<GovernorateDto | null>(() => {
    const addr = this.selectedAddress();
    if (!addr) {
      return null;
    }
    return this.governoratesById().get(addr.governorateId) ?? null;
  });

  /**
   * BR-16: Selected address's governorate has delivery disabled.
   */
  readonly isDeliveryDisabledForSelectedAddress = computed(() => {
    const gov = this.selectedGovernorate();
    if (gov && !gov.isDeliveryEnabled) {
      return true;
    }
    return this._quoteError()?.code === 'DELIVERY_UNAVAILABLE';
  });

  readonly isCartEmpty = computed(() => {
    const cart = this._cart();
    return cart !== null && cart.items.length === 0;
  });

  readonly hasUnavailableCartItems = computed(() => {
    const cart = this._cart();
    return Boolean(cart && cart.items.some((item) => !item.isAvailable));
  });

  readonly enrichedLines = computed<readonly EnrichedCheckoutLine[]>(() => {
    const q = this._quote();
    if (!q) {
      return [];
    }
    const cartItems = this._cart()?.items ?? [];
    const metaMap = new Map<string, CartItemDto>();
    for (const ci of cartItems) {
      metaMap.set(buildLineKey(ci.artworkId, ci.variantId, ci.isFramed), ci);
    }

    return q.lines.map((line) => {
      const match =
        metaMap.get(buildLineKey(line.artworkId, line.variantId, line.isFramed)) ??
        cartItems.find((ci) => ci.artworkId === line.artworkId);
      return {
        ...line,
        coverThumbUrl: match?.coverThumbUrl ?? null,
        widthCm: match?.widthCm ?? 0,
        heightCm: match?.heightCm ?? 0,
        slug: match?.slug ?? null,
      };
    });
  });

  readonly appliedPromo = computed(() => {
    const promo = this._quote()?.promo;
    return promo && promo.applied ? promo : null;
  });

  readonly codEligibility = computed(() => this._quote()?.codEligibility ?? null);

  readonly isCodEligible = computed(() => Boolean(this._quote()?.codEligibility.isEligible));

  readonly codDisabledReasonMessages = computed<readonly string[]>(() => {
    const elig = this._quote()?.codEligibility;
    if (!elig || elig.isEligible) {
      return [];
    }
    const codes =
      elig.reasonCodes.length > 0
        ? elig.reasonCodes
        : elig.primaryReasonCode
          ? [elig.primaryReasonCode]
          : ['COD_NOT_ALLOWED'];
    return codes.map((code) => this.errorTranslator.translate(code));
  });

  readonly isOnlineEligible = computed(() => {
    const q = this._quote();
    return Boolean(q && q.isOnlineEligible && q.total > 0);
  });

  readonly canPlaceOrder = computed(() => {
    if (
      this._loadingInitial() ||
      this._loadingQuote() ||
      this._placingOrder() ||
      this.isCartEmpty() ||
      this.hasUnavailableCartItems() ||
      this.isDeliveryDisabledForSelectedAddress() ||
      this._availabilityConflict() !== null
    ) {
      return false;
    }

    const q = this._quote();
    const addr = this.selectedAddress();
    if (!q || !addr) {
      return false;
    }

    const method = this._paymentMethod();
    if (method === PaymentMethod.Cod) {
      return this.isCodEligible();
    }
    return this.isOnlineEligible();
  });

  /**
   * Loads cart, saved addresses, and governorates in parallel, selects default address,
   * and fetches the authoritative server quote (`POST /api/v1/me/checkout/quote`).
   */
  async loadInitialData(): Promise<void> {
    this._loadingInitial.set(true);
    this._initialError.set(null);
    this._placeOrderError.set(null);
    this._availabilityConflict.set(null);
    this._priceChangedConflict.set(null);

    try {
      const [cart, addresses, governorates] = await Promise.all([
        firstValueFrom(this.cartApi.getMyCart(true)),
        firstValueFrom(this.profileApi.listAddresses()),
        firstValueFrom(this.profileApi.getGovernorates()),
      ]);

      this._cart.set(cart);
      this._addresses.set(addresses);
      this._governorates.set(governorates);

      const defaultAddr = addresses.find((a) => a.isDefault) ?? addresses[0] ?? null;
      this._selectedAddressId.set(defaultAddr?.id ?? null);

      const carriedPromo = this.cartStore.appliedPromoCode();
      this._appliedPromoInput.set(carriedPromo);

      if (cart.items.length > 0 && cart.items.every((i) => i.isAvailable) && defaultAddr) {
        const gov = governorates.find((g) => g.id === defaultAddr.governorateId);
        if (!gov || gov.isDeliveryEnabled) {
          await this.refreshQuote(defaultAddr.id, carriedPromo);
        } else {
          this._quote.set(null);
          this._quoteError.set(null);
        }
      }
    } catch (err: unknown) {
      if (isAppHttpError(err)) {
        this._initialError.set(err);
      } else {
        this._initialError.set({
          status: 0,
          code: 'NETWORK_ERROR',
          message: this.errorTranslator.translate('NETWORK_ERROR'),
          fieldErrors: {},
          extensions: {},
        });
      }
    } finally {
      this._loadingInitial.set(false);
    }
  }

  /**
   * Selects a saved delivery address and refreshes live quote, shipping fee, and COD eligibility.
   */
  async selectAddress(addressId: string): Promise<void> {
    if (this._selectedAddressId() === addressId && this._quote() !== null) {
      return;
    }

    this._selectedAddressId.set(addressId);
    this._placeOrderError.set(null);
    this._priceChangedConflict.set(null);
    this._quoteError.set(null);
    this.rotateIdempotencyKey();

    const addr = this._addresses().find((a) => a.id === addressId);
    if (!addr) {
      return;
    }

    const gov = this.governoratesById().get(addr.governorateId);
    if (gov && !gov.isDeliveryEnabled) {
      this._quote.set(null);
      return;
    }

    await this.refreshQuote(addressId, this._appliedPromoInput());
  }

  /**
   * Creates a new Egyptian delivery address inline during checkout and immediately selects it.
   */
  async createAndSelectAddress(
    request: AddressRequest,
  ): Promise<{ readonly ok: boolean; readonly error?: AppHttpError }> {
    this._savingAddress.set(true);
    try {
      const created = await firstValueFrom(this.profileApi.createAddress(request));
      const updatedList = request.isDefault
        ? [...this._addresses().map((a) => ({ ...a, isDefault: false })), created]
        : [...this._addresses(), created];
      this._addresses.set(updatedList);
      await this.selectAddress(created.id);
      return { ok: true };
    } catch (err: unknown) {
      return {
        ok: false,
        error: isAppHttpError(err) ? err : undefined,
      };
    } finally {
      this._savingAddress.set(false);
    }
  }

  /**
   * Selects payment method (`Online` or `Cod`) if currently eligible.
   */
  selectPaymentMethod(method: PaymentMethodValue): void {
    if (method === PaymentMethod.Cod && !this.isCodEligible()) {
      return;
    }
    if (method === PaymentMethod.Online && !this.isOnlineEligible()) {
      return;
    }
    if (this._paymentMethod() !== method) {
      this._paymentMethod.set(method);
      this._placeOrderError.set(null);
      this.rotateIdempotencyKey();
    }
  }

  /**
   * Applies a promo code against the selected delivery address (`POST /api/v1/me/checkout/quote`).
   */
  async applyPromoCode(rawCode: string): Promise<boolean> {
    const normalized = rawCode.trim().toUpperCase();
    if (!normalized) {
      await this.removePromoCode();
      return true;
    }

    const addressId = this._selectedAddressId();
    if (!addressId || this.isDeliveryDisabledForSelectedAddress()) {
      return false;
    }

    this._applyingPromo.set(true);
    this._promoErrorMessage.set(null);
    this._placeOrderError.set(null);

    try {
      const quote = await firstValueFrom(
        this.checkoutApi.getQuote({
          addressId,
          promoCode: normalized,
        }),
      );
      this._quote.set(quote);
      this.reconcileSelectedPaymentMethod(quote);
      this.rotateIdempotencyKey();

      if (quote.promo?.applied) {
        const appliedCode = quote.promo.code ?? normalized;
        this._appliedPromoInput.set(appliedCode);
        this.cartStore.setAppliedPromoCode(appliedCode);
        return true;
      }

      const errorCode = quote.promo?.errorCode ?? 'PROMO_INVALID';
      this._promoErrorMessage.set(
        this.errorTranslator.translate(errorCode, quote.promo?.errorMessage),
      );
      this._appliedPromoInput.set(null);
      this.cartStore.setAppliedPromoCode(null);
      return false;
    } catch (err: unknown) {
      if (isAppHttpError(err)) {
        const msg =
          err.status === 429 && err.retryAfterSeconds
            ? this.errorTranslator.translate('RATE_LIMITED', err.rawDetail, {
                seconds: err.retryAfterSeconds,
              })
            : err.message;
        this._promoErrorMessage.set(msg);
      } else {
        this._promoErrorMessage.set(this.errorTranslator.translate('INTERNAL_SERVER_ERROR'));
      }
      return false;
    } finally {
      this._applyingPromo.set(false);
    }
  }

  /**
   * Clears the applied promo code and refreshes the authoritative quote.
   */
  async removePromoCode(): Promise<void> {
    this._appliedPromoInput.set(null);
    this._promoErrorMessage.set(null);
    this.cartStore.setAppliedPromoCode(null);
    this.rotateIdempotencyKey();

    const addressId = this._selectedAddressId();
    if (addressId && !this.isDeliveryDisabledForSelectedAddress()) {
      await this.refreshQuote(addressId, null);
    }
  }

  /**
   * Fetches authoritative server pricing, shipping, promo discount, and COD eligibility.
   */
  async refreshQuote(
    addressId: string,
    promoCode: string | null,
  ): Promise<CheckoutQuoteDto | null> {
    this._loadingQuote.set(true);
    this._quoteError.set(null);
    this._promoErrorMessage.set(null);

    try {
      const quote = await firstValueFrom(
        this.checkoutApi.getQuote({
          addressId,
          promoCode: promoCode?.trim() || null,
        }),
      );
      this._quote.set(quote);
      this.reconcileSelectedPaymentMethod(quote);

      if (promoCode && quote.promo && !quote.promo.applied) {
        const errorCode = quote.promo.errorCode ?? 'PROMO_INVALID';
        this._promoErrorMessage.set(
          this.errorTranslator.translate(errorCode, quote.promo.errorMessage),
        );
        this._appliedPromoInput.set(null);
        this.cartStore.setAppliedPromoCode(null);
      } else if (quote.promo?.applied) {
        const appliedCode = quote.promo.code ?? promoCode;
        this._appliedPromoInput.set(appliedCode);
        this.cartStore.setAppliedPromoCode(appliedCode);
      }

      return quote;
    } catch (err: unknown) {
      this._quote.set(null);
      if (isAppHttpError(err)) {
        if (err.code === 'ARTWORK_UNAVAILABLE' || err.code === 'OUT_OF_STOCK') {
          this._availabilityConflict.set({ code: err.code, message: err.message });
          void this.cartStore.refreshServerCart();
        } else {
          this._quoteError.set(err);
        }
      } else {
        this._quoteError.set({
          status: 0,
          code: 'NETWORK_ERROR',
          message: this.errorTranslator.translate('NETWORK_ERROR'),
          fieldErrors: {},
          extensions: {},
        });
      }
      return null;
    } finally {
      this._loadingQuote.set(false);
    }
  }

  /**
   * Returns the current stable `Idempotency-Key` for the active checkout payload signature
   * (`addressId + paymentMethod + promoCode + expectedTotal`), creating a new UUID whenever
   * any of those inputs change.
   */
  getOrCreateIdempotencyKey(): string {
    const addressId = this._selectedAddressId() ?? '';
    const method = this._paymentMethod();
    const promo = this.appliedPromo()?.code ?? '';
    const expectedTotal = this._quote()?.total ?? 0;
    const signature = `${addressId}|${method}|${promo}|${expectedTotal.toFixed(2)}`;

    if (!this.currentIdempotencyKey || this.currentIdempotencySignature !== signature) {
      this.currentIdempotencySignature = signature;
      this.currentIdempotencyKey = generateUuid();
    }

    return this.currentIdempotencyKey;
  }

  /**
   * Forces a fresh `Idempotency-Key` on next order submission (used after accepting a price update).
   */
  rotateIdempotencyKey(): void {
    this.currentIdempotencySignature = null;
    this.currentIdempotencyKey = null;
  }

  /**
   * Atomically places the order via `POST /api/v1/me/orders` with stable `Idempotency-Key`.
   * Handles `409 PRICE_CHANGED`, `409 ARTWORK_UNAVAILABLE`, `409 OUT_OF_STOCK`, `422` rules,
   * COD confirmation, and Paymob hosted checkout redirection.
   */
  async placeOrder(): Promise<PlaceOrderOutcome> {
    if (!this.canPlaceOrder()) {
      return {
        kind: 'error',
        message: this.errorTranslator.translate('VALIDATION_ERROR'),
      };
    }

    const addressId = this._selectedAddressId()!;
    const quote = this._quote()!;
    const paymentMethod = this._paymentMethod();
    const effectivePromo = quote.promo?.applied ? quote.promo.code : null;
    const idempotencyKey = this.getOrCreateIdempotencyKey();

    this._placingOrder.set(true);
    this._placeOrderError.set(null);
    this._priceChangedConflict.set(null);

    try {
      const order = await firstValueFrom(
        this.checkoutApi.placeOrder(
          {
            addressId,
            paymentMethod,
            promoCode: effectivePromo,
            expectedTotal: quote.total,
          },
          idempotencyKey,
        ),
      );

      this.cartStore.clearAfterOrderPlaced();
      this.rotateIdempotencyKey();

      if (paymentMethod === PaymentMethod.Cod) {
        return { kind: 'cod', order };
      }

      // Online payment: store pending orderId in sessionStorage before redirecting to Paymob
      this.storePendingPaymentOrderId(order.id);

      let checkoutUrl = order.checkoutUrl;
      if (!checkoutUrl) {
        try {
          const initiated = await firstValueFrom(this.checkoutApi.retryOrderPayment(order.id));
          checkoutUrl = initiated.checkoutUrl;
        } catch {
          checkoutUrl = null;
        }
      }

      if (checkoutUrl) {
        this.redirectFn(checkoutUrl);
        return { kind: 'online_redirect', order, checkoutUrl };
      }

      return { kind: 'online_init_failed', order };
    } catch (err: unknown) {
      if (isAppHttpError(err)) {
        return await this.handlePlaceOrderError(err, addressId, quote.total, effectivePromo);
      }

      const fallback = this.errorTranslator.translate('NETWORK_ERROR');
      this._placeOrderError.set(fallback);
      return { kind: 'error', message: fallback };
    } finally {
      this._placingOrder.set(false);
    }
  }

  /**
   * Accepts the updated server total from a `409 PRICE_CHANGED` conflict,
   * rotates `Idempotency-Key`, and immediately submits the updated order.
   */
  async acceptPriceChangeAndPlaceOrder(): Promise<PlaceOrderOutcome> {
    const conflict = this._priceChangedConflict();
    if (!conflict) {
      return { kind: 'conflict_handled' };
    }

    if (conflict.updatedQuote) {
      this._quote.set(conflict.updatedQuote);
      this.reconcileSelectedPaymentMethod(conflict.updatedQuote);
    } else if (this._selectedAddressId()) {
      await this.refreshQuote(this._selectedAddressId()!, this._appliedPromoInput());
    }

    this._priceChangedConflict.set(null);
    this.rotateIdempotencyKey();
    return await this.placeOrder();
  }

  dismissPriceChangedModal(): void {
    const conflict = this._priceChangedConflict();
    if (conflict?.updatedQuote) {
      this._quote.set(conflict.updatedQuote);
      this.reconcileSelectedPaymentMethod(conflict.updatedQuote);
    }
    this._priceChangedConflict.set(null);
    this.rotateIdempotencyKey();
  }

  private async handlePlaceOrderError(
    err: AppHttpError,
    addressId: string,
    previousTotal: number,
    effectivePromo: string | null,
  ): Promise<PlaceOrderOutcome> {
    if (err.code === 'PRICE_CHANGED') {
      const ext = err.extensions;
      const extQuote =
        ext['quote'] && typeof ext['quote'] === 'object'
          ? (ext['quote'] as CheckoutQuoteDto)
          : null;
      const refreshedQuote = extQuote ?? (await this.refreshQuote(addressId, effectivePromo));
      const currentTotal =
        typeof ext['currentTotal'] === 'number'
          ? ext['currentTotal']
          : (refreshedQuote?.total ?? previousTotal);

      if (refreshedQuote) {
        this._quote.set(refreshedQuote);
        this.reconcileSelectedPaymentMethod(refreshedQuote);
      }

      this._priceChangedConflict.set({
        previousTotal:
          typeof ext['expectedTotal'] === 'number' ? ext['expectedTotal'] : previousTotal,
        currentTotal,
        updatedQuote: refreshedQuote,
      });
      this.rotateIdempotencyKey();
      return { kind: 'conflict_handled' };
    }

    if (err.code === 'ARTWORK_UNAVAILABLE' || err.code === 'OUT_OF_STOCK') {
      this._availabilityConflict.set({
        code: err.code,
        message: err.message,
      });
      this.rotateIdempotencyKey();
      void this.cartStore.refreshServerCart();
      return { kind: 'conflict_handled' };
    }

    if (err.code === 'PROFILE_INCOMPLETE') {
      return { kind: 'profile_incomplete' };
    }

    if (err.code === 'COD_NOT_ALLOWED') {
      this._placeOrderError.set(err.message);
      this.rotateIdempotencyKey();
      await this.refreshQuote(addressId, effectivePromo);
      return { kind: 'error', message: err.message };
    }

    if (err.code.startsWith('PROMO_')) {
      this._promoErrorMessage.set(err.message);
      this._appliedPromoInput.set(null);
      this.cartStore.setAppliedPromoCode(null);
      this.rotateIdempotencyKey();
      await this.refreshQuote(addressId, null);
      return { kind: 'error', message: err.message };
    }

    if (err.code === 'DELIVERY_UNAVAILABLE') {
      this._quoteError.set(err);
      this._quote.set(null);
      this.rotateIdempotencyKey();
      return { kind: 'error', message: err.message };
    }

    // For transient 5xx / network errors, KEEP currentIdempotencyKey intact so retrying is safe!
    this._placeOrderError.set(err.message);
    return { kind: 'error', message: err.message };
  }

  private reconcileSelectedPaymentMethod(quote: CheckoutQuoteDto): void {
    if (this._paymentMethod() === PaymentMethod.Cod && !quote.codEligibility.isEligible) {
      if (quote.isOnlineEligible && quote.total > 0) {
        this._paymentMethod.set(PaymentMethod.Online);
      }
    } else if (
      this._paymentMethod() === PaymentMethod.Online &&
      (!quote.isOnlineEligible || quote.total <= 0)
    ) {
      if (quote.codEligibility.isEligible) {
        this._paymentMethod.set(PaymentMethod.Cod);
      }
    }
  }

  private storePendingPaymentOrderId(orderId: string): void {
    if (!this.isBrowser) {
      return;
    }
    try {
      sessionStorage.setItem(PENDING_PAYMENT_ORDER_STORAGE_KEY, orderId);
    } catch {
      // Ignore storage restriction
    }
  }
}
