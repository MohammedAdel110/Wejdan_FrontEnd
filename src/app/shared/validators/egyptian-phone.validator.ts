import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/**
 * SRS BR-01 & Gallery.Domain.ValueObjects.EgyptianPhone:
 * - Strict 11-digit Egyptian mobile number: ^01[0125][0-9]{8}$
 * - Converts Arabic-Indic (٠-٩) and Extended Arabic-Indic (۰-۹) digits to Western (0-9)
 * - Rejects whitespace (PHONE_CONTAINS_SPACES)
 * - Rejects +20 / 0020 country code prefix (PHONE_COUNTRY_CODE_NOT_ALLOWED)
 * - Rejects any other invalid format (PHONE_INVALID_FORMAT)
 */
export const EGYPTIAN_PHONE_REGEX = /^01[0125][0-9]{8}$/;

export type EgyptianPhoneErrorCode =
  | 'PHONE_REQUIRED'
  | 'PHONE_CONTAINS_SPACES'
  | 'PHONE_COUNTRY_CODE_NOT_ALLOWED'
  | 'PHONE_INVALID_FORMAT';

export interface EgyptianPhoneValidationResult {
  valid: boolean;
  normalized: string;
  errorCode: EgyptianPhoneErrorCode | null;
}

/**
 * Converts Arabic-Indic (U+0660–U+0669) and Extended Arabic-Indic (U+06F0–U+06F9)
 * numerals into ASCII Western digits (0–9). Mirrors backend EgyptianPhone.cs.
 */
export function convertArabicDigitsToWestern(input: string): string {
  let result = '';
  for (const ch of input) {
    const code = ch.charCodeAt(0);
    if (code >= 0x0660 && code <= 0x0669) {
      result += String.fromCharCode(0x30 + (code - 0x0660));
    } else if (code >= 0x06f0 && code <= 0x06f9) {
      result += String.fromCharCode(0x30 + (code - 0x06f0));
    } else {
      result += ch;
    }
  }
  return result;
}

export function validateEgyptianPhone(
  rawValue: string | null | undefined,
): EgyptianPhoneValidationResult {
  if (!rawValue) {
    return { valid: false, normalized: '', errorCode: 'PHONE_REQUIRED' };
  }

  if (/\s/.test(rawValue)) {
    return {
      valid: false,
      normalized: convertArabicDigitsToWestern(rawValue),
      errorCode: 'PHONE_CONTAINS_SPACES',
    };
  }

  const normalized = convertArabicDigitsToWestern(rawValue);

  if (normalized.startsWith('+20') || normalized.startsWith('0020')) {
    return {
      valid: false,
      normalized,
      errorCode: 'PHONE_COUNTRY_CODE_NOT_ALLOWED',
    };
  }

  if (!EGYPTIAN_PHONE_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      errorCode: 'PHONE_INVALID_FORMAT',
    };
  }

  return { valid: true, normalized, errorCode: null };
}

export function isValidEgyptianPhone(rawValue: string | null | undefined): boolean {
  return validateEgyptianPhone(rawValue).valid;
}

/**
 * Angular Reactive Forms ValidatorFn for Egyptian mobile numbers (BR-01).
 * Empty values pass through so `Validators.required` remains orthogonal.
 */
export function egyptianPhoneValidator(): ValidatorFn {
  return (control: AbstractControl<string | null | undefined>): ValidationErrors | null => {
    const raw = control.value;
    if (raw === null || raw === undefined || raw === '') {
      return null;
    }

    const result = validateEgyptianPhone(raw);
    if (result.valid) {
      return null;
    }

    return {
      egyptianPhone: {
        code: result.errorCode,
        value: raw,
      },
    };
  };
}
