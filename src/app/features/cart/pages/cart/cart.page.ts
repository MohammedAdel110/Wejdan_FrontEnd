import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AlertTriangle,
  ArrowRight,
  Frame,
  Lock,
  LucideAngularModule,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Trash2,
} from 'lucide-angular';
import { EditionType } from '../../../../core/api';
import { AuthStore } from '../../../../core/auth';
import { ErrorTranslationService } from '../../../../core/error-handling';
import { LanguageService } from '../../../../core/i18n';
import { BdiDirective, WatermarkProtectDirective } from '../../../../shared/directives';
import { MoneyPipe } from '../../../../shared/pipes';
import {
  ToastService,
  UiBadgeComponent,
  UiButtonComponent,
  UiEmptyStateComponent,
  UiErrorStateComponent,
  UiSkeletonComponent,
} from '../../../../shared/ui';
import { PromoCodeBoxComponent } from '../../../checkout/components/promo-code-box/promo-code-box.component';
import { CartDisplayItem, CartStore, CartWarningDto } from '../../data';

/**
 * Museum-grade Shopping Bag / Cart (`/:lang/cart`, RenderMode.Client).
 * Implements FR-CART-01, FR-CART-02 (authoritative revalidation on load),
 * FR-CART-03 (server promo validation), BR-30 (Original qty=1 lock), and BR-31.
 */
