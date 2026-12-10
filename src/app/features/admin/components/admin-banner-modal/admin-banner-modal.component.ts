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
import {
  UiButtonComponent,
  UiCheckboxComponent,
  UiFieldComponent,
  UiInputComponent,
  UiModalComponent,
} from '../../../../shared/ui';
import {
  type AdminBannerDto,
  AdminStorefrontStore,
  type SaveBannerRequest,
  cairoDatetimeLocalToUtcIso,
  utcToCairoDatetimeLocal,
} from '../../data';

@Component({
  selector: 'app-admin-banner-modal',
  standalone: true,
  imports: [
    TranslocoPipe,
    UiButtonComponent,
    UiCheckboxComponent,
    UiFieldComponent,
    UiInputComponent,
    UiModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-modal
      [open]="open()"
      [eyebrow]="'admin.storefront.banners.modal.eyebrow' | transloco"
      [title]="
        (isEdit()
          ? 'admin.storefront.banners.modal.titleEdit'
          : 'admin.storefront.banners.modal.titleCreate'
        ) | transloco
      "
      size="md"
      (openChange)="open.set($event)"
    >
      <div class="abm-form">
        @if (errorMessage(); as err) {
          <p class="abm-error" role="alert">{{ err }}</p>
        }

        <ui-field [label]="'admin.storefront.banners.modal.textEn' | transloco" [required]="true">
          <ui-input
            dir="ltr"
            [maxlength]="300"
            [value]="textEn()"
            (valueChange)="textEn.set($event)"
          />
        </ui-field>

        <ui-field [label]="'admin.storefront.banners.modal.textAr' | transloco" [required]="true">
          <ui-input
            dir="rtl"
            [maxlength]="300"
            [value]="textAr()"
            (valueChange)="textAr.set($event)"
          />
        </ui-field>

        <div class="abm-grid">
          <ui-field
            [label]="'admin.storefront.banners.modal.linkUrl' | transloco"
            [hint]="'admin.storefront.banners.modal.linkHint' | transloco"
          >
            <bdi dir="ltr">
              <ui-input
                dir="ltr"
                [maxlength]="500"
                [value]="linkUrl()"
                placeholder="/en/gallery"
                (valueChange)="linkUrl.set($event)"
              />
            </bdi>
          </ui-field>

          <ui-field [label]="'admin.storefront.banners.modal.sortOrder' | transloco">
            <bdi dir="ltr">
              <ui-input
                type="number"
                dir="ltr"
                inputmode="numeric"
                [value]="sortOrder()"
                (valueChange)="sortOrder.set($event)"
              />
            </bdi>
          </ui-field>
        </div>

        <div class="abm-grid">
          <ui-field
            [label]="'admin.storefront.banners.modal.startsAtCairo' | transloco"
            [required]="true"
          >
            <bdi dir="ltr">
              <input
                type="datetime-local"
                dir="ltr"
                class="abm-dt-input tabular-nums"
                [value]="startsAtCairo()"
                (input)="startsAtCairo.set($any($event.target).value)"
              />
            </bdi>
          </ui-field>

          <ui-field
            [label]="'admin.storefront.banners.modal.endsAtCairo' | transloco"
            [required]="true"
          >
            <bdi dir="ltr">
              <input
                type="datetime-local"
                dir="ltr"
                class="abm-dt-input tabular-nums"
                [value]="endsAtCairo()"
                (input)="endsAtCairo.set($any($event.target).value)"
              />
            </bdi>
          </ui-field>
        </div>

        <ui-checkbox
          [checked]="isActive()"
          [label]="'admin.storefront.banners.modal.activeLabel' | transloco"
          (checkedChange)="isActive.set($event)"
        />
      </div>

      <ng-container uiModalFooter>
        <ui-button variant="secondary" size="sm" (pressed)="open.set(false)">
          {{ 'common.cancel' | transloco }}
        </ui-button>
        <ui-button
          variant="primary"
          size="sm"
          [loading]="store.savingBanner()"
          (pressed)="submit()"
        >
          {{ 'common.save' | transloco }}
        </ui-button>
      </ng-container>
    </ui-modal>
  `,
  styles: `
    .abm-form {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
    }

    .abm-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
      gap: var(--space-3);
    }

    .abm-dt-input {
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

    .abm-dt-input:focus-visible {
      border-color: var(--brand-ribbon);
      outline: 2px solid var(--brand-ribbon-ring);
      outline-offset: 1px;
    }

    .abm-error {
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
export class AdminBannerModalComponent {
  protected readonly store = inject(AdminStorefrontStore);
  private readonly transloco = inject(TranslocoService);

  readonly open = model(false);
  readonly banner = input<AdminBannerDto | null>(null);

  protected readonly isEdit = computed(() => this.banner() !== null);
  protected readonly textEn = signal('');
  protected readonly textAr = signal('');
  protected readonly linkUrl = signal('');
  protected readonly sortOrder = signal('0');
  protected readonly startsAtCairo = signal('');
  protected readonly endsAtCairo = signal('');
  protected readonly isActive = signal(true);
  protected readonly errorMessage = signal<string | null>(null);

  constructor() {
    effect(() => {
      if (this.open()) {
        const current = this.banner();
        const now = new Date();
        const weekLater = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
        this.textEn.set(current?.textEn ?? '');
        this.textAr.set(current?.textAr ?? '');
        this.linkUrl.set(current?.linkUrl ?? '');
        this.sortOrder.set(String(current?.sortOrder ?? 0));
        this.startsAtCairo.set(utcToCairoDatetimeLocal(current?.startsAtUtc ?? now.toISOString()));
        this.endsAtCairo.set(
          utcToCairoDatetimeLocal(current?.endsAtUtc ?? weekLater.toISOString()),
        );
        this.isActive.set(current?.isActive ?? true);
        this.errorMessage.set(null);
      }
    });
  }

  protected async submit(): Promise<void> {
    this.errorMessage.set(null);
    if (!this.textEn().trim() || !this.textAr().trim()) {
      this.errorMessage.set(
        this.transloco.translate('admin.storefront.banners.modal.textRequired'),
      );
      return;
    }

    const startsAtUtc = cairoDatetimeLocalToUtcIso(this.startsAtCairo());
    const endsAtUtc = cairoDatetimeLocalToUtcIso(this.endsAtCairo());
    if (!startsAtUtc || !endsAtUtc || Date.parse(endsAtUtc) <= Date.parse(startsAtUtc)) {
      this.errorMessage.set(
        this.transloco.translate('admin.storefront.banners.modal.scheduleInvalid'),
      );
      return;
    }

    const orderNum = Math.max(0, Math.floor(Number(this.sortOrder()) || 0));
    const payload: SaveBannerRequest = {
      textEn: this.textEn().trim(),
      textAr: this.textAr().trim(),
      linkUrl: this.linkUrl().trim() || null,
      startsAtUtc,
      endsAtUtc,
      isActive: this.isActive(),
      sortOrder: orderNum,
    };

    const existing = this.banner();
    const res = existing
      ? await this.store.updateBanner(existing.id, payload)
      : await this.store.createBanner(payload);

    if (res.ok) {
      this.open.set(false);
    } else if (res.errorMessage) {
      this.errorMessage.set(res.errorMessage);
    }
  }
}
