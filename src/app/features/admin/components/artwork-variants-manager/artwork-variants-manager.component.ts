import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LucideAngularModule, Minus, Plus, Trash2 } from 'lucide-angular';
import { FramingMode, type FramingModeValue } from '../../../../core/api';
import { UiButtonComponent, UiCheckboxComponent } from '../../../../shared/ui';
import type { ArtworkVariantInput } from '../../data';

export interface ArtworkVariantDraft extends ArtworkVariantInput {
  readonly localKey: string;
}

let nextVariantLocalKey = 0;

export function createEmptyVariantDraft(
  defaults?: Partial<Omit<ArtworkVariantDraft, 'localKey'>>,
): ArtworkVariantDraft {
  return {
    localKey: `var-${++nextVariantLocalKey}`,
    id: defaults?.id ?? null,
    labelEn: defaults?.labelEn ?? '',
    labelAr: defaults?.labelAr ?? '',
    widthCm: defaults?.widthCm ?? 40,
    heightCm: defaults?.heightCm ?? 60,
    price: defaults?.price ?? 1000,
    framingSurcharge: defaults?.framingSurcharge ?? 0,
    stock: defaults?.stock ?? 1,
    isActive: defaults?.isActive ?? true,
  };
}

@Component({
  selector: 'app-artwork-variants-manager',
  standalone: true,
  imports: [TranslocoPipe, LucideAngularModule, UiButtonComponent, UiCheckboxComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './artwork-variants-manager.component.html',
  styleUrl: './artwork-variants-manager.component.css',
})
export class ArtworkVariantsManagerComponent {
  readonly variants = input.required<readonly ArtworkVariantDraft[]>();
  readonly framingMode = input<FramingModeValue>(FramingMode.Unframed);
  readonly disabled = input(false);

  readonly variantsChange = output<readonly ArtworkVariantDraft[]>();

  protected readonly PlusIcon = Plus;
  protected readonly MinusIcon = Minus;
  protected readonly TrashIcon = Trash2;

  protected readonly framingAllowed = computed(() => this.framingMode() !== FramingMode.Unframed);

  protected addVariant(): void {
    const next = [...this.variants(), createEmptyVariantDraft()];
    this.variantsChange.emit(next);
  }

  protected removeVariant(localKey: string): void {
    this.variantsChange.emit(this.variants().filter((v) => v.localKey !== localKey));
  }

  protected updateField<K extends keyof ArtworkVariantInput>(
    localKey: string,
    field: K,
    value: ArtworkVariantInput[K],
  ): void {
    const next = this.variants().map((v) =>
      v.localKey === localKey ? { ...v, [field]: value } : v,
    );
    this.variantsChange.emit(next);
  }

  protected onTextChange(localKey: string, field: 'labelEn' | 'labelAr', event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.updateField(localKey, field, value);
  }

  protected onNumberChange(
    localKey: string,
    field: 'widthCm' | 'heightCm' | 'price' | 'framingSurcharge' | 'stock',
    event: Event,
  ): void {
    const raw = (event.target as HTMLInputElement).value;
    const parsed = field === 'stock' ? Math.floor(Number(raw)) : Number(raw);
    const safe = Number.isFinite(parsed) ? parsed : 0;
    this.updateField(localKey, field, field === 'stock' ? Math.max(0, safe) : safe);
  }

  protected adjustStock(localKey: string, currentStock: number, delta: number): void {
    const nextStock = Math.max(0, Math.floor(currentStock) + delta);
    this.updateField(localKey, 'stock', nextStock);
  }
}
