import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, effect, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  ArtworkAvailability,
  CatalogApiService,
  EditionType,
  FramingMode,
  PublicArtworkDetailDto,
} from '../../../core/api';
import { AuthStore } from '../../../core/auth';
import {
  AppHttpError,
  ErrorTranslationService,
  isAppHttpError,
} from '../../../core/error-handling';
import { ProfileApiService } from '../../account/data/profile-api.service';
import { CheckoutApiService } from '../../checkout/data/checkout-api.service';
import type { CheckoutQuoteDto } from '../../checkout/data/checkout.models';
import { CartApiService } from './cart-api.service';
import type {
  AddToBagFailureReason,
  AddToBagPayload,
  AddToBagResult,
  ArtworkFramingMeta,
  CartActionResult,
  CartDisplayItem,
  CartDto,
  CartPromoPreview,
  CartWarningDto,
  GuestCartItem,
  GuestCartItemInput,
} from './cart.models';

export const GUEST_CART_STORAGE_KEY = 'wejdan.guest_cart';
export const APPLIED_PROMO_STORAGE_KEY = 'wejdan.checkout_promo';

function buildGuestItemId(artworkId: string, variantId: string | null, isFramed: boolean): string {
  return `guest:${artworkId}:${variantId ?? 'orig'}:${isFramed ? 'framed' : 'unframed'}`;
}

