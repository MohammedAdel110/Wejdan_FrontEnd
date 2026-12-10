import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';

/**
 * SSR-safe reference-counted body scroll lock for modals and side drawers.
 */
@Injectable({ providedIn: 'root' })
export class ScrollLockService {
  private readonly document = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private lockCount = 0;
  private previousOverflow = '';

  lock(): void {
    if (!this.isBrowser) {
      return;
    }

    if (this.lockCount === 0 && this.document.body) {
      this.previousOverflow = this.document.body.style.overflow;
      this.document.body.style.overflow = 'hidden';
    }
    this.lockCount += 1;
  }

  unlock(): void {
    if (!this.isBrowser || this.lockCount === 0) {
      return;
    }

    this.lockCount -= 1;
    if (this.lockCount === 0 && this.document.body) {
      this.document.body.style.overflow = this.previousOverflow;
    }
  }
}
