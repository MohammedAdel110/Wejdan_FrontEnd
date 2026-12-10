import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { AlertTriangle, CreditCard, Lock, LucideAngularModule, MapPin, Plus } from 'lucide-angular';
import { firstValueFrom } from 'rxjs';
import { ErrorTranslationService, isAppHttpError } from '../../../../../core/error-handling';
import { LanguageService } from '../../../../../core/i18n';
import { BdiDirective } from '../../../../../shared/directives';
import { MoneyPipe } from '../../../../../shared/pipes';
import {
  UiBadgeComponent,
  UiButtonComponent,
  UiFieldComponent,
  UiInputComponent,
  UiModalComponent,
  UiSelectComponent,
  type UiSelectOption,
  UiSkeletonComponent,
} from '../../../../../shared/ui';
import { type AddressDto, type GovernorateDto, ProfileApiService } from '../../../data';
import { type CustomQuoteDto, computeRemainingPaintingBalance } from '../../data';

/**
 * Quote Approval & Delivery Address Selection Modal (`FR-COM-07`, `FR-COM-08`, `Section 0.2`).
 * - Loads saved Egyptian addresses & governorates, pre-selecting the default address.
 * - Shows shipping fee & verifies `isDeliveryEnabled`.
 * - Supports adding a new address inline without abandoning quote approval.
 * - Explicitly notifies that COD is disabled for commissions (Deposit online now, Balance + Shipping online when Ready).
 */
