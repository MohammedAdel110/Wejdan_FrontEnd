import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ArrowLeft, LucideAngularModule } from 'lucide-angular';
import { LanguageService } from '../../../../core/i18n';

/**
 * Clean, minimal localized placeholder for Phase F8B Store Admin sections
 * (`/admin/artworks`, `/admin/categories`, `/admin/mediums`, `/admin/promos`,
 * `/admin/shipping`, `/admin/storefront`, `/admin/settings`) so zero sidebar links 404.
 */
@Component({
  selector: 'app-admin-section-stub',
  standalone: true,
  imports: [RouterLink, TranslocoPipe, LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="admin-stub">
      <p class="gallery-eyebrow">{{ 'admin.stub.eyebrow' | transloco }}</p>
      <h1 class="admin-stub__title font-display">{{ titleKey() | transloco }}</h1>
      <hr class="gallery-hairline admin-stub__rule" />
      <p class="admin-stub__copy">{{ 'admin.stub.body' | transloco }}</p>
      <a class="admin-stub__link" [routerLink]="language.link('admin')">
        <lucide-icon [img]="BackIcon" [size]="15" class="icon-directional" aria-hidden="true" />
        <span>{{ 'admin.stub.backDashboard' | transloco }}</span>
      </a>
    </section>
  `,
  styles: `
    .admin-stub {
      max-inline-size: 40rem;
      margin-block: var(--space-8);
      padding-block: var(--space-8);
      padding-inline: var(--space-6);
      background-color: var(--surface-elevated);
      border: 1px solid var(--sand-hairline);
      border-radius: var(--radius-xs);
    }

    .admin-stub__title {
      margin: var(--space-2) 0 0;
      font-size: clamp(1.5rem, 2.8vw, 2.25rem);
      line-height: 1.2;
      color: var(--ink);
    }

    .admin-stub__rule {
      margin-block: var(--space-5);
    }

    .admin-stub__copy {
      margin: 0;
      color: var(--ink-muted);
      font-size: 0.9375rem;
      line-height: 1.7;
    }

    .admin-stub__link {
      margin-block-start: var(--space-5);
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      color: var(--brand-ribbon-deep);
      text-decoration: none;
      font-size: 0.875rem;
      font-weight: 500;
      border-block-end: 1px solid var(--brand-ribbon-border);
      padding-block-end: 0.125rem;
    }

    .admin-stub__link:hover {
      color: var(--brand-ribbon);
      border-color: var(--brand-ribbon);
    }
  `,
})
export class AdminSectionStubComponent {
  protected readonly language = inject(LanguageService);
  protected readonly BackIcon = ArrowLeft;

  readonly titleKey = input<string>('layouts.admin.nav.dashboard');
}
