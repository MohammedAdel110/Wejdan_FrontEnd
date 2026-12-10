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
  UiTextareaComponent,
} from '../../../../shared/ui';
import { AdminCategoriesStore, type AdminCategoryDto, slugifyTitle } from '../../data';

@Component({
  selector: 'app-admin-category-modal',
  standalone: true,
  imports: [
    TranslocoPipe,
    UiButtonComponent,
    UiCheckboxComponent,
    UiFieldComponent,
    UiInputComponent,
    UiModalComponent,
    UiTextareaComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-modal
      [open]="open()"
      [eyebrow]="'admin.categories.modal.eyebrow' | transloco"
      [title]="
        (isEdit() ? 'admin.categories.modal.titleEdit' : 'admin.categories.modal.titleCreate')
          | transloco
      "
      size="md"
      (openChange)="open.set($event)"
    >
      <div class="acm-form">
        @if (errorMessage(); as err) {
          <p class="acm-error" role="alert">{{ err }}</p>
        }

        <div class="acm-grid">
          <ui-field [label]="'admin.categories.modal.nameEn' | transloco" [required]="true">
            <ui-input
              dir="ltr"
              [maxlength]="150"
              [value]="nameEn()"
              (valueChange)="onNameEnChange($event)"
            />
          </ui-field>

          <ui-field [label]="'admin.categories.modal.nameAr' | transloco" [required]="true">
            <ui-input
              dir="rtl"
              [maxlength]="150"
              [value]="nameAr()"
              (valueChange)="nameAr.set($event)"
            />
          </ui-field>
        </div>

        <ui-field
          [label]="'admin.categories.modal.slug' | transloco"
          [hint]="'admin.categories.modal.slugHint' | transloco"
        >
          <bdi dir="ltr">
            <ui-input
              dir="ltr"
              [maxlength]="150"
              [value]="slug()"
              placeholder="abstract-paintings"
              (valueChange)="onSlugChange($event)"
            />
          </bdi>
        </ui-field>

        <ui-field [label]="'admin.categories.modal.descEn' | transloco">
          <div dir="ltr">
            <ui-textarea
              [rows]="2"
              [maxlength]="2000"
              [value]="descriptionEn()"
              (valueChange)="descriptionEn.set($event)"
            />
          </div>
        </ui-field>

        <ui-field [label]="'admin.categories.modal.descAr' | transloco">
          <div dir="rtl">
            <ui-textarea
              [rows]="2"
              [maxlength]="2000"
              [value]="descriptionAr()"
              (valueChange)="descriptionAr.set($event)"
            />
          </div>
        </ui-field>

        <ui-checkbox
          [checked]="isActive()"
          [label]="'admin.categories.modal.activeLabel' | transloco"
          [description]="'admin.categories.modal.activeHint' | transloco"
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
    .acm-form {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
    }

    .acm-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
      gap: var(--space-3);
    }

    .acm-error {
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
export class AdminCategoryModalComponent {
  protected readonly store = inject(AdminCategoriesStore);
  private readonly transloco = inject(TranslocoService);

  readonly open = model(false);
  readonly category = input<AdminCategoryDto | null>(null);

  protected readonly isEdit = computed(() => this.category() !== null);
  protected readonly nameEn = signal('');
  protected readonly nameAr = signal('');
  protected readonly slug = signal('');
  protected readonly slugTouched = signal(false);
  protected readonly descriptionEn = signal('');
  protected readonly descriptionAr = signal('');
  protected readonly isActive = signal(true);
  protected readonly errorMessage = signal<string | null>(null);

  constructor() {
    effect(() => {
      if (this.open()) {
        const current = this.category();
        this.nameEn.set(current?.nameEn ?? '');
        this.nameAr.set(current?.nameAr ?? '');
        this.slug.set(current?.slug ?? '');
        this.slugTouched.set(Boolean(current));
        this.descriptionEn.set(current?.descriptionEn ?? '');
        this.descriptionAr.set(current?.descriptionAr ?? '');
        this.isActive.set(current?.isActive ?? true);
        this.errorMessage.set(null);
      }
    });
  }

  protected onNameEnChange(value: string): void {
    this.nameEn.set(value);
    if (!this.isEdit() && !this.slugTouched()) {
      this.slug.set(slugifyTitle(value));
    }
  }

  protected onSlugChange(value: string): void {
    this.slugTouched.set(true);
    this.slug.set(value);
  }

  protected async submit(): Promise<void> {
    if (!this.nameEn().trim() || !this.nameAr().trim()) {
      this.errorMessage.set(this.transloco.translate('admin.categories.modal.namesRequired'));
      return;
    }

    this.errorMessage.set(null);
    const payload = {
      nameEn: this.nameEn().trim(),
      nameAr: this.nameAr().trim(),
      descriptionEn: this.descriptionEn().trim() || null,
      descriptionAr: this.descriptionAr().trim() || null,
      slug: this.slug().trim() || null,
      coverMediaId: this.category()?.coverMediaId ?? null,
      isActive: this.isActive(),
    };

    const current = this.category();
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
