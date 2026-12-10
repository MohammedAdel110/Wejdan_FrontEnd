import { InjectionToken, Signal } from '@angular/core';

export interface UiFieldContext {
  readonly controlId: Signal<string>;
  readonly describedBy: Signal<string | null>;
  readonly invalid: Signal<boolean>;
  readonly required: Signal<boolean>;
}

export const UI_FIELD_CONTEXT = new InjectionToken<UiFieldContext>('UI_FIELD_CONTEXT');