@Component({
  selector: 'app-cart-page',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoPipe,
    LucideAngularModule,
    BdiDirective,
    WatermarkProtectDirective,
    MoneyPipe,
    UiBadgeComponent,
    UiButtonComponent,
    UiEmptyStateComponent,
    UiErrorStateComponent,
    UiSkeletonComponent,
    PromoCodeBoxComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cart.page.html',
  styleUrl: './cart.page.css',
})
export class CartPageComponent {
  protected readonly cartStore = inject(CartStore);
  protected readonly authStore = inject(AuthStore);
  protected readonly language = inject(LanguageService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);
  private readonly errorTranslator = inject(ErrorTranslationService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  protected readonly EditionType = EditionType;

  protected readonly BagIcon = ShoppingBag;
  protected readonly AlertIcon = AlertTriangle;
  protected readonly TrashIcon = Trash2;
  protected readonly PlusIcon = Plus;
  protected readonly MinusIcon = Minus;
  protected readonly TagIcon = Tag;
  protected readonly ArrowIcon = ArrowRight;
  protected readonly LockIcon = Lock;
  protected readonly ShieldIcon = ShieldCheck;
  protected readonly FrameIcon = Frame;

  protected readonly liveAnnouncement = signal('');

  protected readonly isGuest = computed(
    () => !this.authStore.isCustomer() && !this.cartStore.isStaffAccount(),
  );

  protected readonly signInQueryParams = computed(() => ({
    returnUrl: `/${this.language.lang()}/checkout`,
  }));

  protected readonly staffDashboardLink = computed(() =>
    this.authStore.isSuperAdmin() ? this.language.link('super') : this.language.link('admin'),
  );

  constructor() {
    if (this.isBrowser) {
      void this.cartStore.revalidateCartPage();
    }
  }

  protected formatWarningText(warning: CartWarningDto): string {
    if (
      warning.code === 'PRICE_CHANGED' &&
      warning.oldPrice !== null &&
      warning.newPrice !== null
    ) {
      const lang = this.language.lang();
      const oldFormatted = this.formatAmount(warning.oldPrice, lang);
      const newFormatted = this.formatAmount(warning.newPrice, lang);
      return this.transloco.translate('cart.warnings.priceChanged', {
        oldPrice: oldFormatted,
        newPrice: newFormatted,
      });
    }

    if (warning.code === 'STOCK_REDUCED' && warning.availableStock !== null) {
      return this.transloco.translate('cart.warnings.stockReduced', {
        count: warning.availableStock,
      });
    }

    return this.errorTranslator.translate(warning.code, warning.message);
  }

  protected async decrementQuantity(item: CartDisplayItem): Promise<void> {
    if (
      item.editionType === EditionType.Original ||
      item.quantity <= 1 ||
      this.isItemBusy(item.id)
    ) {
      return;
    }
    const res = await this.cartStore.updateLineItem(item, item.quantity - 1);
    if (!res.ok && res.message) {
      this.toast.error(res.message);
    } else if (res.ok) {
      this.announce('cart.a11y.quantityUpdated', { title: item.title, qty: item.quantity - 1 });
    }
  }

  protected async incrementQuantity(item: CartDisplayItem): Promise<void> {
    if (item.editionType === EditionType.Original || this.isItemBusy(item.id)) {
      return;
    }
    if (item.availableStock !== null && item.quantity >= item.availableStock) {
      return;
    }
    const res = await this.cartStore.updateLineItem(item, item.quantity + 1);
    if (!res.ok && res.message) {
      this.toast.error(res.message);
    } else if (res.ok) {
      this.announce('cart.a11y.quantityUpdated', { title: item.title, qty: item.quantity + 1 });
    }
  }

  protected async toggleFraming(item: CartDisplayItem): Promise<void> {
    if (!item.canToggleFraming || this.isItemBusy(item.id)) {
      return;
    }
    const nextFramed = !item.isFramed;
    const res = await this.cartStore.updateLineItem(item, item.quantity, nextFramed);
    if (!res.ok && res.message) {
      this.toast.error(res.message);
    } else if (res.ok) {
      this.announce('cart.a11y.framingUpdated', {
        title: item.title,
        framing: this.transloco.translate(
          nextFramed ? 'artwork.configurator.framed' : 'artwork.configurator.unframed',
        ),
      });
    }
  }

  protected async removeItem(item: CartDisplayItem): Promise<void> {
    if (this.isItemBusy(item.id)) {
      return;
    }
    const res = await this.cartStore.removeLineItem(item);
    if (!res.ok && res.message) {
      this.toast.error(res.message);
      return;
    }
    this.toast.info(this.transloco.translate('cart.toast.removed', { title: item.title }));
    this.announce('cart.toast.removed', { title: item.title });
  }

  protected async removeUnavailable(): Promise<void> {
    await this.cartStore.removeUnavailableItems();
    this.toast.info(this.transloco.translate('cart.toast.unavailableRemoved'));
    this.announce('cart.toast.unavailableRemoved');
  }

  protected async applyPromo(code: string): Promise<void> {
    if (!code || this.cartStore.applyingPromo()) {
      return;
    }
    const res = await this.cartStore.applyPromoCode(code);
    if (res.ok) {
      this.announce('cart.promo.appliedAnnouncement', { code });
    } else if (res.message) {
      this.liveAnnouncement.set(res.message);
    }
  }

  protected clearPromo(): void {
    this.cartStore.removePromoCode();
    this.announce('cart.promo.removedAnnouncement');
  }

  protected proceedToCheckout(): void {
    if (!this.cartStore.canProceedToCheckout()) {
      return;
    }
    if (this.isGuest()) {
      void this.router.navigate(this.language.link('sign-in'), {
        queryParams: this.signInQueryParams(),
      });
      return;
    }
    void this.router.navigate(this.language.link('checkout'));
  }

  protected isItemBusy(itemId: string): boolean {
    return this.cartStore.busyItemId() === itemId || this.cartStore.mutating();
  }

  protected canIncrement(item: CartDisplayItem): boolean {
    if (item.editionType === EditionType.Original || !item.isAvailable) {
      return false;
    }
    if (item.availableStock !== null && item.quantity >= item.availableStock) {
      return false;
    }
    return item.quantity < 99;
  }

  protected retryLoad(): void {
    void this.cartStore.revalidateCartPage();
  }

  private announce(key: string, params?: Record<string, unknown>): void {
    this.liveAnnouncement.set(this.transloco.translate(key, params));
  }

  private formatAmount(value: number, lang: 'en' | 'ar'): string {
    const hasFraction = Math.abs(value % 1) > 0.0001;
    const formatted = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: hasFraction ? 2 : 0,
      maximumFractionDigits: hasFraction ? 2 : 0,
      useGrouping: true,
    }).format(value);
    return lang === 'ar' ? `${formatted} ج.م` : `EGP ${formatted}`;
  }
}
