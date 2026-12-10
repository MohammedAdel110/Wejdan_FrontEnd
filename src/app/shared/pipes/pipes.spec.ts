import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideTransloco } from '@jsverse/transloco';
import { TranslocoBundleLoader } from '../../core/i18n';
import { CairoDatePipe } from './cairo-date.pipe';
import { MoneyPipe } from './money.pipe';

describe('Localized Commerce Pipes (SRS 7.2)', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        provideTransloco({
          config: { availableLangs: ['en', 'ar'], defaultLang: 'en' },
          loader: TranslocoBundleLoader,
        }),
      ],
    });
  });

  it('formats EGP with Western digits in both EN and AR', () => {
    const pipe = TestBed.runInInjectionContext(() => new MoneyPipe());
    expect(pipe.transform(24500, { lang: 'en' })).toBe('EGP 24,500');
    expect(pipe.transform(24500, { lang: 'ar' })).toBe('24,500 ج.م');
    expect(pipe.transform(1250.5, { lang: 'ar' })).toBe('1,250.50 ج.م');
  });

  it('converts UTC to Africa/Cairo respecting summer DST (UTC+3) vs winter (UTC+2) with Western digits', () => {
    const pipe = TestBed.runInInjectionContext(() => new CairoDatePipe());
    // July 15 in Egypt observes DST (UTC+3): 17:00 UTC -> 08:00 PM Cairo
    const summer = pipe.transform('2026-07-15T17:00:00Z', 'time', 'en');
    // Jan 15 in Egypt is Standard Time (UTC+2): 17:00 UTC -> 07:00 PM Cairo
    const winter = pipe.transform('2026-01-15T17:00:00Z', 'time', 'en');
    const arabicSummer = pipe.transform('2026-07-15T17:00:00Z', 'date', 'ar');

    expect(summer.toLowerCase()).toContain('8:00');
    expect(winter.toLowerCase()).toContain('7:00');
    // Must contain Western digits `2026` and `15`, never Eastern Arabic-Indic numerals
    expect(arabicSummer).toContain('2026');
    expect(arabicSummer).toContain('15');
  });
});
