import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  CreditCard,
  Lock,
  LucideAngularModule,
  MapPin,
  Plus,
  ShoppingBag,
  Truck,
} from 'lucide-angular';
import { PaymentMethod } from '../../../../core/api';
import { LanguageService } from '../../../../core/i18n';
import { BdiDirective } from '../../../../shared/directives';
import { MoneyPipe } from '../../../../shared/pipes';
import {
  ToastService,
  UiBadgeComponent,
  UiButtonComponent,
  UiCheckboxComponent,
  UiEmptyStateComponent,
  UiErrorStateComponent,
  UiFieldComponent,
  UiInputComponent,
  UiModalComponent,
  UiSelectComponent,
  UiSelectOption,
  UiSkeletonComponent,
} from '../../../../shared/ui';
import { AddressDto, GovernorateDto } from '../../../account/data';
import { CheckoutSummaryComponent } from '../../components/checkout-summary/checkout-summary.component';
import { CheckoutStore, PlaceOrderOutcome } from '../../data';

/**
 * Atomic Checkout & COD Eligibility Page (`/:lang/checkout`, RenderMode.Client).
 * Guarded by `authGuard`, `roleGuard(['Customer'])`, and `profileCompleteGuard`.
 * Implements FR-CHK-01, FR-CHK-02, FR-CHK-03, BR-10, BR-13, BR-16, BR-17, and Section 3.5.
 */
