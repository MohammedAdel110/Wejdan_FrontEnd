import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  PLATFORM_ID,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { LucideAngularModule, SlidersHorizontal, X } from 'lucide-angular';
import { CatalogSortOption } from '../../../core/api';
import { AppLanguage, LanguageService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo';
import { BdiDirective } from '../../../shared/directives';
import {
  UiButtonComponent,
  UiDrawerComponent,
  UiEmptyStateComponent,
  UiErrorStateComponent,
  UiPaginationComponent,
  UiSkeletonComponent,
} from '../../../shared/ui';
import { ArtworkCardComponent } from '../components/artwork-card/artwork-card.component';
import { CatalogFiltersComponent } from '../components/catalog-filters/catalog-filters.component';
import { CatalogStore } from '../stores/catalog.store';

@Component({
  selector: 'app-catalog-page',
  standalone: true,
  providers: [CatalogStore],
  imports: [
    RouterLink,
    TranslocoPipe,
    LucideAngularModule,
    BdiDirective,
    UiButtonComponent,
    UiDrawerComponent,
    UiEmptyStateComponent,
    UiErrorStateComponent,
    UiPaginationComponent,
    UiSkeletonComponent,
    ArtworkCardComponent,
    CatalogFiltersComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './catalog.page.html',
  styleUrl: './catalog.page.css',
})
export class CatalogPageComponent {
  protected readonly store = inject(CatalogStore);
  protected readonly language = inject(LanguageService);
  private readonly seo = inject(SeoService);
  private readonly transloco = inject(TranslocoService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly catalogTopRef = viewChild<ElementRef<HTMLElement>>('catalogTop');

  protected readonly FilterIcon = SlidersHorizontal;
  protected readonly RemoveIcon = X;

  protected readonly mobileFiltersOpen = signal(false);
  protected readonly skeletonSlots = [1, 2, 3, 4, 5, 6] as const;

  protected readonly sortOptions: readonly { value: CatalogSortOption; labelKey: string }[] = [
    { value: 'newest', labelKey: 'catalog.sort.newest' },
    { value: 'priceAsc', labelKey: 'catalog.sort.priceAsc' },
    { value: 'priceDesc', labelKey: 'catalog.sort.priceDesc' },
  ];

  private lastLang: AppLanguage | null = null;

  constructor() {
    this.store.connect();

    effect(() => {
      const lang = this.language.lang();
      this.updateSeo(lang);

      if (this.lastLang !== null && this.lastLang !== lang) {
        this.store.onLanguageChanged();
      }
      this.lastLang = lang;
    });
  }

  protected onSortChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value as CatalogSortOption;
    this.store.setSort(value);
  }

  protected onPageChange(nextPage: number): void {
    this.store.setPage(nextPage);
    if (this.isBrowser) {
      const el = this.catalogTopRef()?.nativeElement;
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  }

  protected openMobileFilters(): void {
    this.mobileFiltersOpen.set(true);
  }

  protected closeMobileFilters(): void {
    this.mobileFiltersOpen.set(false);
  }

  private updateSeo(lang: AppLanguage): void {
    const title = this.transloco.translate('seo.catalogTitle', {}, lang);
    const description = this.transloco.translate('seo.catalogDescription', {}, lang);

    this.seo.update({
      title:
        title === 'seo.catalogTitle'
          ? lang === 'ar'
            ? 'مجموعة المعرض — وجدان للفنون المعاصرة | مصر'
            : 'Gallery Collection — Wejdan Contemporary Art | Egypt'
          : title,
      description:
        description === 'seo.catalogDescription'
          ? lang === 'ar'
            ? 'تصفّح اللوحات الأصلية والطبعات المحدودة في مصر.'
            : 'Browse original handmade paintings and editions in Egypt.'
          : description,
      routePath: 'store',
      ogType: 'website',
    });
  }
}
