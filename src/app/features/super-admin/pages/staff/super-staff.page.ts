import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  Check,
  Copy,
  KeyRound,
  LucideAngularModule,
  Pencil,
  Power,
  RefreshCw,
  ShieldCheck,
  UserPlus,
} from 'lucide-angular';
import { UserStatus } from '../../../../core/api';
import { LanguageService } from '../../../../core/i18n';
import { BdiDirective } from '../../../../shared/directives';
import { CairoDatePipe } from '../../../../shared/pipes';
import {
  ConfirmDialogService,
  ToastService,
  UiBadgeComponent,
  UiButtonComponent,
  UiEmptyStateComponent,
  UiErrorStateComponent,
  UiFieldComponent,
  UiInputComponent,
  UiModalComponent,
  UiSelectComponent,
  UiTableComponent,
} from '../../../../shared/ui';
import {
  type StoreAdminSummaryDto,
  SuperStaffStore,
  staffStatusKey,
  staffStatusVariant,
} from '../../data';

@Component({
  selector: 'app-super-staff-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    LucideAngularModule,
    BdiDirective,
    CairoDatePipe,
    UiBadgeComponent,
    UiButtonComponent,
    UiEmptyStateComponent,
    UiErrorStateComponent,
    UiFieldComponent,
    UiInputComponent,
    UiModalComponent,
    UiSelectComponent,
    UiTableComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './super-staff.page.html',
  styleUrl: './super-staff.page.css',
})
export class SuperStaffPageComponent {
  protected readonly store = inject(SuperStaffStore);
  protected readonly language = inject(LanguageService);
  private readonly fb = inject(FormBuilder);
  private readonly confirm = inject(ConfirmDialogService);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);
  private readonly document = inject(DOCUMENT);

  protected readonly UserStatus = UserStatus;
  protected readonly statusKey = staffStatusKey;
  protected readonly statusVariant = staffStatusVariant;

  protected readonly InviteIcon = UserPlus;
  protected readonly RefreshIcon = RefreshCw;
  protected readonly EditIcon = Pencil;
  protected readonly PowerIcon = Power;
  protected readonly KeyIcon = KeyRound;
  protected readonly ShieldIcon = ShieldCheck;
  protected readonly CopyIcon = Copy;
  protected readonly CheckIcon = Check;

  protected readonly inviteModalOpen = signal(false);
  protected readonly invitedResult = signal<StoreAdminSummaryDto | null>(null);
  protected readonly inviteError = signal<string | null>(null);
  protected readonly linkCopied = signal(false);

  protected readonly editingStaff = signal<StoreAdminSummaryDto | null>(null);
  protected readonly editError = signal<string | null>(null);

  protected readonly inviteForm = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
  });

  protected readonly editForm = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150)]],
    preferredLanguage: ['en'],
  });

  constructor() {
    void this.store.load();
  }

  protected refresh(): void {
    void this.store.load();
  }

  protected openInviteModal(): void {
    this.inviteForm.reset({ fullName: '', email: '' });
    this.invitedResult.set(null);
    this.inviteError.set(null);
    this.linkCopied.set(false);
    this.inviteModalOpen.set(true);
  }

  protected closeInviteModal(): void {
    this.inviteModalOpen.set(false);
    this.invitedResult.set(null);
    this.inviteError.set(null);
    this.linkCopied.set(false);
  }

  protected buildInviteLink(staff: StoreAdminSummaryDto): string {
    if (staff.inviteUrl) {
      return staff.inviteUrl;
    }
    const origin = this.document.defaultView?.location?.origin ?? '';
    const lang = this.language.lang();
    const base = `${origin}/${lang}/staff/accept-invite`;
    if (staff.inviteToken) {
      return `${base}?token=${encodeURIComponent(staff.inviteToken)}`;
    }
    return `${base}?email=${encodeURIComponent(staff.email)}`;
  }

  protected async submitInvite(): Promise<void> {
    if (this.inviteForm.invalid) {
      this.inviteForm.markAllAsTouched();
      return;
    }

    this.inviteError.set(null);
    const { fullName, email } = this.inviteForm.getRawValue();
    const result = await this.store.invite({
      fullName: fullName.trim(),
      email: email.trim(),
    });

    if (result.ok && result.data) {
      this.invitedResult.set(result.data);
    } else if (result.errorMessage) {
      this.inviteError.set(result.errorMessage);
    }
  }

  protected async copyInviteLink(): Promise<void> {
    const result = this.invitedResult();
    if (!result) {
      return;
    }
    const url = this.buildInviteLink(result);
    try {
      await navigator.clipboard.writeText(url);
      this.linkCopied.set(true);
      this.toast.success(this.transloco.translate('super.common.copied'));
    } catch {
      this.toast.error(this.transloco.translate('super.common.copyFailed'));
    }
  }

  protected openEditModal(staff: StoreAdminSummaryDto): void {
    this.editingStaff.set(staff);
    this.editError.set(null);
    this.editForm.reset({
      fullName: staff.fullName,
      preferredLanguage: staff.preferredLanguage === 'ar' ? 'ar' : 'en',
    });
  }

  protected closeEditModal(): void {
    this.editingStaff.set(null);
    this.editError.set(null);
  }

  protected async submitEdit(): Promise<void> {
    const target = this.editingStaff();
    if (!target || this.editForm.invalid) {
      this.editForm.markAllAsTouched();
      return;
    }

    this.editError.set(null);
    const { fullName, preferredLanguage } = this.editForm.getRawValue();
    const res = await this.store.update(target.id, {
      fullName: fullName.trim(),
      preferredLanguage,
    });
    if (res.ok) {
      this.closeEditModal();
    } else if (res.errorMessage) {
      this.editError.set(res.errorMessage);
    }
  }

  protected async confirmDeactivate(staff: StoreAdminSummaryDto): Promise<void> {
    const confirmed = await this.confirm.confirm({
      eyebrow: this.transloco.translate('super.staff.confirm.deactivateEyebrow'),
      title: this.transloco.translate('super.staff.confirm.deactivateTitle', {
        name: staff.fullName || staff.email,
      }),
      message: this.transloco.translate('super.staff.confirm.deactivateMessage'),
      confirmLabel: this.transloco.translate('super.staff.confirm.deactivateConfirm'),
      variant: 'danger',
    });
    if (confirmed) {
      await this.store.deactivate(staff.id);
    }
  }

  protected async confirmActivate(staff: StoreAdminSummaryDto): Promise<void> {
    const confirmed = await this.confirm.confirm({
      eyebrow: this.transloco.translate('super.staff.confirm.activateEyebrow'),
      title: this.transloco.translate('super.staff.confirm.activateTitle', {
        name: staff.fullName || staff.email,
      }),
      message: this.transloco.translate('super.staff.confirm.activateMessage'),
      confirmLabel: this.transloco.translate('super.staff.confirm.activateConfirm'),
      variant: 'primary',
    });
    if (confirmed) {
      await this.store.activate(staff.id);
    }
  }

  protected async confirmReset2fa(staff: StoreAdminSummaryDto): Promise<void> {
    const confirmed = await this.confirm.confirm({
      eyebrow: this.transloco.translate('super.staff.confirm.reset2faEyebrow'),
      title: this.transloco.translate('super.staff.confirm.reset2faTitle', {
        name: staff.fullName || staff.email,
      }),
      message: this.transloco.translate('super.staff.confirm.reset2faMessage'),
      confirmLabel: this.transloco.translate('super.staff.confirm.reset2faConfirm'),
      variant: 'danger',
    });
    if (confirmed) {
      const res = await this.store.resetTwoFactor(staff.id);
      if (res.ok && res.data) {
        this.invitedResult.set(res.data);
        this.linkCopied.set(false);
        this.inviteModalOpen.set(true);
      }
    }
  }
}