function roundMoney(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

/**
 * Shared acquisition bag store bridging Guest (`localStorage`) and Customer (`/api/v1/me/cart`).
 * Powers the live header bag badge, Artwork Detail quick-add, `/cart` revalidation & promo
 * validation, and seamless promo/cart handoff into `/checkout`.
 */
@Injectable({ providedIn: 'root' })
export class CartStore {
  private readonly cartApi = inject(CartApiService);
  private readonly catalogApi = inject(CatalogApiService);
  private readonly checkoutApi = inject(CheckoutApiService);
  private readonly profileApi = inject(ProfileApiService);
  private readonly authStore = inject(AuthStore);
  private readonly errorTranslator = inject(ErrorTranslationService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly _serverCart = signal<CartDto | null>(null);
  private readonly _guestItems = signal<readonly GuestCartItem[]>([]);
  private readonly _guestDisplayItems = signal<readonly CartDisplayItem[] | null>(null);
  private readonly _guestWarnings = signal<readonly CartWarningDto[]>([]);
  private readonly _framingMetaBySlug = signal<Readonly<Record<string, ArtworkFramingMeta>>>({});
  private readonly _loading = signal(false);
  private readonly _mutating = signal(false);
  private readonly _busyItemId = signal<string | null>(null);
  private readonly _loadError = signal<AppHttpError | null>(null);

  private readonly _appliedPromoCode = signal<string | null>(null);
  private readonly _promoPreview = signal<CartPromoPreview | null>(null);
  private readonly _promoErrorCode = signal<string | null>(null);
  private readonly _promoErrorMessage = signal<string | null>(null);
  private readonly _applyingPromo = signal(false);

  private cachedFallbackGovernorateId: string | null = null;

  readonly serverCart = this._serverCart.asReadonly();
  readonly guestItems = this._guestItems.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly mutating = this._mutating.asReadonly();
  readonly busyItemId = this._busyItemId.asReadonly();
  readonly loadError = this._loadError.asReadonly();

  readonly appliedPromoCode = this._appliedPromoCode.asReadonly();
  readonly promoPreview = this._promoPreview.asReadonly();
  readonly promoErrorCode = this._promoErrorCode.asReadonly();
  readonly promoErrorMessage = this._promoErrorMessage.asReadonly();
  readonly applyingPromo = this._applyingPromo.asReadonly();

  readonly isStaffAccount = computed(
    () => this.authStore.isStoreAdmin() || this.authStore.isSuperAdmin(),
  );

  readonly itemCount = computed(() => {
    if (this.isStaffAccount()) {
      return 0;
    }
    if (this.authStore.isCustomer()) {
      const cart = this._serverCart();
      if (!cart) {
        return 0;
      }
      return cart.totalQuantity;
    }
    const revalidated = this._guestDisplayItems();
    if (revalidated) {
      return revalidated
        .filter((item) => item.isAvailable)
        .reduce((sum, item) => sum + item.quantity, 0);
    }
    return this._guestItems().reduce((sum, item) => sum + item.quantity, 0);
  });

  readonly totalCount = this.itemCount;

  readonly displayItems = computed<readonly CartDisplayItem[]>(() => {
    if (this.isStaffAccount()) {
      return [];
    }

    const framingMeta = this._framingMetaBySlug();

    if (this.authStore.isCustomer()) {
      const cart = this._serverCart();
      if (!cart) {
        return [];
      }
      return cart.items.map((item) => {
        const meta = item.slug ? framingMeta[item.slug] : undefined;
        const variantSurcharge =
          item.variantId && meta ? (meta.variantSurcharges[item.variantId] ?? 0) : 0;
        const framingSurcharge = meta
          ? item.variantId
            ? variantSurcharge
            : meta.framingSurcharge
          : 0;

        return {
          id: item.id,
          artworkId: item.artworkId,
          slug: item.slug,
          title: item.title || item.titleEn || item.titleAr,
          editionType: item.editionType,
          variantId: item.variantId,
          variantLabel: item.variantLabel,
          widthCm: item.widthCm,
          heightCm: item.heightCm,
          isFramed: item.isFramed,
          canToggleFraming: Boolean(item.isAvailable && meta?.framingMode === FramingMode.Both),
          framingSurcharge,
          quantity: item.quantity,
          priceWhenAdded: item.priceWhenAdded,
          currentUnitPrice: item.currentUnitPrice,
          lineSubtotal: item.lineSubtotal,
          priceChanged: item.priceChanged,
          isAvailable: item.isAvailable,
          availableStock: item.availableStock,
          coverThumbUrl: item.coverThumbUrl,
        };
      });
    }

    const revalidated = this._guestDisplayItems();
    if (revalidated) {
      return revalidated;
    }

    return this._guestItems().map((item) => {
      const meta = item.slug ? framingMeta[item.slug] : undefined;
      const variantSurcharge =
        item.variantId && meta ? (meta.variantSurcharges[item.variantId] ?? 0) : 0;
      const framingSurcharge = meta
        ? item.variantId
          ? variantSurcharge
          : meta.framingSurcharge
        : 0;

      return {
        id: buildGuestItemId(item.artworkId, item.variantId, item.isFramed),
        artworkId: item.artworkId,
        slug: item.slug,
        title: item.title,
        editionType: item.editionType,
        variantId: item.variantId,
        variantLabel: item.variantLabel,
        widthCm: item.widthCm,
        heightCm: item.heightCm,
        isFramed: item.isFramed,
        canToggleFraming: Boolean(meta?.framingMode === FramingMode.Both),
        framingSurcharge,
        quantity: item.quantity,
        priceWhenAdded: item.unitPrice,
        currentUnitPrice: item.unitPrice,
        lineSubtotal: roundMoney(item.unitPrice * item.quantity),
        priceChanged: false,
        isAvailable: true,
        availableStock: item.availableStock,
        coverThumbUrl: item.coverThumbUrl,
      };
    });
  });

  readonly warnings = computed<readonly CartWarningDto[]>(() => {
    if (this.isStaffAccount()) {
      return [];
    }
    if (this.authStore.isCustomer()) {
      return this._serverCart()?.warnings ?? [];
    }
    return this._guestWarnings();
  });

  readonly subtotal = computed(() => {
    if (this.isStaffAccount()) {
      return 0;
    }
    if (this.authStore.isCustomer()) {
      return this._serverCart()?.subtotal ?? 0;
    }
    return roundMoney(
      this.displayItems()
        .filter((item) => item.isAvailable)
        .reduce((sum, item) => sum + item.lineSubtotal, 0),
    );
  });

  readonly unavailableItems = computed(() =>
    this.displayItems().filter((item) => !item.isAvailable),
  );

  readonly hasUnavailableItems = computed(() => this.unavailableItems().length > 0);

  readonly canProceedToCheckout = computed(() => {
    if (this.isStaffAccount()) {
      return false;
    }
    const items = this.displayItems();
    return items.length > 0 && items.every((item) => item.isAvailable);
  });

  readonly estimatedTotalBeforeShipping = computed(() => {
    const sub = this.subtotal();
    const discount = this.authStore.isCustomer() ? (this._promoPreview()?.discountAmount ?? 0) : 0;
    return Math.max(0, roundMoney(sub - discount));
  });

  constructor() {
    if (this.isBrowser) {
      this._guestItems.set(this.readGuestCartFromStorage());
      this._appliedPromoCode.set(this.readAppliedPromoFromStorage());
    }

    // Automatically sync server cart when a Customer session becomes active in the browser
    effect(() => {
      if (!this.isBrowser) {
        return;
      }
      if (this.authStore.isCustomer()) {
        void this.refreshServerCart();
      } else {
        this._serverCart.set(null);
        this._promoPreview.set(null);
        this._promoErrorCode.set(null);
        this._promoErrorMessage.set(null);
      }
    });
  }

  /**
   * Lightweight silent sync of `GET /api/v1/me/cart` for an authenticated Customer (used by header badge).
   */
  async refreshServerCart(): Promise<CartDto | null> {
    if (!this.isBrowser || !this.authStore.isCustomer() || this._mutating()) {
      return this._serverCart();
    }

    this._loading.set(true);
    try {
      const cart = await firstValueFrom(this.cartApi.getMyCart(true));
      this._serverCart.set(cart);
      this._loadError.set(null);
      return cart;
    } catch {
      return null;
    } finally {
      this._loading.set(false);
    }
  }

  /**
   * Full page-level revalidation invoked on every `/:lang/cart` load (`FR-CART-02`).
   * - Customers: fetches authoritative `GET /api/v1/me/cart`, enriches framing modes, and re-checks any applied promo.
   * - Guests: fetches live public `GET /api/v1/artworks/{slug}` for every guest line without reserving inventory (`BR-31`).
   */
  async revalidateCartPage(): Promise<void> {
    if (!this.isBrowser || this.isStaffAccount()) {
      return;
    }

    this._loadError.set(null);
    this._loading.set(true);

    try {
      if (this.authStore.isCustomer()) {
        const cart = await firstValueFrom(this.cartApi.getMyCart(true));
        this._serverCart.set(cart);
        void this.hydrateFramingMetadataForSlugs(
          cart.items.filter((i) => i.isAvailable && i.slug).map((i) => i.slug),
        );

        const activePromo = this._appliedPromoCode();
        if (activePromo && cart.items.length > 0 && cart.items.every((i) => i.isAvailable)) {
          await this.applyPromoCode(activePromo);
        } else if (cart.items.length === 0) {
          this.removePromoCode();
        }
      } else {
        await this.revalidateGuestCartItems();
      }
    } catch (err: unknown) {
      if (isAppHttpError(err)) {
        this._loadError.set(err);
      } else {
        this._loadError.set({
          status: 0,
          code: 'NETWORK_ERROR',
          message: this.errorTranslator.translate('NETWORK_ERROR'),
          fieldErrors: {},
          extensions: {},
        });
      }
    } finally {
      this._loading.set(false);
    }
  }

  /**
   * Checks whether an Original artwork is already present in the active bag (BR-30).
   */
  hasOriginalInBag(artworkId: string): boolean {
    if (this.authStore.isCustomer()) {
      return Boolean(this._serverCart()?.items.some((item) => item.artworkId === artworkId));
    }
    return this._guestItems().some((item) => item.artworkId === artworkId);
  }

  /**
   * Adds an artwork or variant to the acquisition bag:
   * - Staff (`StoreAdmin` / `SuperAdmin`): blocked per SRS 2.2 actor matrix.
   * - Authenticated `Customer`: calls `POST /api/v1/me/cart/items` and refreshes live badge.
   * - Guest: persists to `localStorage['wejdan.guest_cart']` enforcing BR-30 & variant stock limits.
   */
  async addItem(payload: AddToBagPayload): Promise<AddToBagResult> {
    if (this.isStaffAccount()) {
      return { ok: false, reason: 'STAFF_FORBIDDEN' };
    }

    const quantity = Math.max(1, Math.floor(payload.quantity ?? 1));

    if (this.authStore.isCustomer()) {
      this._mutating.set(true);
      try {
        const updated = await firstValueFrom(
          this.cartApi.addItem({
            artworkId: payload.artworkId,
            variantId: payload.editionType === EditionType.Original ? null : payload.variantId,
            isFramed: payload.isFramed,
            quantity: payload.editionType === EditionType.Original ? 1 : quantity,
          }),
        );
        this._serverCart.set(updated);
        return { ok: true };
      } catch (err: unknown) {
        if (isAppHttpError(err)) {
          return {
            ok: false,
            reason: this.mapErrorCodeToReason(err.code),
            errorCode: err.code,
            message: err.message,
          };
        }
        return { ok: false, reason: 'API_ERROR' };
      } finally {
        this._mutating.set(false);
      }
    }

    return this.addGuestItem(payload, quantity);
  }

  /**
   * Updates quantity or framing on a bag line (`PATCH /api/v1/me/cart/items/{itemId}` or guest storage).
   * Enforces `BR-30`: Original items remain locked at quantity 1.
   */
  async updateLineItem(
    item: CartDisplayItem,
    nextQuantity: number,
    nextIsFramed?: boolean,
  ): Promise<CartActionResult> {
    if (this.isStaffAccount()) {
      return { ok: false, errorCode: 'FORBIDDEN' };
    }

    const targetQty =
      item.editionType === EditionType.Original ? 1 : Math.max(1, Math.floor(nextQuantity));
    const targetFramed = nextIsFramed ?? item.isFramed;

    if (item.editionType === EditionType.Original && nextQuantity > 1) {
      return {
        ok: false,
        errorCode: 'ORIGINAL_QUANTITY_LIMIT',
        message: this.errorTranslator.translate('ORIGINAL_QUANTITY_LIMIT'),
      };
    }

    if (this.authStore.isCustomer()) {
      this._busyItemId.set(item.id);
      this._mutating.set(true);
      try {
        const updated = await firstValueFrom(
          this.cartApi.updateItem(item.id, {
            quantity: targetQty,
            isFramed: targetFramed,
          }),
        );
        this._serverCart.set(updated);
        await this.recheckPromoAfterMutation(updated);
        return { ok: true };
      } catch (err: unknown) {
        if (isAppHttpError(err)) {
          return { ok: false, errorCode: err.code, message: err.message };
        }
        return {
          ok: false,
          errorCode: 'INTERNAL_SERVER_ERROR',
          message: this.errorTranslator.translate('INTERNAL_SERVER_ERROR'),
        };
      } finally {
        this._busyItemId.set(null);
        this._mutating.set(false);
      }
    }

    return this.updateGuestLineItem(item, targetQty, targetFramed);
  }

  /**
   * Removes a single item from the bag (`DELETE /api/v1/me/cart/items/{itemId}` or guest storage).
   */
  async removeLineItem(item: CartDisplayItem): Promise<CartActionResult> {
    if (this.isStaffAccount()) {
      return { ok: false, errorCode: 'FORBIDDEN' };
    }

    if (this.authStore.isCustomer()) {
      this._busyItemId.set(item.id);
      this._mutating.set(true);
      try {
        await firstValueFrom(this.cartApi.removeItem(item.id));
        const updated = await firstValueFrom(this.cartApi.getMyCart(true));
        this._serverCart.set(updated);
        await this.recheckPromoAfterMutation(updated);
        return { ok: true };
      } catch (err: unknown) {
        if (isAppHttpError(err)) {
          return { ok: false, errorCode: err.code, message: err.message };
        }
        return {
          ok: false,
          errorCode: 'INTERNAL_SERVER_ERROR',
          message: this.errorTranslator.translate('INTERNAL_SERVER_ERROR'),
        };
      } finally {
        this._busyItemId.set(null);
        this._mutating.set(false);
      }
    }

    const next = this._guestItems().filter(
      (entry) => buildGuestItemId(entry.artworkId, entry.variantId, entry.isFramed) !== item.id,
    );
    this.commitGuestItems(next);
    const currentDisplay = this._guestDisplayItems();
    if (currentDisplay) {
      this._guestDisplayItems.set(currentDisplay.filter((d) => d.id !== item.id));
      this._guestWarnings.set(this._guestWarnings().filter((w) => w.cartItemId !== item.id));
    }
    return { ok: true };
  }

  /**
   * Removes all unavailable items in one action (`FR-CART-02`).
   */
  async removeUnavailableItems(): Promise<void> {
    const unavailable = this.unavailableItems();
    if (unavailable.length === 0) {
      return;
    }

    if (this.authStore.isCustomer()) {
      this._mutating.set(true);
      try {
        for (const item of unavailable) {
          await firstValueFrom(this.cartApi.removeItem(item.id)).catch(() => null);
        }
        const updated = await firstValueFrom(this.cartApi.getMyCart(true));
        this._serverCart.set(updated);
        await this.recheckPromoAfterMutation(updated);
      } finally {
        this._mutating.set(false);
      }
      return;
    }

    const unavailableIds = new Set(unavailable.map((u) => u.id));
    const next = this._guestItems().filter(
      (entry) =>
        !unavailableIds.has(buildGuestItemId(entry.artworkId, entry.variantId, entry.isFramed)),
    );
    this.commitGuestItems(next);
    const currentDisplay = this._guestDisplayItems();
    if (currentDisplay) {
      this._guestDisplayItems.set(currentDisplay.filter((d) => !unavailableIds.has(d.id)));
      this._guestWarnings.set(
        this._guestWarnings().filter((w) => !w.cartItemId || !unavailableIds.has(w.cartItemId)),
      );
    }
  }

  /**
   * Validates and applies a promo code via authoritative server quote (`FR-CART-03`).
   * Falls back to the first delivery-enabled governorate if the customer has not added an address yet.
   */
  async applyPromoCode(rawCode: string): Promise<CartActionResult> {
    const normalized = rawCode.trim().toUpperCase();
    if (!normalized) {
      this.removePromoCode();
      return { ok: true };
    }

    if (!this.authStore.isCustomer()) {
      return { ok: false, errorCode: 'UNAUTHORIZED' };
    }

    this._applyingPromo.set(true);
    this._promoErrorCode.set(null);
    this._promoErrorMessage.set(null);

    try {
      const quote = await this.fetchCartPromoQuote(normalized);
      const promo = quote.promo;

      if (promo && promo.applied) {
        const appliedCode = promo.code ?? normalized;
        this.persistAppliedPromo(appliedCode);
        this._promoPreview.set({
          code: appliedCode,
          discountAmount: promo.discountAmount,
          eligibleSubtotal: promo.eligibleSubtotal,
          subtotal: quote.subtotal,
        });
        return { ok: true };
      }

      const errorCode = promo?.errorCode ?? 'PROMO_INVALID';
      const translated = this.errorTranslator.translate(errorCode, promo?.errorMessage);
      this.persistAppliedPromo(null);
      this._promoPreview.set(null);
      this._promoErrorCode.set(errorCode);
      this._promoErrorMessage.set(translated);
      return { ok: false, errorCode, message: translated };
    } catch (err: unknown) {
      this.persistAppliedPromo(null);
      this._promoPreview.set(null);
      if (isAppHttpError(err)) {
        const msg =
          err.status === 429 && err.retryAfterSeconds
            ? this.errorTranslator.translate('RATE_LIMITED', err.rawDetail, {
                seconds: err.retryAfterSeconds,
              })
            : err.message;
        this._promoErrorCode.set(err.code);
        this._promoErrorMessage.set(msg);
        return { ok: false, errorCode: err.code, message: msg };
      }
      const fallback = this.errorTranslator.translate('INTERNAL_SERVER_ERROR');
      this._promoErrorCode.set('INTERNAL_SERVER_ERROR');
      this._promoErrorMessage.set(fallback);
      return { ok: false, errorCode: 'INTERNAL_SERVER_ERROR', message: fallback };
    } finally {
      this._applyingPromo.set(false);
    }
  }

  /**
   * Syncs promo code state from CheckoutStore so `/cart` and `/checkout` stay aligned.
   */
  setAppliedPromoCode(code: string | null): void {
    const normalized = code?.trim().toUpperCase() || null;
    this.persistAppliedPromo(normalized);
    if (!normalized) {
      this._promoPreview.set(null);
      this._promoErrorCode.set(null);
      this._promoErrorMessage.set(null);
    }
  }

  /**
   * Removes any active promo code and clears promo errors.
   */
  removePromoCode(): void {
    this.persistAppliedPromo(null);
    this._promoPreview.set(null);
    this._promoErrorCode.set(null);
    this._promoErrorMessage.set(null);
  }

  /**
   * Returns payload formatted for `POST /api/v1/me/cart/merge`.
   */
  getGuestMergeInputs(): readonly GuestCartItemInput[] {
    return this._guestItems().map((item) => ({
      artworkId: item.artworkId,
      variantId: item.variantId,
      isFramed: item.isFramed,
      quantity: item.quantity,
    }));
  }

  /**
   * Merges any local guest cart items into the authenticated customer's server cart
   * via `POST /api/v1/me/cart/merge`, clears localStorage guest items, and updates the live badge.
   */
  async mergeGuestCartIfPresent(): Promise<{
    readonly merged: boolean;
    readonly cart: CartDto | null;
    readonly warningCount: number;
  }> {
    if (!this.isBrowser || !this.authStore.isCustomer()) {
      return { merged: false, cart: null, warningCount: 0 };
    }

    const guestInputs = this.getGuestMergeInputs();
    if (guestInputs.length === 0) {
      return { merged: false, cart: this._serverCart(), warningCount: 0 };
    }

    this._mutating.set(true);
    try {
      const mergedCart = await firstValueFrom(this.cartApi.mergeGuestCart(guestInputs));
      this._serverCart.set(mergedCart);
      this.clearGuestCart();
      return {
        merged: true,
        cart: mergedCart,
        warningCount: mergedCart.warnings.length,
      };
    } catch {
      return { merged: false, cart: this._serverCart(), warningCount: 0 };
    } finally {
      this._mutating.set(false);
    }
  }

  /**
   * Clears cached server cart & applied promo immediately after order placement.
   */
  clearAfterOrderPlaced(): void {
    const existingCartId = this._serverCart()?.cartId ?? '';
    this._serverCart.set({
      cartId: existingCartId,
      items: [],
      subtotal: 0,
      totalQuantity: 0,
      hasWarnings: false,
      warnings: [],
    });
    this.removePromoCode();
  }

  /**
   * Clears cached server cart state (used on explicit sign-out).
   */
  clearServerCart(): void {
    this._serverCart.set(null);
    this.removePromoCode();
  }

  /**
   * Clears local guest cart items (used after merge or manual clear).
   */
  clearGuestCart(): void {
    this._guestItems.set([]);
    this._guestDisplayItems.set(null);
    this._guestWarnings.set([]);
    if (this.isBrowser) {
      try {
        localStorage.removeItem(GUEST_CART_STORAGE_KEY);
      } catch {
        // Ignore storage quota/security errors
      }
    }
  }

  private async fetchCartPromoQuote(promoCode: string): Promise<CheckoutQuoteDto> {
    try {
      return await firstValueFrom(
        this.checkoutApi.getQuote({
          addressId: null,
          governorateId: null,
          promoCode,
        }),
      );
    } catch (err: unknown) {
      if (
        isAppHttpError(err) &&
        (err.code === 'GOVERNORATE_REQUIRED' || err.code === 'DELIVERY_UNAVAILABLE')
      ) {
        const fallbackGovId = await this.resolveFallbackGovernorateId();
        if (fallbackGovId) {
          return await firstValueFrom(
            this.checkoutApi.getQuote({
              addressId: null,
              governorateId: fallbackGovId,
              promoCode,
            }),
          );
        }
      }
      throw err;
    }
  }

  private async resolveFallbackGovernorateId(): Promise<string | null> {
    if (this.cachedFallbackGovernorateId) {
      return this.cachedFallbackGovernorateId;
    }
    const governorates = await firstValueFrom(this.profileApi.getGovernorates());
    const enabled = governorates.find((g) => g.isDeliveryEnabled);
    this.cachedFallbackGovernorateId = enabled?.id ?? null;
    return this.cachedFallbackGovernorateId;
  }

  private async recheckPromoAfterMutation(updatedCart: CartDto): Promise<void> {
    const activePromo = this._appliedPromoCode();
    if (!activePromo) {
      return;
    }
    if (updatedCart.items.length === 0 || updatedCart.items.some((i) => !i.isAvailable)) {
      this._promoPreview.set(null);
      if (updatedCart.items.length === 0) {
        this.removePromoCode();
      }
      return;
    }
    await this.applyPromoCode(activePromo);
  }

  private async hydrateFramingMetadataForSlugs(slugs: readonly string[]): Promise<void> {
    const uniqueSlugs = Array.from(new Set(slugs.filter((s) => Boolean(s))));
    if (uniqueSlugs.length === 0) {
      return;
    }

    const existing = this._framingMetaBySlug();
    const missing = uniqueSlugs.filter((slug) => !existing[slug]);
    if (missing.length === 0) {
      return;
    }

    const entries = await Promise.all(
      missing.map(async (slug) => {
        try {
          const detail = await firstValueFrom(this.catalogApi.getArtworkBySlug(slug));
          return [slug, this.extractFramingMeta(detail)] as const;
        } catch {
          return null;
        }
      }),
    );

    const nextMap: Record<string, ArtworkFramingMeta> = { ...this._framingMetaBySlug() };
    for (const pair of entries) {
      if (pair) {
        nextMap[pair[0]] = pair[1];
      }
    }
    this._framingMetaBySlug.set(nextMap);
  }

  private extractFramingMeta(detail: PublicArtworkDetailDto): ArtworkFramingMeta {
    const variantSurcharges: Record<string, number> = {};
    for (const variant of detail.variants) {
      variantSurcharges[variant.id] = variant.framingSurcharge;
    }
    return {
      framingMode: detail.framingMode,
      framingSurcharge: detail.framingSurcharge,
      variantSurcharges,
    };
  }

  /**
   * Revalidates every guest cart item against live public catalog details (`GET /api/v1/artworks/{slug}`)
   * without reserving any inventory (`BR-31`).
   */
  private async revalidateGuestCartItems(): Promise<void> {
    const rawItems = this.readGuestCartFromStorage();
    this._guestItems.set(rawItems);

    if (rawItems.length === 0) {
      this._guestDisplayItems.set([]);
      this._guestWarnings.set([]);
      return;
    }

    const uniqueSlugs = Array.from(new Set(rawItems.map((i) => i.slug).filter(Boolean)));
    const fetchedEntries = await Promise.all(
      uniqueSlugs.map(async (slug) => {
        try {
          const detail = await firstValueFrom(this.catalogApi.getArtworkBySlug(slug));
          return [slug, detail] as const;
        } catch {
          return [slug, null] as const;
        }
      }),
    );

    const detailBySlug = new Map<string, PublicArtworkDetailDto | null>(fetchedEntries);
    const framingMetaUpdates: Record<string, ArtworkFramingMeta> = { ...this._framingMetaBySlug() };
    const warnings: CartWarningDto[] = [];
    const displayItems: CartDisplayItem[] = [];
    const syncedGuestItems: GuestCartItem[] = [];

    for (const item of rawItems) {
      const id = buildGuestItemId(item.artworkId, item.variantId, item.isFramed);
      const detail = detailBySlug.get(item.slug) ?? null;

      if (!detail) {
        warnings.push({
          cartItemId: id,
          artworkId: item.artworkId,
          code: 'ARTWORK_UNAVAILABLE',
          message: this.errorTranslator.translate('ARTWORK_UNAVAILABLE'),
          oldPrice: null,
          newPrice: null,
          availableStock: 0,
        });
        displayItems.push({
          id,
          artworkId: item.artworkId,
          slug: item.slug,
          title: item.title,
          editionType: item.editionType,
          variantId: item.variantId,
          variantLabel: item.variantLabel,
          widthCm: item.widthCm,
          heightCm: item.heightCm,
          isFramed: item.isFramed,
          canToggleFraming: false,
          framingSurcharge: 0,
          quantity: item.editionType === EditionType.Original ? 1 : item.quantity,
          priceWhenAdded: item.unitPrice,
          currentUnitPrice: item.unitPrice,
          lineSubtotal: 0,
          priceChanged: false,
          isAvailable: false,
          availableStock: 0,
          coverThumbUrl: item.coverThumbUrl,
        });
        syncedGuestItems.push(item);
        continue;
      }

      framingMetaUpdates[detail.slug] = this.extractFramingMeta(detail);
      const coverThumbUrl =
        detail.media[0]?.thumbUrl ?? detail.media[0]?.cardUrl ?? item.coverThumbUrl;
      const isOriginal = detail.editionType === EditionType.Original;
      const effectiveQty = isOriginal ? 1 : item.quantity;

      const framingValid =
        (item.isFramed && detail.framingMode !== FramingMode.Unframed) ||
        (!item.isFramed && detail.framingMode !== FramingMode.Framed);

      let isAvailable = framingValid;
      let currentUnitPrice = item.unitPrice;
      let availableStock: number | null = null;
      let variantLabel = item.variantLabel;
      let widthCm = detail.widthCm;
      let heightCm = detail.heightCm;
      let framingSurcharge = detail.framingSurcharge;

      if (!framingValid) {
        const framingCode = item.isFramed ? 'FRAMING_NOT_AVAILABLE' : 'UNFRAMED_NOT_AVAILABLE';
        warnings.push({
          cartItemId: id,
          artworkId: detail.id,
          code: framingCode,
          message: this.errorTranslator.translate(framingCode),
          oldPrice: null,
          newPrice: null,
          availableStock: 0,
        });
      }

      if (isOriginal) {
        currentUnitPrice = roundMoney(
          detail.basePrice + (item.isFramed ? detail.framingSurcharge : 0),
        );
        availableStock = detail.availability === ArtworkAvailability.Available ? 1 : 0;
        if (
          detail.availability !== ArtworkAvailability.Available ||
          !detail.isAvailableForPurchase
        ) {
          isAvailable = false;
          warnings.push({
            cartItemId: id,
            artworkId: detail.id,
            code: 'ARTWORK_UNAVAILABLE',
            message: this.errorTranslator.translate('ARTWORK_UNAVAILABLE'),
            oldPrice: null,
            newPrice: null,
            availableStock: 0,
          });
        }
      } else {
        const variant = detail.variants.find((v) => v.id === item.variantId);
        if (!variant) {
          isAvailable = false;
          availableStock = 0;
          warnings.push({
            cartItemId: id,
            artworkId: detail.id,
            code: 'VARIANT_UNAVAILABLE',
            message: this.errorTranslator.translate('VARIANT_NOT_FOUND'),
            oldPrice: null,
            newPrice: null,
            availableStock: 0,
          });
        } else {
          variantLabel = variant.label;
          widthCm = variant.widthCm;
          heightCm = variant.heightCm;
          framingSurcharge = variant.framingSurcharge;
          currentUnitPrice = roundMoney(
            variant.price + (item.isFramed ? variant.framingSurcharge : 0),
          );
          availableStock = variant.stock;

          if (variant.stock <= 0 || !variant.inStock) {
            isAvailable = false;
            warnings.push({
              cartItemId: id,
              artworkId: detail.id,
              code: 'OUT_OF_STOCK',
              message: this.errorTranslator.translate('OUT_OF_STOCK'),
              oldPrice: null,
              newPrice: null,
              availableStock: 0,
            });
          } else if (variant.stock < effectiveQty) {
            isAvailable = false;
            warnings.push({
              cartItemId: id,
              artworkId: detail.id,
              code: 'STOCK_REDUCED',
              message: this.errorTranslator.translate('STOCK_REDUCED'),
              oldPrice: null,
              newPrice: null,
              availableStock: variant.stock,
            });
          }
        }
      }

      const priceChanged = framingValid && Math.abs(currentUnitPrice - item.unitPrice) > 0.005;
      if (priceChanged) {
        warnings.push({
          cartItemId: id,
          artworkId: detail.id,
          code: 'PRICE_CHANGED',
          message: this.errorTranslator.translate('PRICE_CHANGED'),
          oldPrice: item.unitPrice,
          newPrice: currentUnitPrice,
          availableStock,
        });
      }

      displayItems.push({
        id,
        artworkId: detail.id,
        slug: detail.slug,
        title: detail.title,
        editionType: detail.editionType,
        variantId: item.variantId,
        variantLabel,
        widthCm,
        heightCm,
        isFramed: item.isFramed,
        canToggleFraming: Boolean(isAvailable && detail.framingMode === FramingMode.Both),
        framingSurcharge,
        quantity: effectiveQty,
        priceWhenAdded: item.unitPrice,
        currentUnitPrice,
        lineSubtotal: isAvailable ? roundMoney(currentUnitPrice * effectiveQty) : 0,
        priceChanged,
        isAvailable,
        availableStock,
        coverThumbUrl,
      });

      syncedGuestItems.push({
        ...item,
        title: detail.title,
        variantLabel,
        widthCm,
        heightCm,
        quantity: effectiveQty,
        availableStock,
        coverThumbUrl,
      });
    }

    this._framingMetaBySlug.set(framingMetaUpdates);
    this._guestWarnings.set(warnings);
    this._guestDisplayItems.set(displayItems);
    this.commitGuestItems(syncedGuestItems);
  }

  private updateGuestLineItem(
    item: CartDisplayItem,
    targetQty: number,
    targetFramed: boolean,
  ): CartActionResult {
    const current = [...this._guestItems()];
    const index = current.findIndex(
      (entry) => buildGuestItemId(entry.artworkId, entry.variantId, entry.isFramed) === item.id,
    );
    if (index < 0) {
      return { ok: false, errorCode: 'CART_ITEM_NOT_FOUND' };
    }

    const existing = current[index];
    const framingDelta =
      targetFramed === item.isFramed
        ? 0
        : targetFramed
          ? item.framingSurcharge
          : -item.framingSurcharge;
    const nextUnitPrice = Math.max(0, roundMoney(item.currentUnitPrice + framingDelta));

    if (item.editionType === EditionType.MultiCopy) {
      const duplicateIndex = current.findIndex(
        (entry, idx) =>
          idx !== index &&
          entry.artworkId === existing.artworkId &&
          entry.variantId === existing.variantId &&
          entry.isFramed === targetFramed,
      );

      const otherLinesQty = current
        .filter(
          (entry, idx) =>
            idx !== index &&
            idx !== duplicateIndex &&
            entry.artworkId === existing.artworkId &&
            entry.variantId === existing.variantId,
        )
        .reduce((sum, entry) => sum + entry.quantity, 0);

      const mergedQty = targetQty + (duplicateIndex >= 0 ? current[duplicateIndex].quantity : 0);
      if (item.availableStock !== null && mergedQty + otherLinesQty > item.availableStock) {
        return {
          ok: false,
          errorCode: 'OUT_OF_STOCK',
          message: this.errorTranslator.translate('OUT_OF_STOCK'),
        };
      }

      if (duplicateIndex >= 0) {
        current[duplicateIndex] = {
          ...current[duplicateIndex],
          quantity: mergedQty,
          unitPrice: nextUnitPrice,
        };
        current.splice(index, 1);
      } else {
        current[index] = {
          ...existing,
          isFramed: targetFramed,
          quantity: targetQty,
          unitPrice: nextUnitPrice,
        };
      }
    } else {
      current[index] = {
        ...existing,
        isFramed: targetFramed,
        quantity: 1,
        unitPrice: nextUnitPrice,
      };
    }

    this.commitGuestItems(current);
    this._guestDisplayItems.set(null);
    this._guestWarnings.set([]);
    return { ok: true };
  }

  private addGuestItem(payload: AddToBagPayload, quantity: number): AddToBagResult {
    const current = [...this._guestItems()];

    if (payload.editionType === EditionType.Original) {
      // BR-30: An original artwork has quantity 1 and cannot be added twice
      if (current.some((item) => item.artworkId === payload.artworkId)) {
        return {
          ok: false,
          reason: 'ORIGINAL_ALREADY_IN_CART',
          errorCode: 'ORIGINAL_ALREADY_IN_CART',
        };
      }

      const nextItem: GuestCartItem = {
        artworkId: payload.artworkId,
        variantId: null,
        isFramed: payload.isFramed,
        quantity: 1,
        slug: payload.slug,
        title: payload.title,
        editionType: payload.editionType,
        variantLabel: null,
        widthCm: payload.widthCm,
        heightCm: payload.heightCm,
        unitPrice: payload.unitPrice,
        availableStock: 1,
        coverThumbUrl: payload.coverThumbUrl,
        addedAtUtc: new Date().toISOString(),
      };

      const nextList = [...current, nextItem];
      this.commitGuestItems(nextList);
      this._guestDisplayItems.set(null);
      return { ok: true };
    }

    // Multi-Copy edition: check combined stock across framed/unframed lines for same variant
    const existingIndex = current.findIndex(
      (item) =>
        item.artworkId === payload.artworkId &&
        item.variantId === payload.variantId &&
        item.isFramed === payload.isFramed,
    );

    const variantTotalInCart = current
      .filter(
        (item) => item.artworkId === payload.artworkId && item.variantId === payload.variantId,
      )
      .reduce((sum, item) => sum + item.quantity, 0);

    if (payload.availableStock !== null && variantTotalInCart + quantity > payload.availableStock) {
      return {
        ok: false,
        reason: 'OUT_OF_STOCK',
        errorCode: 'OUT_OF_STOCK',
      };
    }

    if (existingIndex >= 0) {
      const existing = current[existingIndex];
      current[existingIndex] = {
        ...existing,
        quantity: existing.quantity + quantity,
        unitPrice: payload.unitPrice,
        availableStock: payload.availableStock,
      };
    } else {
      current.push({
        artworkId: payload.artworkId,
        variantId: payload.variantId,
        isFramed: payload.isFramed,
        quantity,
        slug: payload.slug,
        title: payload.title,
        editionType: payload.editionType,
        variantLabel: payload.variantLabel,
        widthCm: payload.widthCm,
        heightCm: payload.heightCm,
        unitPrice: payload.unitPrice,
        availableStock: payload.availableStock,
        coverThumbUrl: payload.coverThumbUrl,
        addedAtUtc: new Date().toISOString(),
      });
    }

    this.commitGuestItems(current);
    this._guestDisplayItems.set(null);
    return { ok: true };
  }

  private commitGuestItems(items: readonly GuestCartItem[]): void {
    this._guestItems.set(items);
    if (!this.isBrowser) {
      return;
    }
    try {
      localStorage.setItem(GUEST_CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota/private-mode exceptions
    }
  }

  private readGuestCartFromStorage(): readonly GuestCartItem[] {
    if (!this.isBrowser) {
      return [];
    }
    try {
      const raw = localStorage.getItem(GUEST_CART_STORAGE_KEY);
      if (!raw) {
        return [];
      }
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return [];
      }
      return parsed.filter(
        (entry): entry is GuestCartItem =>
          typeof entry === 'object' &&
          entry !== null &&
          typeof (entry as GuestCartItem).artworkId === 'string' &&
          typeof (entry as GuestCartItem).isFramed === 'boolean' &&
          typeof (entry as GuestCartItem).quantity === 'number' &&
          (entry as GuestCartItem).quantity > 0,
      );
    } catch {
      return [];
    }
  }

  private persistAppliedPromo(code: string | null): void {
    this._appliedPromoCode.set(code);
    if (!this.isBrowser) {
      return;
    }
    try {
      if (code) {
        sessionStorage.setItem(APPLIED_PROMO_STORAGE_KEY, code);
      } else {
        sessionStorage.removeItem(APPLIED_PROMO_STORAGE_KEY);
      }
    } catch {
      // Ignore sessionStorage restrictions
    }
  }

  private readAppliedPromoFromStorage(): string | null {
    if (!this.isBrowser) {
      return null;
    }
    try {
      const raw = sessionStorage.getItem(APPLIED_PROMO_STORAGE_KEY);
      const trimmed = raw?.trim().toUpperCase();
      return trimmed ? trimmed : null;
    } catch {
      return null;
    }
  }

  private mapErrorCodeToReason(code: string): AddToBagFailureReason {
    switch (code) {
      case 'ORIGINAL_ALREADY_IN_CART':
        return 'ORIGINAL_ALREADY_IN_CART';
      case 'OUT_OF_STOCK':
        return 'OUT_OF_STOCK';
      case 'ARTWORK_UNAVAILABLE':
        return 'ARTWORK_UNAVAILABLE';
      default:
        return 'API_ERROR';
    }
  }
}
