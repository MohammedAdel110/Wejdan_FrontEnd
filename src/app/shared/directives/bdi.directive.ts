import { Directive } from '@angular/core';

/**
 * Isolates LTR values (Egyptian phone numbers, order codes, invoice IDs) inside
 * both LTR and RTL prose using `<bdi>` semantics (SRS 7.2).
 */
@Directive({
  selector: '[appBdi]',
  standalone: true,
  host: {
    dir: 'ltr',
    style: 'unicode-bidi: isolate; font-variant-numeric: tabular-nums;',
  },
})
export class BdiDirective {}
