import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { LucideAngularModule, RotateCcw, Save } from 'lucide-angular';
import {
  UiButtonComponent,
  UiCheckboxComponent,
  UiErrorStateComponent,
  UiFieldComponent,
  UiInputComponent,
  UiPhoneInputComponent,
  UiSkeletonComponent,
  UiTextareaComponent,
} from '../../../../shared/ui';
import { AdminSettingsStore, type CodSettingsDto, type StoreProfileSettingsDto } from '../../data';

@Component({
  selector: 'app-admin-settings-page',
  standalone: true,
  imports: [
    TranslocoPipe,
    LucideAngularModule,
    UiButtonComponent,
    UiCheckboxComponent,
    UiErrorStateComponent,
    UiFieldComponent,
    UiInputComponent,
    UiPhoneInputComponent,
    UiSkeletonComponent,
    UiTextareaComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-settings.page.html',
  styleUrl: './admin-settings.page.css',
})
export class AdminSettingsPageComponent {
  protected readonly store = inject(AdminSettingsStore);
  private readonly transloco = inject(TranslocoService);

  protected readonly SaveIcon = Save;
  protected readonly ResetIcon = RotateCcw;

  // COD Policy
  protected readonly isCodGloballyEnabled = signal(true);
  protected readonly codCeilingEgp = signal('15000');

  // Store & Artist Profile
  protected readonly storeNameEn = signal('');
  protected readonly storeNameAr = signal('');
  protected readonly logoUrl = signal('');
  protected readonly artistNameEn = signal('');
  protected readonly artistNameAr = signal('');
  protected readonly artistBioEn = signal('');
  protected readonly artistBioAr = signal('');

  // Contact & Social
  protected readonly contactEmail = signal('');
  protected readonly contactPhone = signal('');
  protected readonly whatsAppPhone = signal('');
  protected readonly instagramUrl = signal('');
  protected readonly facebookUrl = signal('');

  // Watermark
  protected readonly watermarkText = signal('');

  protected readonly formError = signal<string | null>(null);

  protected readonly isDirty = computed(() => {
    const p = this.store.profile();
    const c = this.store.codSettings();
    if (!p || !c) {
      return false;
    }
    return (
      this.isCodGloballyEnabled() !== c.isCodGloballyEnabled ||
      Number(this.codCeilingEgp()) !== c.codCeilingEgp ||
      this.storeNameEn() !== p.storeNameEn ||
      this.storeNameAr() !== p.storeNameAr ||
      this.logoUrl() !== (p.logoUrl ?? '') ||
      this.artistNameEn() !== (p.artistNameEn ?? '') ||
      this.artistNameAr() !== (p.artistNameAr ?? '') ||
      this.artistBioEn() !== (p.artistBioEn ?? '') ||
      this.artistBioAr() !== (p.artistBioAr ?? '') ||
      this.contactEmail() !== (p.contactEmail ?? '') ||
      this.contactPhone() !== (p.contactPhone ?? '') ||
      this.whatsAppPhone() !== (p.whatsAppPhone ?? '') ||
      this.instagramUrl() !== (p.instagramUrl ?? '') ||
      this.facebookUrl() !== (p.facebookUrl ?? '') ||
      this.watermarkText() !== p.watermarkText
    );
  });

  constructor() {
    void this.store.load();

    effect(() => {
      const profile = this.store.profile();
      const cod = this.store.codSettings();
      if (profile && cod) {
        this.hydrate(profile, cod);
      }
    });
  }

  protected reset(): void {
    const profile = this.store.profile();
    const cod = this.store.codSettings();
    if (profile && cod) {
      this.hydrate(profile, cod);
    }
    this.formError.set(null);
  }

  protected async submit(event?: Event): Promise<void> {
    event?.preventDefault();
    this.formError.set(null);

    if (!this.storeNameEn().trim() || !this.storeNameAr().trim()) {
      this.formError.set(this.transloco.translate('admin.settings.errors.storeNameRequired'));
      return;
    }
    if (!this.watermarkText().trim()) {
      this.formError.set(this.transloco.translate('admin.settings.errors.watermarkRequired'));
      return;
    }

    const ceiling = Number(this.codCeilingEgp());
    if (!Number.isFinite(ceiling) || ceiling < 0 || ceiling > 1_000_000) {
      this.formError.set(this.transloco.translate('admin.settings.errors.codCeilingInvalid'));
      return;
    }

    const email = this.contactEmail().trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.formError.set(this.transloco.translate('admin.settings.errors.emailInvalid'));
      return;
    }

    const res = await this.store.saveAll(
      {
        storeNameEn: this.storeNameEn().trim(),
        storeNameAr: this.storeNameAr().trim(),
        logoUrl: this.logoUrl().trim() || null,
        contactEmail: email || null,
        contactPhone: this.contactPhone().trim() || null,
        whatsAppPhone: this.whatsAppPhone().trim() || null,
        instagramUrl: this.instagramUrl().trim() || null,
        facebookUrl: this.facebookUrl().trim() || null,
        artistNameEn: this.artistNameEn().trim() || null,
        artistNameAr: this.artistNameAr().trim() || null,
        artistBioEn: this.artistBioEn().trim() || null,
        artistBioAr: this.artistBioAr().trim() || null,
        watermarkText: this.watermarkText().trim(),
      },
      {
        isCodGloballyEnabled: this.isCodGloballyEnabled(),
        codCeilingEgp: ceiling,
      },
    );

    if (!res.ok && res.errorMessage) {
      this.formError.set(res.errorMessage);
    }
  }

  protected reload(): void {
    void this.store.load();
  }

  private hydrate(profile: StoreProfileSettingsDto, cod: CodSettingsDto): void {
    this.isCodGloballyEnabled.set(cod.isCodGloballyEnabled);
    this.codCeilingEgp.set(String(cod.codCeilingEgp));
    this.storeNameEn.set(profile.storeNameEn ?? '');
    this.storeNameAr.set(profile.storeNameAr ?? '');
    this.logoUrl.set(profile.logoUrl ?? '');
    this.artistNameEn.set(profile.artistNameEn ?? '');
    this.artistNameAr.set(profile.artistNameAr ?? '');
    this.artistBioEn.set(profile.artistBioEn ?? '');
    this.artistBioAr.set(profile.artistBioAr ?? '');
    this.contactEmail.set(profile.contactEmail ?? '');
    this.contactPhone.set(profile.contactPhone ?? '');
    this.whatsAppPhone.set(profile.whatsAppPhone ?? '');
    this.instagramUrl.set(profile.instagramUrl ?? '');
    this.facebookUrl.set(profile.facebookUrl ?? '');
    this.watermarkText.set(profile.watermarkText ?? '');
  }
}
