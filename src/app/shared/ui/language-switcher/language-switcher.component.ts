import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageService } from '../../../core/i18n';
import { MotionService } from '../../../core/motion';

/**
 * Museum-minimal `EN / العربية` language switcher.
 * Switches URL prefix (`/en/...` <-> `/ar/...`) and `<html lang dir>` in place
 * with zero full-page reload.
 */
@Component({
  selector: 'app-language-switcher',
  standalone: true,
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="lang-switch"
      [class.lang-switch--compact]="compact()"
      role="group"
      [attr.aria-label]="'a11y.switchLanguage' | transloco"
    >
      <button
        type="button"
        class="lang-btn lang-btn--en"
        [class.is-active]="language.lang() === 'en'"
        [attr.aria-pressed]="language.lang() === 'en'"
        lang="en"
        (click)="select('en')"
      >
        EN
      </button>
      <span class="lang-divider" aria-hidden="true">/</span>
      <button
        type="button"
        class="lang-btn lang-btn--ar"
        [class.is-active]="language.lang() === 'ar'"
        [attr.aria-pressed]="language.lang() === 'ar'"
        lang="ar"
        (click)="select('ar')"
      >
        العربية
      </button>
    </div>
  `,
  styles: [
    `
      .lang-switch {
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
        font-size: 0.8125rem;
        line-height: 1;
      }

      .lang-switch--compact {
        gap: var(--space-1);
      }

      .lang-divider {
        color: var(--sand);
        user-select: none;
        font-weight: 300;
      }

      .lang-btn {
        position: relative;
        appearance: none;
        border: 0;
        background: transparent;
        padding-block: var(--space-1);
        padding-inline: var(--space-1);
        cursor: pointer;
        color: var(--ink-muted);
        transition: color var(--duration-fast) var(--ease-gallery);
      }

      .lang-btn--en {
        font-family: var(--font-body-en);
        letter-spacing: 0.08em;
        font-weight: 500;
      }

      .lang-btn--ar {
        font-family: var(--font-body-ar);
        letter-spacing: 0;
        font-weight: 500;
        font-size: 0.875rem;
      }

      .lang-btn::after {
        content: '';
        position: absolute;
        inset-block-end: 0;
        inset-inline: var(--space-1);
        block-size: 1.5px;
        background-color: var(--brand-ribbon);
        transform: scaleX(0);
        transition: transform var(--duration-base) var(--ease-gallery);
      }

      .lang-btn:hover {
        color: var(--ink);
      }

      .lang-btn.is-active {
        color: var(--brand-ribbon-deep);
      }

      .lang-btn.is-active::after {
        transform: scaleX(1);
      }
    `,
  ],
})
export class LanguageSwitcherComponent {
  protected readonly language = inject(LanguageService);
  private readonly motion = inject(MotionService);

  readonly compact = input<boolean>(false);

  protected async select(lang: 'en' | 'ar'): Promise<void> {
    if (this.language.lang() === lang) {
      return;
    }
    await this.language.switchLanguage(lang);
    this.motion.refreshScrollTriggers();
  }
}
