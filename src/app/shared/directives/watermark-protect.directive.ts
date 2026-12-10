import { Directive } from '@angular/core';

/**
 * Blocks right-click context menu and drag-saving on gallery artwork images (SRS 7.4).
 * Never flips images in RTL.
 */
@Directive({
  selector: '[appWatermarkProtect]',
  standalone: true,
  host: {
    draggable: 'false',
    class: 'no-rtl-flip',
    style: '-webkit-user-drag: none; user-select: none;',
    '(contextmenu)': '$event.preventDefault()',
    '(dragstart)': '$event.preventDefault()',
  },
})
export class WatermarkProtectDirective {}
