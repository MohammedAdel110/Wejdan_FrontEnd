import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, PLATFORM_ID, effect, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ArrowRight, LucideAngularModule } from 'lucide-angular';
import { LanguageService } from '../../../core/i18n';
import { MotionService } from '../../../core/motion';
import { SeoService } from '../../../core/seo';
import { UiErrorStateComponent } from '../../../shared/ui';
import { HomeArtistStoryComponent } from '../components/home-artist-story/home-artist-story.component';
import { HomeCategoriesComponent } from '../components/home-categories/home-categories.component';
import { HomeCommissionsBandComponent } from '../components/home-commissions-band/home-commissions-band.component';
import { HomeHeroComponent } from '../components/home-hero/home-hero.component';
import { HomeHighlightsComponent } from '../components/home-highlights/home-highlights.component';
import { HomePromoBandComponent } from '../components/home-promo-band/home-promo-band.component';
import { HomeStore } from '../stores/home.store';

@Component({
  selector: 'app-home-page',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoPipe,
    LucideAngularModule,
    UiErrorStateComponent,
    HomeHeroComponent,
    HomeHighlightsComponent,
    HomePromoBandComponent,
    HomeArtistStoryComponent,
    HomeCommissionsBandComponent,
    HomeCategoriesComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home.page.html',
  styleUrl: './home.page.css',
})
export class HomePageComponent {
  protected readonly store = inject(HomeStore);
  protected readonly language = inject(LanguageService);
  private readonly seo = inject(SeoService);
  private readonly transloco = inject(TranslocoService);
  private readonly motion = inject(MotionService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  protected readonly ArrowIcon = ArrowRight;

  constructor() {
    // Load localized home payload and update SEO tags on initial render & language switches
    effect(() => {
      const lang = this.language.lang();
      this.store.load();

      const title = this.transloco.translate('seo.homeTitle', {}, lang);
      const description = this.transloco.translate('seo.homeDescription', {}, lang);
      this.seo.update({
        title: title === 'seo.homeTitle' ? this.fallbackSeoTitle(lang) : title,
        description:
          description === 'seo.homeDescription' ? this.fallbackSeoDesc(lang) : description,
        routePath: '',
        ogType: 'website',
      });

      if (this.isBrowser) {
        queueMicrotask(() => this.motion.refreshScrollTriggers());
      }
    });

    // Refresh ScrollTrigger measurements once dynamic home data finishes rendering
    effect(() => {
      const loaded = this.store.loaded();
      const loading = this.store.loading();
      if (this.isBrowser && loaded && !loading) {
        queueMicrotask(() => this.motion.refreshScrollTriggers());
      }
    });
  }

  protected isExternalLink(url: string | null | undefined): boolean {
    if (!url) {
      return false;
    }
    return /^https?:\/\//i.test(url.trim());
  }

  protected resolveBannerRoute(url: string): string[] {
    const clean = url.trim().replace(/^\/+/, '');
    if (clean.startsWith('en/') || clean.startsWith('ar/')) {
      return ['/', ...clean.split('/')];
    }
    return this.language.link(...clean.split('/'));
  }

  private fallbackSeoTitle(lang: 'en' | 'ar'): string {
    return lang === 'ar'
      ? 'وجدان — معرض فن معاصر وأتيليه للوحات المخصصة | مصر'
      : 'Wejdan — Contemporary Art Gallery & Private Commission Atelier | Egypt';
  }

  private fallbackSeoDesc(lang: 'en' | 'ar'): string {
    return lang === 'ar'
      ? 'استكشف لوحات أصلية مرسومة يدوياً وطبعات أرشيفية منتقاة ولوحات مخصصة من أتيليه وجدان في مصر.'
      : 'Explore original handmade paintings, curated archival editions, and bespoke fine-art commissions crafted in Egypt by Wejdan.';
  }
}
