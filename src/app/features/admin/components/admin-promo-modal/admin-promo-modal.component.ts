import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import {
  PromoDiscountType,
  type PromoDiscountTypeValue,
  PromoScope,
  type PromoScopeValue,
} from '../../../../core/api';
import { LanguageService } from '../../../../core/i18n';
import {
  UiButtonComponent,
  UiCheckboxComponent,
  UiFieldComponent,
  UiInputComponent,
  UiModalComponent,
  UiSelectComponent,
  type UiSelectOption,
} from '../../../../shared/ui';
import {
  type AdminArtworkSummaryDto,
  AdminArtworksApiService,
  AdminCategoriesStore,
  type AdminPromoCodeDto,
  AdminPromosStore,
  type SavePromoCodeRequest,
  cairoDatetimeLocalToUtcIso,
  utcToCairoDatetimeLocal,
} from '../../data';

@Component({
  selector: 'app-admin-promo-modal',
  standalone: true,
  imports: [
    TranslocoPipe,
    UiButtonComponent,
    UiCheckboxComponent,
    UiFieldComponent,
    UiInputComponent,
    UiModalComponent,
    UiSelectComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-modal
      [open]="open()"
      [eyebrow]="'admin.promos.modal.eyebrow' | transloco"
      [title]="
        (isEdit() ? 'admin.promos.modal.titleEdit' : 'admin.promos.modal.titleCreate') | transloco
      "
      size="lg"
      (openChange)="open.set($event)"
    >
      <div class="apm-form">
        @if (errorMessage(); as err) {
          <p class="apm-error" role="alert">{{ err }}</p>
        }

        <div class="apm-grid-2">
          <ui-field
            [label]="'admin.promos.modal.codeLabel' | transloco"
            [required]="true"
            [hint]="'admin.promos.modal.codeHint' | transloco"
          >
            <bdi dir="ltr">
              <ui-input
                dir="ltr"
                [maxlength]="50"
                [value]="code()"
                placeholder="CAIRO15"
                (valueChange)="code.set($event.toUpperCase())"
              />
            </bdi>
          </ui-field>

          <ui-field [label]="'admin.promos.modal.scopeLabel' | transloco" [required]="true">
            <ui-select
              [options]="scopeOptions()"
              [value]="'' + scope()"
              (valueChange)="onScopeChange($event)"
            />
          </ui-field>
        </div>

        @if (scope() === PromoScope.Categories) {
          <div class="apm-scope-box">
            <p class="apm-scope-label">{{ 'admin.promos.modal.selectCategories' | transloco }}</p>
            <div class="apm-cat-grid">
              @for (cat of categoriesStore.categories(); track cat.id) {
                <ui-checkbox
                  [checked]="selectedCategoryIds().includes(cat.id)"
                  [label]="language.isRtl() ? cat.nameAr : cat.nameEn"
                  (checkedChange)="toggleCategory(cat.id, $event)"
                />
              }
            </div>
          </div>
        }

        @if (scope() === PromoScope.Artwork) {
          <ui-field [label]="'admin.promos.modal.selectArtwork' | transloco" [required]="true">
            <ui-select
              [options]="artworkOptions()"
              [value]="artworkId()"
              [placeholder]="'admin.artworks.editor.selectPlaceholder' | transloco"
              (valueChange)="artworkId.set($event)"
            />
          </ui-field>
        }

        <div class="apm-grid-3">
          <ui-field [label]="'admin.promos.modal.discountType' | transloco" [required]="true">
            <ui-select
              [options]="discountTypeOptions()"
              [value]="'' + discountType()"
              (valueChange)="onDiscountTypeChange($event)"
            />
          </ui-field>

          <ui-field
            [label]="
              (discountType() === PromoDiscountType.Percentage
                ? 'admin.promos.modal.valuePercent'
                : 'admin.promos.modal.valueFixed'
              ) | transloco
            "
            [required]="true"
          >
            <bdi dir="ltr">
              <ui-input
                type="number"
                dir="ltr"
                inputmode="decimal"
                [value]="value()"
                (valueChange)="value.set($event)"
              />
            </bdi>
          </ui-field>

          <ui-field [label]="'admin.promos.modal.minOrder' | transloco">
            <bdi dir="ltr">
              <ui-input
                type="number"
                dir="ltr"
                inputmode="decimal"
                [value]="minOrderValue()"
                placeholder="0"
                (valueChange)="minOrderValue.set($event)"
              />
            </bdi>
          </ui-field>
        </div>

        <div class="apm-grid-2">
          <ui-field [label]="'admin.promos.modal.startsAtCairo' | transloco" [required]="true">
            <bdi dir="ltr">
              <input
                type="datetime-local"
                dir="ltr"
                class="apm-dt-input tabular-nums"
                [value]="startsAtCairo()"
                (input)="startsAtCairo.set($any($event.target).value)"
              />
            </bdi>
          </ui-field>

          <ui-field [label]="'admin.promos.modal.endsAtCairo' | transloco" [required]="true">
            <bdi dir="ltr">
              <input
                type="datetime-local"
                dir="ltr"
                class="apm-dt-input tabular-nums"
                [value]="endsAtCairo()"
                (input)="endsAtCairo.set($any($event.target).value)"
              />
            </bdi>
          </ui-field>
        </div>

        <div class="apm-grid-2">
          <ui-field
            [label]="'admin.promos.modal.maxTotalUses' | transloco"
            [hint]="'admin.promos.modal.unlimitedHint' | transloco"
          >
            <bdi dir="ltr">
              <ui-input
                type="number"
                dir="ltr"
                inputmode="numeric"
                [value]="maxTotalUses()"
                (valueChange)="maxTotalUses.set($event)"
              />
            </bdi>
          </ui-field>

          <ui-field
            [label]="'admin.promos.modal.maxUsesPerCustomer' | transloco"
            [hint]="'admin.promos.modal.unlimitedHint' | transloco"
          >
            <bdi dir="ltr">
              <ui-input
                type="number"
                dir="ltr"
                inputmode="numeric"
                [value]="maxUsesPerCustomer()"
                (valueChange)="maxUsesPerCustomer.set($event)"
              />
            </bdi>
          </ui-field>
        </div>

        <div class="apm-checks">
          <ui-checkbox
            [checked]="isActive()"
            [label]="'admin.promos.modal.activeLabel' | transloco"
            (checkedChange)="isActive.set($event)"
          />
          <ui-checkbox
            [checked]="showOnLanding()"
            [label]="'admin.promos.modal.promotedLabel' | transloco"
            [description]="'admin.promos.modal.promotedHint' | transloco"
            (checkedChange)="showOnLanding.set($event)"
          />
        </div>
      </div>

      <ng-container uiModalFooter>
        <ui-button variant="secondary" size="sm" (pressed)="open.set(false)">
          {{ 'common.cancel' | transloco }}
        </ui-button>
        <ui-button variant="primary" size="sm" [loading]="store.saving()" (pressed)="submit()">
          {{ 'common.save' | transloco }}
        </ui-button>
      </ng-container>
    </ui-modal>
  `,
  styles: `
    .apm-form {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
    }

    .apm-grid-2 {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
      gap: var(--space-3);
    }

    .apm-grid-3 {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(10.5rem, 1fr));
      gap: var(--space-3);
    }

    .apm-scope-box {
      padding: var(--space-3);
      background-color: var(--bg);
      border: 1px solid var(--sand-hairline);
      border-radius: var(--radius-xs);
    }

    .apm-scope-label {
      margin: 0 0 var(--space-2);
      font-size: 0.75rem;
      font-weight: 500;
      color: var(--ink-muted);
    }

    .apm-cat-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
      gap: var(--space-2);
    }

    .apm-dt-input {
      inline-size: 100%;
      min-block-size: 2.75rem;
      padding-block: var(--space-2);
      padding-inline: var(--space-3);
      background-color: var(--surface-elevated);
      border: 1px solid var(--sand-strong);
      border-radius: var(--radius-xs);
      color: var(--ink);
      font-family: var(--font-body);
      font-size: 0.875rem;
    }

    .apm-dt-input:focus-visible {
      border-color: var(--brand-ribbon);
      outline: 2px solid var(--brand-ribbon-ring);
      outline-offset: 1px;
    }

    .apm-checks {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
    }

    .apm-error {
      margin: 0;
      padding: var(--space-3);
      background-color: var(--danger-soft);
      border: 1px solid var(--danger-border);
      border-radius: var(--radius-xs);
      color: var(--danger);
      font-size: 0.8125rem;
    }
  `,
})
export class AdminPromoModalComponent {
  protected readonly store = inject(AdminPromosStore);
  protected readonly categoriesStore = inject(AdminCategoriesStore);
  protected readonly language = inject(LanguageService);
  private readonly artworksApi = inject(AdminArtworksApiService);
  private readonly transloco = inject(TranslocoService);

  protected readonly PromoScope = PromoScope;
  protected readonly PromoDiscountType = PromoDiscountType;

  readonly open = model(false);
  readonly promo = input<AdminPromoCodeDto | null>(null);

  protected readonly isEdit = computed(() => this.promo() !== null);
  protected readonly artworksList = signal<readonly AdminArtworkSummaryDto[]>([]);

  protected readonly code = signal('');
  protected readonly scope = signal<PromoScopeValue>(PromoScope.Global);
  protected readonly artworkId = signal('');
  protected readonly selectedCategoryIds = signal<readonly string[]>([]);
  protected readonly discountType = signal<PromoDiscountTypeValue>(PromoDiscountType.Percentage);
  protected readonly value = signal('10');
  protected readonly minOrderValue = signal('');
  protected readonly maxTotalUses = signal('');
  protected readonly maxUsesPerCustomer = signal('');
  protected readonly startsAtCairo = signal('');
  protected readonly endsAtCairo = signal('');
  protected readonly isActive = signal(true);
  protected readonly showOnLanding = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly scopeOptions = computed<readonly UiSelectOption[]>(() => {
    this.language.lang();
    return [
      {
        value: String(PromoScope.Global),
        label: this.transloco.translate('admin.promos.scope.global'),
      },
      {
        value: String(PromoScope.Categories),
        label: this.transloco.translate('admin.promos.scope.categories'),
      },
      {
        value: String(PromoScope.Artwork),
        label: this.transloco.translate('admin.promos.scope.artwork'),
      },
    ];
  });

  protected readonly discountTypeOptions = computed<readonly UiSelectOption[]>(() => {
    this.language.lang();
    return [
      {
        value: String(PromoDiscountType.Percentage),
        label: this.transloco.translate('admin.promos.discountType.percentage'),
      },
      {
        value: String(PromoDiscountType.Fixed),
        label: this.transloco.translate('admin.promos.discountType.fixed'),
      },
    ];
  });

  protected readonly artworkOptions = computed<readonly UiSelectOption[]>(() => {
    const isRtl = this.language.isRtl();
    return this.artworksList().map((a) => ({
      value: a.id,
      label: isRtl ? a.titleAr || a.titleEn : a.titleEn || a.titleAr,
    }));
  });

  constructor() {
    effect(() => {
      if (this.open()) {
        void this.categoriesStore.ensureLoaded();
        void this.ensureArtworksLoaded();
        this.hydrate(this.promo());
      }
    });
  }

  protected onScopeChange(raw: string): void {
    const next = Number(raw) as PromoScopeValue;
    this.scope.set(next);
    if (next !== PromoScope.Artwork) {
      this.artworkId.set('');
    }
    if (next !== PromoScope.Categories) {
      this.selectedCategoryIds.set([]);
    }
  }

  protected onDiscountTypeChange(raw: string): void {
    this.discountType.set(Number(raw) as PromoDiscountTypeValue);
  }

  protected toggleCategory(catId: string, checked: boolean): void {
    this.selectedCategoryIds.update((list) =>
      checked ? [...new Set([...list, catId])] : list.filter((id) => id !== catId),
    );
  }

  protected async submit(): Promise<void> {
    this.errorMessage.set(null);
    const normalizedCode = this.code().trim().toUpperCase();
    if (!/^[A-Z0-9_-]{2,50}$/.test(normalizedCode)) {
      this.errorMessage.set(this.transloco.translate('admin.promos.modal.errors.codeInvalid'));
      return;
    }

    const numericValue = Number(this.value());
    if (this.discountType() === PromoDiscountType.Percentage) {
      if (!Number.isFinite(numericValue) || numericValue < 1 || numericValue > 100) {
        this.errorMessage.set(this.transloco.translate('admin.promos.modal.errors.percentRange'));
        return;
      }
    } else if (!Number.isFinite(numericValue) || numericValue <= 0) {
      this.errorMessage.set(this.transloco.translate('admin.promos.modal.errors.fixedPositive'));
      return;
    }

    const startsAtUtc = cairoDatetimeLocalToUtcIso(this.startsAtCairo());
    const endsAtUtc = cairoDatetimeLocalToUtcIso(this.endsAtCairo());
    if (!startsAtUtc || !endsAtUtc || Date.parse(endsAtUtc) <= Date.parse(startsAtUtc)) {
      this.errorMessage.set(this.transloco.translate('admin.promos.modal.errors.scheduleInvalid'));
      return;
    }

    if (this.scope() === PromoScope.Categories && this.selectedCategoryIds().length === 0) {
      this.errorMessage.set(
        this.transloco.translate('admin.promos.modal.errors.categoriesRequired'),
      );
      return;
    }

    if (this.scope() === PromoScope.Artwork && !this.artworkId()) {
      this.errorMessage.set(this.transloco.translate('admin.promos.modal.errors.artworkRequired'));
      return;
    }

    const minOrder = this.minOrderValue().trim() ? Number(this.minOrderValue()) : null;
    if (minOrder !== null && (!Number.isFinite(minOrder) || minOrder < 0)) {
      this.errorMessage.set(this.transloco.translate('admin.promos.modal.errors.minOrderInvalid'));
      return;
    }

    const maxTotal = this.maxTotalUses().trim() ? Math.floor(Number(this.maxTotalUses())) : null;
    const maxPerCust = this.maxUsesPerCustomer().trim()
      ? Math.floor(Number(this.maxUsesPerCustomer()))
      : null;

    if (
      (maxTotal !== null && (!Number.isFinite(maxTotal) || maxTotal < 1)) ||
      (maxPerCust !== null && (!Number.isFinite(maxPerCust) || maxPerCust < 1)) ||
      (maxTotal !== null && maxPerCust !== null && maxPerCust > maxTotal)
    ) {
      this.errorMessage.set(this.transloco.translate('admin.promos.modal.errors.limitsInvalid'));
      return;
    }

    const payload: SavePromoCodeRequest = {
      code: normalizedCode,
      scope: this.scope(),
      artworkId: this.scope() === PromoScope.Artwork ? this.artworkId() : null,
      categoryIds: this.scope() === PromoScope.Categories ? this.selectedCategoryIds() : null,
      discountType: this.discountType(),
      value: numericValue,
      startsAtUtc,
      endsAtUtc,
      maxTotalUses: maxTotal,
      maxUsesPerCustomer: maxPerCust,
      minOrderValue: minOrder,
      showOnLanding: this.showOnLanding(),
      isActive: this.isActive(),
    };

    const existing = this.promo();
    const res = existing
      ? await this.store.update(existing.id, payload)
      : await this.store.create(payload);

    if (res.ok) {
      this.open.set(false);
    } else if (res.errorMessage) {
      this.errorMessage.set(res.errorMessage);
    }
  }

  private hydrate(current: AdminPromoCodeDto | null): void {
    const now = new Date();
    const weekLater = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    this.code.set(current?.code ?? '');
    this.scope.set(current?.scope ?? PromoScope.Global);
    this.artworkId.set(current?.artworkId ?? '');
    this.selectedCategoryIds.set(current?.categoryIds ? [...current.categoryIds] : []);
    this.discountType.set(current?.discountType ?? PromoDiscountType.Percentage);
    this.value.set(current ? String(current.value) : '15');
    this.minOrderValue.set(current?.minOrderValue != null ? String(current.minOrderValue) : '');
    this.maxTotalUses.set(current?.maxTotalUses != null ? String(current.maxTotalUses) : '');
    this.maxUsesPerCustomer.set(
      current?.maxUsesPerCustomer != null ? String(current.maxUsesPerCustomer) : '',
    );
    this.startsAtCairo.set(utcToCairoDatetimeLocal(current?.startsAtUtc ?? now.toISOString()));
    this.endsAtCairo.set(utcToCairoDatetimeLocal(current?.endsAtUtc ?? weekLater.toISOString()));
    this.isActive.set(current?.isActive ?? true);
    this.showOnLanding.set(current?.showOnLanding ?? false);
    this.errorMessage.set(null);
  }

  private async ensureArtworksLoaded(): Promise<void> {
    if (this.artworksList().length > 0) {
      return;
    }
    try {
      const page = await firstValueFrom(this.artworksApi.listArtworks({ page: 1, pageSize: 100 }));
      this.artworksList.set(page.items);
    } catch {
      // Non-fatal
    }
  }
}
