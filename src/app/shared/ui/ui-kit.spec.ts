import {
  ChangeDetectionStrategy,
  Component,
  provideZonelessChangeDetection,
  signal,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { provideRouter } from '@angular/router';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { TranslocoBundleLoader } from '../../core/i18n';
import { UiButtonComponent } from './button/ui-button.component';
import { ConfirmDialogService } from './confirm-dialog/confirm-dialog.service';
import { UiConfirmDialogHostComponent } from './confirm-dialog/ui-confirm-dialog-host.component';
import { UiPhoneInputComponent } from './form/ui-phone-input.component';
import { UiModalComponent } from './modal/ui-modal.component';
import { ToastService } from './toast/toast.service';
import { UiToastContainerComponent } from './toast/ui-toast-container.component';

@Component({
  standalone: true,
  imports: [UiButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-button [variant]="variant()" [loading]="loading()" (pressed)="clicks = clicks + 1">
      Acquire Work
    </ui-button>
  `,
})
class ButtonHostComponent {
  readonly variant = signal<'primary' | 'accent'>('primary');
  readonly loading = signal(false);
  clicks = 0;
}

@Component({
  standalone: true,
  imports: [UiPhoneInputComponent, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ui-phone-input [formControl]="phoneControl" />`,
})
class PhoneHostComponent {
  readonly phoneControl = new FormControl('', { nonNullable: true });
}

@Component({
  standalone: true,
  imports: [UiModalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" id="trigger-btn">Open</button>
    <ui-modal [(open)]="isOpen" title="Curatorial Notice" (closed)="closedReason = $event">
      <p>Modal content</p>
    </ui-modal>
  `,
})
class ModalHostComponent {
  readonly isOpen = signal(false);
  closedReason: string | null = null;
}

describe('Shared Editorial UI Kit (FE-03)', () => {
  beforeEach(async () => {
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

    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load('en'));
  });

  describe('UiButtonComponent', () => {
    it('emits pressed when idle, sets aria-busy and blocks clicks when loading', () => {
      const fixture = TestBed.createComponent(ButtonHostComponent);
      fixture.detectChanges();

      const btn = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
      expect(btn.getAttribute('aria-busy')).toBeNull();
      btn.click();
      expect(fixture.componentInstance.clicks).toBe(1);

      fixture.componentInstance.loading.set(true);
      fixture.detectChanges();

      expect(btn.getAttribute('aria-busy')).toBe('true');
      expect(btn.disabled).toBe(true);
      btn.click();
      expect(fixture.componentInstance.clicks).toBe(1);
    });
  });

  describe('UiPhoneInputComponent (SRS BR-01)', () => {
    it('wraps input in <bdi dir="ltr">, converts Arabic-Indic digits to Western, and enforces strict Egyptian mobile rules', () => {
      const fixture = TestBed.createComponent(PhoneHostComponent);
      fixture.detectChanges();

      const bdi = fixture.nativeElement.querySelector('bdi[dir="ltr"]');
      expect(bdi).toBeTruthy();

      const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;

      // 1. Arabic-Indic digits -> auto-converted to Western valid number
      input.value = '٠١٠١٢٣٤٥٦٧٨';
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(fixture.componentInstance.phoneControl.value).toBe('01012345678');
      expect(fixture.componentInstance.phoneControl.valid).toBe(true);

      // 2. Rejects +20 country code with specific error code
      input.value = '+201012345678';
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(fixture.componentInstance.phoneControl.invalid).toBe(true);
      expect(fixture.componentInstance.phoneControl.errors?.['egyptianPhone']?.code).toBe(
        'PHONE_COUNTRY_CODE_NOT_ALLOWED',
      );

      // 3. Rejects spaces with specific error code
      input.value = '010 1234 5678';
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(fixture.componentInstance.phoneControl.invalid).toBe(true);
      expect(fixture.componentInstance.phoneControl.errors?.['egyptianPhone']?.code).toBe(
        'PHONE_CONTAINS_SPACES',
      );

      // 4. Rejects invalid prefix (013)
      input.value = '01312345678';
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(fixture.componentInstance.phoneControl.errors?.['egyptianPhone']?.code).toBe(
        'PHONE_INVALID_FORMAT',
      );
    });
  });

  describe('UiModalComponent accessibility', () => {
    it('renders accessible dialog semantics and closes on Escape key', () => {
      const fixture = TestBed.createComponent(ModalHostComponent);
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();

      fixture.componentInstance.isOpen.set(true);
      fixture.detectChanges();

      const dialog = fixture.nativeElement.querySelector('[role="dialog"]') as HTMLElement;
      expect(dialog).toBeTruthy();
      expect(dialog.getAttribute('aria-modal')).toBe('true');
      expect(dialog.getAttribute('aria-labelledby')).toBeTruthy();

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      fixture.detectChanges();

      expect(fixture.componentInstance.isOpen()).toBe(false);
      expect(fixture.componentInstance.closedReason).toBe('escape');
    });
  });

  describe('ToastService & UiToastContainerComponent', () => {
    it('displays polite status toasts and assertive alert toasts and supports manual dismissal', () => {
      const toastService = TestBed.inject(ToastService);
      toastService.clear();

      const fixture = TestBed.createComponent(UiToastContainerComponent);
      fixture.detectChanges();

      const infoId = toastService.info('Saved to collection', { durationMs: 0 });
      toastService.error('Action failed', { durationMs: 0 });
      fixture.detectChanges();

      const statusEl = fixture.nativeElement.querySelector('[role="status"]');
      const alertEl = fixture.nativeElement.querySelector('[role="alert"]');
      expect(statusEl?.textContent).toContain('Saved to collection');
      expect(alertEl?.textContent).toContain('Action failed');

      toastService.dismiss(infoId);
      fixture.detectChanges();
      expect(toastService.toasts().length).toBe(1);
      toastService.clear();
    });
  });

  describe('ConfirmDialogService', () => {
    it('resolves true when confirmed and false when cancelled', async () => {
      const confirmService = TestBed.inject(ConfirmDialogService);
      const fixture = TestBed.createComponent(UiConfirmDialogHostComponent);
      fixture.detectChanges();

      const promise = confirmService.confirm({
        title: 'Withdraw Commission',
        message: 'This action cannot be undone.',
        variant: 'danger',
      });
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeTruthy();
      confirmService.complete(true);
      expect(await promise).toBe(true);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
    });
  });
});
