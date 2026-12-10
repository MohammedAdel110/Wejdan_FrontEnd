import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { LucideAngularModule, Pencil, Plus, Sparkles, Star, Trash2, X } from 'lucide-angular';
import { PromoDiscountType } from '../../../../core/api';
import { LanguageService } from '../../../../core/i18n';
import { CairoDatePipe, MoneyPipe } from '../../../../shared/pipes';
import {
  ConfirmDialogService,
  UiBadgeComponent,
  UiButtonComponent,
  UiEmptyStateComponent,
  UiErrorStateComponent,
  UiSkeletonComponent,
} from '../../../../shared/ui';
import { AdminBannerModalComponent } from '../../components/admin-banner-modal/admin-banner-modal.component';
import {
  type AdminArtworkSummaryDto,
  type AdminBannerDto,
  AdminStorefrontStore,
  getScheduleLifecycleStatus,
  scheduleStatusVariant,
} from '../../data';

@Component({
  selector: 'app-admin-storefront-page',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoPipe,
    LucideAngularModule,
    CairoDatePipe,
    MoneyPipe,
    UiBadgeComponent,
    UiButtonComponent,
    UiEmptyStateComponent,
    UiErrorStateComponent,
    UiSkeletonComponent,
    AdminBannerModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-storefront.page.html',
  styleUrl: './admin-storefront.page.css',
})
export class AdminStorefrontPageComponent {
  protected readonly store = inject(AdminStorefrontStore);
  protected readonly language = inject(LanguageService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly transloco = inject(TranslocoService);

  protected readonly PromoDiscountType = PromoDiscountType;
  protected readonly PlusIcon = Plus;
  protected readonly EditIcon = Pencil;
  protected readonly TrashIcon = Trash2;
  protected readonly StarIcon = Star;
  protected readonly SparklesIcon = Sparkles;
  protected readonly CloseIcon = X;

  protected readonly lifecycleStatus = getScheduleLifecycleStatus;
  protected readonly lifecycleVariant = scheduleStatusVariant;

  protected readonly bannerModalOpen = signal(false);
  protected readonly editingBanner = signal<AdminBannerDto | null>(null);

  constructor() {
    void this.store.load();
  }

  protected openCreateBanner(): void {
    this.editingBanner.set(null);
    this.bannerModalOpen.set(true);
  }

  protected openEditBanner(banner: AdminBannerDto): void {
    this.editingBanner.set(banner);
    this.bannerModalOpen.set(true);
  }

  protected async confirmDeleteBanner(banner: AdminBannerDto): Promise<void> {
    const confirmed = await this.confirmDialog.confirm({
      eyebrow: this.transloco.translate('admin.storefront.banners.deleteEyebrow'),
      title: this.transloco.translate('admin.storefront.banners.deleteTitle'),
      message: this.transloco.translate('admin.storefront.banners.deleteMessage'),
      confirmLabel: this.transloco.translate('common.delete'),
      cancelLabel: this.transloco.translate('common.cancel'),
      variant: 'danger',
    });
    if (!confirmed) {
      return;
    }
    await this.store.deleteBanner(banner.id);
  }

  protected async removeCurationFlag(
    artwork: AdminArtworkSummaryDto,
    flag: 'hero' | 'highlight',
  ): Promise<void> {
    const nextHero = flag === 'hero' ? false : artwork.isFeaturedHero;
    const nextHighlight = flag === 'highlight' ? false : artwork.isHighlight;
    await this.store.setArtworkCurationFlags(
      artwork.id,
      nextHero,
      nextHighlight,
      artwork.featuredOrder,
    );
  }

  protected reload(): void {
    void this.store.load();
  }
}