@Component({
  selector: 'app-approve-quote-modal',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    LucideAngularModule,
    BdiDirective,
    MoneyPipe,
    UiBadgeComponent,
    UiButtonComponent,
    UiFieldComponent,
    UiInputComponent,
    UiModalComponent,
    UiSelectComponent,
    UiSkeletonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-modal
      [(open)]="open"
      [eyebrow]="'commissions.approve.eyebrow' | transloco"
      [title]="'commissions.approve.title' | transloco"
      size="md"
    >
      @if (loading()) {
        <div class="aq-stack" aria-busy="true">
          <ui-skeleton variant="rect" width="100%" height="4.5rem" />
          <ui-skeleton variant="rect" width="100%" height="4.5rem" />
        </div>
      } @else {
        <div class="aq-stack">
          <div class="aq-notice" role="note">
            <lucide-icon [img]="LockIcon" [size]="16" [strokeWidth]="1.6" aria-hidden="true" />
            <span>{{ 'commissions.approve.onlineOnlyNotice' | transloco }}</span>
          </div>

          <div class="aq-section-head">
            <h3 class="aq-section-title">{{ 'commissions.approve.selectAddress' | transloco }}</h3>
            @if (!addingAddress()) {
              <ui-button variant="ghost" size="sm" (pressed)="addingAddress.set(true)">
                <lucide-icon [img]="PlusIcon" [size]="14" [strokeWidth]="1.6" aria-hidden="true" />
                <span>{{ 'checkout.address.addNew' | transloco }}</span>
              </ui-button>
            }
          </div>

          @if (addingAddress()) {
            <form class="aq-addr-form" [formGroup]="addressForm" (ngSubmit)="saveNewAddress()">
              <ui-field
                [label]="'account.addresses.governorateLabel' | transloco"
                [required]="true"
              >
                <ui-select
                  formControlName="governorateId"
                  [options]="governorateOptions()"
                  [placeholder]="'account.addresses.governoratePlaceholder' | transloco"
                />
              </ui-field>

              <div class="aq-addr-grid">
                <ui-field [label]="'account.addresses.cityLabel' | transloco" [required]="true">
                  <ui-input formControlName="city" />
                </ui-field>
                <ui-field [label]="'account.addresses.streetLabel' | transloco" [required]="true">
                  <ui-input formControlName="street" />
                </ui-field>
                <ui-field [label]="'account.addresses.buildingLabel' | transloco" [required]="true">
                  <ui-input formControlName="building" />
                </ui-field>
                <ui-field [label]="'account.addresses.floorLabel' | transloco">
                  <ui-input formControlName="floor" />
                </ui-field>
              </div>

              @if (addressError()) {
                <p class="aq-error" role="alert">{{ addressError() }}</p>
              }

              <div class="aq-addr-actions">
                <ui-button
                  variant="secondary"
                  size="sm"
                  [disabled]="savingAddress()"
                  (pressed)="addingAddress.set(false)"
                >
                  {{ 'common.cancel' | transloco }}
                </ui-button>
                <ui-button
                  variant="primary"
                  size="sm"
                  type="submit"
                  [loading]="savingAddress()"
                  [disabled]="addressForm.invalid"
                >
                  {{ 'account.addresses.saveAddressButton' | transloco }}
                </ui-button>
              </div>
            </form>
          } @else if (addresses().length === 0) {
            <div class="aq-empty-addr">
              <p>{{ 'checkout.address.emptyDesc' | transloco }}</p>
              <ui-button variant="secondary" size="sm" (pressed)="addingAddress.set(true)">
                <lucide-icon [img]="PlusIcon" [size]="14" [strokeWidth]="1.6" aria-hidden="true" />
                <span>{{ 'checkout.address.addNew' | transloco }}</span>
              </ui-button>
            </div>
          } @else {
            <div class="aq-addr-list" role="radiogroup">
              @for (addr of addresses(); track addr.id) {
                <label
                  class="aq-addr-card"
                  [class.is-selected]="selectedAddressId() === addr.id"
                  [class.is-disabled]="!isAddressDeliveryEnabled(addr)"
                >
                  <input
                    type="radio"
                    name="commissionAddress"
                    class="aq-addr-radio"
                    [value]="addr.id"
                    [checked]="selectedAddressId() === addr.id"
                    (change)="selectedAddressId.set(addr.id)"
                  />
                  <div class="aq-addr-body">
                    <div class="aq-addr-top">
                      <span class="aq-addr-gov">
                        <lucide-icon
                          [img]="MapPinIcon"
                          [size]="14"
                          [strokeWidth]="1.6"
                          aria-hidden="true"
                        />
                        <span>
                          {{ language.isRtl() ? addr.governorateNameAr : addr.governorateNameEn }}
                        </span>
                      </span>
                      @if (!isAddressDeliveryEnabled(addr)) {
                        <ui-badge variant="danger">
                          {{ 'checkout.address.deliveryUnavailableBadge' | transloco }}
                        </ui-badge>
                      } @else if (govFee(addr.governorateId); as fee) {
                        <span class="aq-addr-fee tabular-nums">
                          <bdi appBdi>{{ fee | money }}</bdi>
                        </span>
                      }
                    </div>
                    <p class="aq-addr-line">
                      {{ addr.street }}, {{ addr.building }} — {{ addr.city }}
                    </p>
                  </div>
                </label>
              }
            </div>
          }

          @if (selectedAddressDisabled()) {
            <div class="aq-warn" role="alert">
              <lucide-icon [img]="AlertIcon" [size]="15" [strokeWidth]="1.6" aria-hidden="true" />
              <span>{{ 'checkout.address.deliveryBlockedDesc' | transloco }}</span>
            </div>
          }

          @if (quote(); as activeQuote) {
            <dl class="aq-summary">
              <div class="aq-summary__row">
                <dt>{{ 'commissions.approve.depositNow' | transloco }}</dt>
                <dd class="aq-summary__deposit tabular-nums">
                  <bdi appBdi>{{ activeQuote.depositAmount | money }}</bdi>
                </dd>
              </div>
              <div class="aq-summary__row">
                <dt>{{ 'commissions.approve.remainingOnReady' | transloco }}</dt>
                <dd class="tabular-nums">
                  <bdi appBdi>{{ remainingWithShipping() | money }}</bdi>
                </dd>
              </div>
            </dl>
          }
        </div>
      }

      <div uiModalFooter class="aq-footer">
        <ui-button
          variant="secondary"
          size="md"
          [disabled]="submitting()"
          (pressed)="open.set(false)"
        >
          {{ 'common.cancel' | transloco }}
        </ui-button>
        <ui-button
          variant="accent"
          size="md"
          [loading]="submitting()"
          [disabled]="!canConfirm()"
          (pressed)="confirmApproval()"
        >
          <lucide-icon [img]="CardIcon" [size]="15" [strokeWidth]="1.6" aria-hidden="true" />
          <span>{{ 'commissions.approve.confirmCta' | transloco }}</span>
        </ui-button>
      </div>
    </ui-modal>
  `,
  styles: `
    .aq-stack {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
    }

    .aq-notice {
      display: flex;
      align-items: flex-start;
      gap: var(--space-2);
      padding: var(--space-3);
      background-color: var(--brand-ribbon-soft);
      border: 1px solid var(--brand-ribbon-border);
      border-radius: var(--radius-xs);
      color: var(--brand-ribbon-deep);
      font-size: 0.8125rem;
      line-height: 1.5;
    }

    .aq-section-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
    }

    .aq-section-title {
      margin: 0;
      font-size: 0.9375rem;
      font-weight: 600;
      color: var(--ink);
    }

    .aq-addr-list {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
    }

    .aq-addr-card {
      display: flex;
      align-items: flex-start;
      gap: var(--space-3);
      padding: var(--space-3) var(--space-4);
      border: 1px solid var(--sand-hairline);
      border-radius: var(--radius-xs);
      background-color: var(--bg);
      cursor: pointer;
    }

    .aq-addr-card.is-selected {
      border-color: var(--brand-ribbon);
      background-color: var(--brand-ribbon-soft);
    }

    .aq-addr-card.is-disabled {
      opacity: 0.72;
    }

    .aq-addr-radio {
      margin-block-start: 0.25rem;
      accent-color: var(--brand-ribbon);
    }

    .aq-addr-body {
      flex: 1;
      min-inline-size: 0;
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }

    .aq-addr-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
    }

    .aq-addr-gov {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
      font-size: 0.875rem;
      font-weight: 600;
      color: var(--ink);
    }

    .aq-addr-fee {
      font-size: 0.8125rem;
      font-weight: 600;
      color: var(--brand-ribbon-deep);
    }

    .aq-addr-line {
      margin: 0;
      font-size: 0.8125rem;
      color: var(--ink-muted);
    }

    .aq-addr-form {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
      padding: var(--space-4);
      background-color: var(--surface);
      border: 1px solid var(--sand-hairline);
      border-radius: var(--radius-xs);
    }

    .aq-addr-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
      gap: var(--space-3);
    }

    .aq-addr-actions {
      display: flex;
      justify-content: flex-end;
      gap: var(--space-2);
    }

    .aq-empty-addr {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: var(--space-3);
      padding: var(--space-5);
      background-color: var(--surface);
      border: 1px solid var(--sand-hairline);
      border-radius: var(--radius-xs);
      font-size: 0.875rem;
      color: var(--ink-muted);
    }

    .aq-warn {
      display: flex;
      align-items: flex-start;
      gap: var(--space-2);
      padding: var(--space-3);
      background-color: var(--danger-soft);
      border: 1px solid var(--danger-border);
      border-radius: var(--radius-xs);
      color: var(--danger);
      font-size: 0.8125rem;
    }

    .aq-error {
      margin: 0;
      font-size: 0.8125rem;
      color: var(--danger);
    }

    .aq-summary {
      margin: 0;
      padding: var(--space-4);
      background-color: var(--surface);
      border: 1px solid var(--sand-hairline);
      border-radius: var(--radius-xs);
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
    }

    .aq-summary__row {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--space-2);
      font-size: 0.875rem;
    }

    .aq-summary__row dt {
      color: var(--ink-muted);
    }

    .aq-summary__row dd {
      margin: 0;
      font-weight: 600;
      color: var(--ink);
    }

    .aq-summary__deposit {
      color: var(--brand-ribbon-deep);
      font-size: 1.0625rem;
    }

    .aq-footer {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: var(--space-3);
      inline-size: 100%;
    }
  `,
})
export class ApproveQuoteModalComponent {
  protected readonly language = inject(LanguageService);
  private readonly profileApi = inject(ProfileApiService);
  private readonly errorTranslator = inject(ErrorTranslationService);
  private readonly fb = inject(FormBuilder);

  readonly open = model(false);
  readonly quote = input<CustomQuoteDto | null>(null);
  readonly submitting = input(false);

  readonly approved = output<string>();

  protected readonly LockIcon = Lock;
  protected readonly PlusIcon = Plus;
  protected readonly MapPinIcon = MapPin;
  protected readonly AlertIcon = AlertTriangle;
  protected readonly CardIcon = CreditCard;

  protected readonly loading = signal(false);
  protected readonly addresses = signal<readonly AddressDto[]>([]);
  protected readonly governorates = signal<readonly GovernorateDto[]>([]);
  protected readonly selectedAddressId = signal<string | null>(null);
  protected readonly addingAddress = signal(false);
  protected readonly savingAddress = signal(false);
  protected readonly addressError = signal<string | null>(null);

  protected readonly addressForm = this.fb.nonNullable.group({
    governorateId: ['', [Validators.required]],
    city: ['', [Validators.required, Validators.maxLength(100)]],
    street: ['', [Validators.required, Validators.maxLength(250)]],
    building: ['', [Validators.required, Validators.maxLength(100)]],
    floor: ['', [Validators.maxLength(50)]],
  });

  protected readonly governorateOptions = computed<readonly UiSelectOption[]>(() => {
    const isAr = this.language.isRtl();
    return this.governorates().map((g) => ({
      value: g.id,
      label: isAr ? g.nameAr : g.nameEn,
      disabled: !g.isDeliveryEnabled,
    }));
  });

  private readonly govMap = computed(() => {
    const map = new Map<string, GovernorateDto>();
    for (const gov of this.governorates()) {
      map.set(gov.id, gov);
    }
    return map;
  });

  protected readonly selectedAddress = computed(
    () => this.addresses().find((a) => a.id === this.selectedAddressId()) ?? null,
  );

  protected readonly selectedAddressDisabled = computed(() => {
    const addr = this.selectedAddress();
    return addr ? !this.isAddressDeliveryEnabled(addr) : false;
  });

  protected readonly remainingWithShipping = computed(() => {
    const activeQuote = this.quote();
    if (!activeQuote) {
      return 0;
    }
    const base = computeRemainingPaintingBalance(activeQuote);
    const addr = this.selectedAddress();
    const fee = addr ? (this.govMap().get(addr.governorateId)?.shippingFee ?? 0) : 0;
    return base + fee;
  });

  protected readonly canConfirm = computed(
    () =>
      !this.loading() &&
      !this.submitting() &&
      !this.addingAddress() &&
      !!this.selectedAddress() &&
      !this.selectedAddressDisabled(),
  );

  constructor() {
    effect(() => {
      if (this.open()) {
        this.addingAddress.set(false);
        this.addressError.set(null);
        void this.loadAddressData();
      }
    });
  }

  protected isAddressDeliveryEnabled(address: AddressDto): boolean {
    const gov = this.govMap().get(address.governorateId);
    return gov ? gov.isDeliveryEnabled : true;
  }

  protected govFee(governorateId: string): number | null {
    return this.govMap().get(governorateId)?.shippingFee ?? null;
  }

  protected async saveNewAddress(): Promise<void> {
    if (this.addressForm.invalid || this.savingAddress()) {
      this.addressForm.markAllAsTouched();
      return;
    }
    this.savingAddress.set(true);
    this.addressError.set(null);
    const raw = this.addressForm.getRawValue();
    try {
      const created = await firstValueFrom(
        this.profileApi.createAddress({
          governorateId: raw.governorateId,
          city: raw.city.trim(),
          street: raw.street.trim(),
          building: raw.building.trim(),
          floor: raw.floor.trim() || null,
          apartment: null,
          landmark: null,
          isDefault: this.addresses().length === 0,
        }),
      );
      this.addresses.update((list) => [created, ...list]);
      this.selectedAddressId.set(created.id);
      this.addingAddress.set(false);
      this.addressForm.reset();
    } catch (err: unknown) {
      this.addressError.set(
        isAppHttpError(err)
          ? this.errorTranslator.translate(err.code, err.message)
          : 'Unable to save address.',
      );
    } finally {
      this.savingAddress.set(false);
    }
  }

  protected confirmApproval(): void {
    const addressId = this.selectedAddressId();
    if (!addressId || !this.canConfirm()) {
      return;
    }
    this.approved.emit(addressId);
  }

  private async loadAddressData(): Promise<void> {
    this.loading.set(true);
    try {
      const [addresses, governorates] = await Promise.all([
        firstValueFrom(this.profileApi.listAddresses()),
        firstValueFrom(this.profileApi.getGovernorates()),
      ]);
      const sorted = [...addresses].sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
      this.addresses.set(sorted);
      this.governorates.set(governorates);

      const defaultAddr = sorted.find((a) => a.isDefault) ?? sorted[0] ?? null;
      this.selectedAddressId.set(defaultAddr?.id ?? null);
    } catch {
      // Handled by empty state
    } finally {
      this.loading.set(false);
    }
  }
}