@Component({
  selector: 'app-checkout-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    LucideAngularModule,
    BdiDirective,
    MoneyPipe,
    UiBadgeComponent,
    UiButtonComponent,
    UiCheckboxComponent,
    UiEmptyStateComponent,
    UiErrorStateComponent,
    UiFieldComponent,
    UiInputComponent,
    UiModalComponent,
    UiSelectComponent,
    UiSkeletonComponent,
    CheckoutSummaryComponent,
  ],
  providers: [CheckoutStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './checkout.page.html',
  styleUrl: './checkout.page.css',
})
export class CheckoutPageComponent {
  protected readonly store = inject(CheckoutStore);
  protected readonly language = inject(LanguageService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  protected readonly PaymentMethod = PaymentMethod;

  protected readonly MapPinIcon = MapPin;
  protected readonly PlusIcon = Plus;
  protected readonly TruckIcon = Truck;
  protected readonly CardIcon = CreditCard;
  protected readonly CashIcon = Banknote;
  protected readonly AlertIcon = AlertTriangle;
  protected readonly LockIcon = Lock;
  protected readonly BagIcon = ShoppingBag;
  protected readonly ArrowLeftIcon = ArrowLeft;

  protected readonly addressModalOpen = signal(false);
  protected readonly addressModalError = signal<string | null>(null);
  protected readonly redirectingToGateway = signal(false);
  protected readonly liveAnnouncement = signal('');

  protected readonly governorateOptions = computed<readonly UiSelectOption[]>(() => {
    const isAr = this.language.isRtl();
    return this.store.governorates().map((gov) => ({
      value: gov.id,
      label: isAr ? gov.nameAr : gov.nameEn,
      disabled: !gov.isDeliveryEnabled,
    }));
  });

  protected readonly addressForm = this.fb.nonNullable.group({
    governorateId: ['', [Validators.required]],
    city: ['', [Validators.required, Validators.maxLength(100)]],
    street: ['', [Validators.required, Validators.maxLength(250)]],
    building: ['', [Validators.required, Validators.maxLength(100)]],
    floor: ['', [Validators.maxLength(50)]],
    apartment: ['', [Validators.maxLength(50)]],
    landmark: ['', [Validators.maxLength(250)]],
    isDefault: [false],
  });

  constructor() {
    if (this.isBrowser) {
      void this.store.loadInitialData();
    }
  }

  protected getGovernorateForAddress(address: AddressDto): GovernorateDto | undefined {
    return this.store.governoratesById().get(address.governorateId);
  }

  protected getAddressGovernorateName(address: AddressDto): string {
    return this.language.isRtl()
      ? address.governorateNameAr || address.governorateNameEn
      : address.governorateNameEn || address.governorateNameAr;
  }

  protected async onSelectAddress(addressId: string): Promise<void> {
    await this.store.selectAddress(addressId);
    this.announce('checkout.a11y.quoteUpdated');
  }

  protected async onApplyPromo(code: string): Promise<void> {
    if (!code || this.store.applyingPromo()) {
      return;
    }
    const ok = await this.store.applyPromoCode(code);
    if (ok) {
      this.announce('cart.promo.appliedAnnouncement', { code });
    }
  }

  protected async onRemovePromo(): Promise<void> {
    await this.store.removePromoCode();
    this.announce('cart.promo.removedAnnouncement');
  }

  protected openAddressModal(): void {
    this.addressModalError.set(null);
    this.addressForm.reset({
      governorateId: '',
      city: '',
      street: '',
      building: '',
      floor: '',
      apartment: '',
      landmark: '',
      isDefault: this.store.addresses().length === 0,
    });
    this.addressModalOpen.set(true);
  }

  protected closeAddressModal(): void {
    this.addressModalOpen.set(false);
    this.addressModalError.set(null);
  }

  protected getAddressFieldError(
    field: 'governorateId' | 'city' | 'street' | 'building',
  ): string | null {
    const ctrl = this.addressForm.controls[field];
    if (!ctrl.touched && !ctrl.dirty) {
      return null;
    }
    if (ctrl.hasError('required')) {
      return this.transloco.translate(`auth.validation.${field}Required`);
    }
    if (ctrl.hasError('maxlength')) {
      return this.transloco.translate('errors.VALIDATION_ERROR');
    }
    return null;
  }

  protected async saveNewAddress(): Promise<void> {
    this.addressForm.markAllAsTouched();
    if (this.addressForm.invalid || this.store.savingAddress()) {
      return;
    }

    this.addressModalError.set(null);
    const raw = this.addressForm.getRawValue();
    const result = await this.store.createAndSelectAddress({
      governorateId: raw.governorateId,
      city: raw.city.trim(),
      street: raw.street.trim(),
      building: raw.building.trim(),
      floor: raw.floor.trim() || null,
      apartment: raw.apartment.trim() || null,
      landmark: raw.landmark.trim() || null,
      isDefault: raw.isDefault,
    });

    if (result.ok) {
      this.closeAddressModal();
      this.toast.success(this.transloco.translate('account.addresses.toastCreated'));
      this.announce('checkout.a11y.addressAdded');
    } else {
      this.addressModalError.set(
        result.error?.message ?? this.transloco.translate('common.errorGeneric'),
      );
    }
  }

  protected async submitOrder(): Promise<void> {
    if (!this.store.canPlaceOrder() || this.redirectingToGateway()) {
      return;
    }
    const outcome = await this.store.placeOrder();
    await this.handleOrderOutcome(outcome);
  }

  protected async acceptUpdatedPrice(): Promise<void> {
    const outcome = await this.store.acceptPriceChangeAndPlaceOrder();
    await this.handleOrderOutcome(outcome);
  }

  protected retryInitialLoad(): void {
    void this.store.loadInitialData();
  }

  protected retryQuote(): void {
    const addressId = this.store.selectedAddressId();
    if (addressId) {
      void this.store.refreshQuote(addressId, this.store.appliedPromoInput());
    }
  }

  private async handleOrderOutcome(outcome: PlaceOrderOutcome): Promise<void> {
    switch (outcome.kind) {
      case 'cod':
        this.toast.success(
          this.transloco.translate('checkout.toast.codConfirmed', {
            orderNumber: outcome.order.orderNumber,
          }),
        );
        await this.router.navigate(this.language.link('payment', 'result'), {
          queryParams: { orderId: outcome.order.id, method: 'cod' },
          replaceUrl: true,
        });
        break;

      case 'online_redirect':
        this.redirectingToGateway.set(true);
        break;

      case 'online_init_failed':
        await this.router.navigate(this.language.link('payment', 'result'), {
          queryParams: { orderId: outcome.order.id, initFailed: '1' },
          replaceUrl: true,
        });
        break;

      case 'profile_incomplete':
        await this.router.navigate(this.language.link('onboarding'), {
          queryParams: { returnUrl: `/${this.language.lang()}/checkout` },
        });
        break;

      case 'conflict_handled':
      case 'error':
        break;
    }
  }

  private announce(key: string, params?: Record<string, unknown>): void {
    this.liveAnnouncement.set(this.transloco.translate(key, params));
  }
}
