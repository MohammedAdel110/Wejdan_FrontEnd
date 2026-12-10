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
import { type AdminMediumDto, AdminMediumsStore } from '../../data';

@Component({
  selector: 'app-admin-medium-modal',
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
      [eyebrow]="'admin.mediums.modal.eyebrow' | transloco"
      [title]="
        (isEdit() ? 'admin.mediums.modal.titleEdit' : 'admin.mediums.modal.titleCreate') | transloco
      "
      size="sm"
      (openChange)="open.set($event)"
    >
      <div class="amm-form">
        @if (errorMessage(); as err) {
          <p class="amm-error" role="alert">{{ err }}</p>
        }

        <ui-field [label]="'admin.mediums.modal.nameEn' | transloco" [required]="true">
          <ui-input
            dir="ltr"
            [maxlength]="100"
            [value]="nameEn()"
            (valueChange)="nameEn.set($event)"
          />
        </ui-field>

        <ui-field [label]="'admin.mediums.modal.nameAr' | transloco" [required]="true">
          <ui-input
            dir="rtl"
            [maxlength]="100"
            [value]="nameAr()"
            (valueChange)="nameAr.set($event)"
          />
        </ui-field>

        <ui-checkbox
          [checked]="isActive()"
          [label]="'admin.mediums.modal.activeLabel' | transloco"
          (checkedChange)="isActive.set($event)"
        />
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
    .amm-form {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
    }

    .amm-error {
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
export class AdminMediumModalComponent {
  protected readonly store = inject(AdminMediumsStore);
  private readonly transloco = inject(TranslocoService);

  readonly open = model(false);
  readonly medium = input<AdminMediumDto | null>(null);

  protected readonly isEdit = computed(() => this.medium() !== null);
  protected readonly nameEn = signal('');
  protected readonly nameAr = signal('');
  protected readonly isActive = signal(true);
  protected readonly errorMessage = signal<string | null>(null);

  constructor() {
    effect(() => {
      if (this.open()) {
        const current = this.medium();
        this.nameEn.set(current?.nameEn ?? '');
        this.nameAr.set(current?.nameAr ?? '');
        this.isActive.set(current?.isActive ?? true);
        this.errorMessage.set(null);
      }
    });
  }

  protected async submit(): Promise<void> {
    if (!this.nameEn().trim() || !this.nameAr().trim()) {
      this.errorMessage.set(this.transloco.translate('admin.mediums.modal.namesRequired'));
      return;
    }

    this.errorMessage.set(null);
    const payload = {
      nameEn: this.nameEn().trim(),
      nameAr: this.nameAr().trim(),
      isActive: this.isActive(),
    };

    const current = this.medium();
    const res = current
      ? await this.store.update(current.id, payload)
      : await this.store.create(payload);

    if (res.ok) {
      this.open.set(false);
    } else if (res.errorMessage) {
      this.errorMessage.set(res.errorMessage);
    }
  }
}
