import { type CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  LucideAngularModule,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-angular';
import {
  ConfirmDialogService,
  UiBadgeComponent,
  UiButtonComponent,
  UiEmptyStateComponent,
  UiErrorStateComponent,
  UiSkeletonComponent,
} from '../../../../shared/ui';
import { AdminCategoryModalComponent } from '../../components/admin-category-modal/admin-category-modal.component';
import { AdminCategoriesStore, type AdminCategoryDto } from '../../data';

@Component({
  selector: 'app-admin-categories-page',
  standalone: true,
  imports: [
    DragDropModule,
    TranslocoPipe,
    LucideAngularModule,
    UiBadgeComponent,
    UiButtonComponent,
    UiEmptyStateComponent,
    UiErrorStateComponent,
    UiSkeletonComponent,
    AdminCategoryModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-categories.page.html',
  styleUrl: './admin-categories.page.css',
})
export class AdminCategoriesPageComponent {
  protected readonly store = inject(AdminCategoriesStore);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly transloco = inject(TranslocoService);

  protected readonly PlusIcon = Plus;
  protected readonly GripIcon = GripVertical;
  protected readonly UpIcon = ArrowUp;
  protected readonly DownIcon = ArrowDown;
  protected readonly EditIcon = Pencil;
  protected readonly TrashIcon = Trash2;

  protected readonly modalOpen = signal(false);
  protected readonly editingCategory = signal<AdminCategoryDto | null>(null);

  constructor() {
    void this.store.load();
  }

  protected openCreate(): void {
    this.editingCategory.set(null);
    this.modalOpen.set(true);
  }

  protected openEdit(category: AdminCategoryDto): void {
    this.editingCategory.set(category);
    this.modalOpen.set(true);
  }

  protected async onDrop(
    event: CdkDragDrop<readonly AdminCategoryDto[] | AdminCategoryDto[]>,
  ): Promise<void> {
    if (event.previousIndex === event.currentIndex) {
      return;
    }
    const next = [...this.store.categories()];
    moveItemInArray(next, event.previousIndex, event.currentIndex);
    await this.store.reorder(next.map((c) => c.id));
  }

  protected async moveRow(index: number, delta: -1 | 1): Promise<void> {
    const items = [...this.store.categories()];
    const target = index + delta;
    if (target < 0 || target >= items.length) {
      return;
    }
    moveItemInArray(items, index, target);
    await this.store.reorder(items.map((c) => c.id));
  }

  protected async confirmDelete(category: AdminCategoryDto): Promise<void> {
    const confirmed = await this.confirmDialog.confirm({
      eyebrow: this.transloco.translate('admin.categories.deleteEyebrow'),
      title: this.transloco.translate('admin.categories.deleteTitle', { name: category.nameEn }),
      message: this.transloco.translate('admin.categories.deleteMessage'),
      confirmLabel: this.transloco.translate('common.delete'),
      cancelLabel: this.transloco.translate('common.cancel'),
      variant: 'danger',
    });
    if (!confirmed) {
      return;
    }
    await this.store.delete(category.id);
  }

  protected reload(): void {
    void this.store.load();
  }
}
