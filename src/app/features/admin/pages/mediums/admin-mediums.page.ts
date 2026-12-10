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
import { AdminMediumModalComponent } from '../../components/admin-medium-modal/admin-medium-modal.component';
import { type AdminMediumDto, AdminMediumsStore } from '../../data';

@Component({
  selector: 'app-admin-mediums-page',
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
    AdminMediumModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-mediums.page.html',
  styleUrl: './admin-mediums.page.css',
})
export class AdminMediumsPageComponent {
  protected readonly store = inject(AdminMediumsStore);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly transloco = inject(TranslocoService);

  protected readonly PlusIcon = Plus;
  protected readonly GripIcon = GripVertical;
  protected readonly UpIcon = ArrowUp;
  protected readonly DownIcon = ArrowDown;
  protected readonly EditIcon = Pencil;
  protected readonly TrashIcon = Trash2;

  protected readonly modalOpen = signal(false);
  protected readonly editingMedium = signal<AdminMediumDto | null>(null);

  constructor() {
    void this.store.load();
  }

  protected openCreate(): void {
    this.editingMedium.set(null);
    this.modalOpen.set(true);
  }

  protected openEdit(medium: AdminMediumDto): void {
    this.editingMedium.set(medium);
    this.modalOpen.set(true);
  }

  protected async onDrop(
    event: CdkDragDrop<readonly AdminMediumDto[] | AdminMediumDto[]>,
  ): Promise<void> {
    if (event.previousIndex === event.currentIndex) {
      return;
    }
    const next = [...this.store.mediums()];
    moveItemInArray(next, event.previousIndex, event.currentIndex);
    await this.store.reorder(next.map((m) => m.id));
  }

  protected async moveRow(index: number, delta: -1 | 1): Promise<void> {
    const items = [...this.store.mediums()];
    const target = index + delta;
    if (target < 0 || target >= items.length) {
      return;
    }
    moveItemInArray(items, index, target);
    await this.store.reorder(items.map((m) => m.id));
  }

  protected async confirmDelete(medium: AdminMediumDto): Promise<void> {
    const confirmed = await this.confirmDialog.confirm({
      eyebrow: this.transloco.translate('admin.mediums.deleteEyebrow'),
      title: this.transloco.translate('admin.mediums.deleteTitle', { name: medium.nameEn }),
      message: this.transloco.translate('admin.mediums.deleteMessage'),
      confirmLabel: this.transloco.translate('common.delete'),
      cancelLabel: this.transloco.translate('common.cancel'),
      variant: 'danger',
    });
    if (!confirmed) {
      return;
    }
    await this.store.delete(medium.id);
  }

  protected reload(): void {
    void this.store.load();
  }
}
