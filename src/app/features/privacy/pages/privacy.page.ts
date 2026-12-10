import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  ArrowLeft,
  CreditCard,
  Database,
  FileCheck,
  Lock,
  LucideAngularModule,
  Mail,
  Scale,
} from 'lucide-angular';
import { CatalogApiService } from '../../../core/api';
import { LanguageService } from '../../../core/i18n';
import { SeoService } from '../../../core/seo';
import { BdiDirective } from '../../../shared/directives';

/**
 * Bilingual SSR Privacy Notice (`/:lang/privacy`, SRS Section 12.4).
 * Covers Egypt's Personal Data Protection Law No. 151 of 2020 and
 * Executive Regulations Decree No. 816 of 2025.
 */
@Component({
  selector: 'app-privacy-page',
  standalone: true,
  imports: [RouterLink, TranslocoPipe, LucideAngularModule, BdiDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './privacy.page.html',
  styleUrl: './privacy.page.css',
})
export class PrivacyPageComponent {
  protected readonly language = inject(LanguageService);
  private readonly seo = inject(SeoService);
  private readonly transloco = inject(TranslocoService);
  private readonly catalogApi = inject(CatalogApiService);

  protected readonly storeIntro = this.catalogApi.storeIntro;

  protected readonly ScaleIcon = Scale;
  protected readonly DatabaseIcon = Database;
  protected readonly CardIcon = CreditCard;
  protected readonly LockIcon = Lock;
  protected readonly RightsIcon = FileCheck;
  protected readonly MailIcon = Mail;
  protected readonly BackIcon = ArrowLeft;

  constructor() {
    effect(() => {
      const lang = this.language.lang();
      this.seo.update({
        title: this.transloco.translate('seo.privacyTitle', {}, lang),
        description: this.transloco.translate('seo.privacyDescription', {}, lang),
        routePath: 'privacy',
        ogType: 'article',
      });
    });
  }
}
