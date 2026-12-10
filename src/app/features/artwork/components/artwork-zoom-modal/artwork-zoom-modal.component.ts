import { A11yModule } from '@angular/cdk/a11y';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  ChevronLeft,
  ChevronRight,
  LucideAngularModule,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-angular';
import { PublicArtworkMediaDto } from '../../../../core/api';
import { BdiDirective, WatermarkProtectDirective } from '../../../../shared/directives';
import { ScrollLockService } from '../../../../shared/ui';

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 4;
export const ZOOM_STEP = 0.5;
export const ZOOM_DOUBLE_TAP = 2.5;
const KEYBOARD_PAN_STEP_PX = 56;
const DOUBLE_TAP_WINDOW_MS = 320;
const DOUBLE_TAP_MAX_DIST_PX = 32;

export interface PanOffset {
  readonly x: number;
  readonly y: number;
}

export function clampZoomLevel(value: number): number {
  if (!Number.isFinite(value)) {
    return ZOOM_MIN;
  }
  const clamped = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, value));
  return Math.round(clamped * 100) / 100;
}

export function clampPanOffset(
  x: number,
  y: number,
  zoom: number,
  stageWidth: number,
  stageHeight: number,
  baseWidth: number,
  baseHeight: number,
): PanOffset {
  if (zoom <= ZOOM_MIN) {
    return { x: 0, y: 0 };
  }

  const effectiveBaseW = baseWidth > 0 ? baseWidth : stageWidth;
  const effectiveBaseH = baseHeight > 0 ? baseHeight : stageHeight;

  const maxX = Math.max(0, (effectiveBaseW * zoom - stageWidth) / 2);
  const maxY = Math.max(0, (effectiveBaseH * zoom - stageHeight) / 2);

  return {
    x: Math.round(Math.min(maxX, Math.max(-maxX, x)) * 100) / 100,
    y: Math.round(Math.min(maxY, Math.max(-maxY, y)) * 100) / 100,
  };
}

@Component({
  selector: 'app-artwork-zoom-modal',
  standalone: true,
  imports: [
    A11yModule,
    TranslocoPipe,
    LucideAngularModule,
    BdiDirective,
    WatermarkProtectDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown)': 'onDocumentKeydown($event)',
  },
  templateUrl: './artwork-zoom-modal.component.html',
  styleUrl: './artwork-zoom-modal.component.css',
})
export class ArtworkZoomModalComponent {
  private readonly document = inject(DOCUMENT);
  private readonly scrollLock = inject(ScrollLockService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly open = input(false);
  readonly title = input.required<string>();
  readonly media = input<readonly PublicArtworkMediaDto[]>([]);
  readonly activeIndex = input(0);

  readonly closed = output<void>();
  readonly indexChange = output<number>();

  private readonly stageRef = viewChild<ElementRef<HTMLElement>>('zoomStage');
  private readonly imageRef = viewChild<ElementRef<HTMLImageElement>>('zoomImg');

  protected readonly ZoomInIcon = ZoomIn;
  protected readonly ZoomOutIcon = ZoomOut;
  protected readonly ResetIcon = RotateCcw;
  protected readonly CloseIcon = X;
  protected readonly PrevIcon = ChevronLeft;
  protected readonly NextIcon = ChevronRight;

  readonly zoom = signal(ZOOM_MIN);
  readonly panX = signal(0);
  readonly panY = signal(0);
  readonly imageLoading = signal(false);
  readonly imageError = signal(false);
  readonly isDragging = signal(false);

  private isScrollLocked = false;
  private previouslyFocused: HTMLElement | null = null;
  private activePointers = new Map<number, { x: number; y: number }>();
  private dragStartPointer: { x: number; y: number } | null = null;
  private dragStartPan: PanOffset = { x: 0, y: 0 };
  private pinchStartDist = 0;
  private pinchStartZoom = ZOOM_MIN;
  private lastTapTime = 0;
  private lastTapPos: { x: number; y: number } | null = null;

  protected readonly activeMedia = computed<PublicArtworkMediaDto | null>(() => {
    const items = this.media();
    if (items.length === 0) {
      return null;
    }
    const idx = Math.min(Math.max(0, this.activeIndex()), items.length - 1);
    return items[idx] ?? items[0] ?? null;
  });

  /**
   * Strictly lazy-loaded: returns `null` when closed so the 2400px `zoomUrl`
   * derivative is NEVER requested on initial artwork page load.
   */
  protected readonly zoomImageSrc = computed(() => {
    if (!this.open()) {
      return null;
    }
    const item = this.activeMedia();
    if (!item) {
      return null;
    }
    const candidate = item.zoomUrl || item.detailUrl || item.cardUrl;
    return candidate && candidate.trim().length > 0 ? candidate.trim() : null;
  });

  protected readonly zoomPercentage = computed(() => Math.round(this.zoom() * 100));
  protected readonly canZoomIn = computed(() => this.zoom() < ZOOM_MAX);
  protected readonly canZoomOut = computed(() => this.zoom() > ZOOM_MIN);
  protected readonly canPan = computed(() => this.zoom() > ZOOM_MIN);

  protected readonly imageTransform = computed(
    () => `translate3d(${this.panX()}px, ${this.panY()}px, 0) scale(${this.zoom()})`,
  );

  constructor() {
    // Manage scroll lock, focus capture/restoration, and reset on open/close
    effect(() => {
      const isOpen = this.open();
      if (isOpen) {
        if (this.isBrowser) {
          const active = this.document.activeElement;
          this.previouslyFocused = active instanceof HTMLElement ? active : null;
        }
        if (!this.isScrollLocked) {
          this.scrollLock.lock();
          this.isScrollLocked = true;
        }
        this.resetTransform();
      } else {
        this.releaseLockAndRestoreFocus();
      }
    });

    // Reset zoom and trigger loading indicator whenever active slide changes while open
    effect(() => {
      const src = this.zoomImageSrc();
      if (src) {
        this.resetTransform();
        this.imageError.set(false);
        this.imageLoading.set(true);
      } else {
        this.imageLoading.set(false);
      }
    });

    this.destroyRef.onDestroy(() => {
      this.releaseLockAndRestoreFocus(false);
    });
  }

  zoomIn(): void {
    this.setZoom(this.zoom() + ZOOM_STEP);
  }

  zoomOut(): void {
    this.setZoom(this.zoom() - ZOOM_STEP);
  }

  resetZoom(): void {
    this.resetTransform();
  }

  setZoom(nextZoom: number): void {
    const clamped = clampZoomLevel(nextZoom);
    this.zoom.set(clamped);
    this.applyClampedPan(this.panX(), this.panY(), clamped);
  }

  panBy(deltaX: number, deltaY: number): void {
    if (this.zoom() <= ZOOM_MIN) {
      return;
    }
    this.applyClampedPan(this.panX() + deltaX, this.panY() + deltaY, this.zoom());
  }

  close(): void {
    this.closed.emit();
  }

  stepSlide(delta: number): void {
    const count = this.media().length;
    if (count <= 1) {
      return;
    }
    const next = (this.activeIndex() + delta + count) % count;
    this.resetTransform();
    this.indexChange.emit(next);
  }

  protected onImageLoad(): void {
    this.imageLoading.set(false);
    this.imageError.set(false);
  }

  protected onImageError(): void {
    this.imageLoading.set(false);
    this.imageError.set(true);
  }

  protected onWheel(event: WheelEvent): void {
    if (!this.open()) {
      return;
    }
    event.preventDefault();
    const delta = event.deltaY < 0 ? 0.35 : -0.35;
    this.setZoom(this.zoom() + delta);
  }

  protected onPointerDown(event: PointerEvent): void {
    if (!this.open() || event.button === 2) {
      return;
    }

    const stage = this.stageRef()?.nativeElement;
    if (stage && typeof stage.setPointerCapture === 'function') {
      try {
        stage.setPointerCapture(event.pointerId);
      } catch {
        // Ignore synthetic pointer events in tests
      }
    }

    this.activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (this.activePointers.size === 2) {
      // Begin two-finger pinch-to-zoom
      const pts = Array.from(this.activePointers.values());
      this.pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      this.pinchStartZoom = this.zoom();
      this.isDragging.set(false);
      this.dragStartPointer = null;
      return;
    }

    // Touch double-tap detection
    if (event.pointerType === 'touch' && this.activePointers.size === 1) {
      const now = Date.now();
      const prev = this.lastTapPos;
      if (
        prev &&
        now - this.lastTapTime <= DOUBLE_TAP_WINDOW_MS &&
        Math.hypot(event.clientX - prev.x, event.clientY - prev.y) <= DOUBLE_TAP_MAX_DIST_PX
      ) {
        this.lastTapTime = 0;
        this.lastTapPos = null;
        this.toggleDoubleTapZoom();
        return;
      }
      this.lastTapTime = now;
      this.lastTapPos = { x: event.clientX, y: event.clientY };
    }

    if (this.zoom() > ZOOM_MIN) {
      this.isDragging.set(true);
      this.dragStartPointer = { x: event.clientX, y: event.clientY };
      this.dragStartPan = { x: this.panX(), y: this.panY() };
    }
  }

  protected onPointerMove(event: PointerEvent): void {
    if (!this.activePointers.has(event.pointerId)) {
      return;
    }

    this.activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (this.activePointers.size === 2 && this.pinchStartDist > 0) {
      const pts = Array.from(this.activePointers.values());
      const currentDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const ratio = currentDist / this.pinchStartDist;
      this.setZoom(this.pinchStartZoom * ratio);
      return;
    }

    if (this.isDragging() && this.dragStartPointer && this.zoom() > ZOOM_MIN) {
      const dx = event.clientX - this.dragStartPointer.x;
      const dy = event.clientY - this.dragStartPointer.y;
      this.applyClampedPan(this.dragStartPan.x + dx, this.dragStartPan.y + dy, this.zoom());
    }
  }

  protected onPointerUp(event: PointerEvent): void {
    this.activePointers.delete(event.pointerId);

    const stage = this.stageRef()?.nativeElement;
    if (stage && typeof stage.releasePointerCapture === 'function') {
      try {
        if (stage.hasPointerCapture?.(event.pointerId)) {
          stage.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Ignore
      }
    }

    if (this.activePointers.size < 2) {
      this.pinchStartDist = 0;
    }
    if (this.activePointers.size === 0) {
      this.isDragging.set(false);
      this.dragStartPointer = null;
    }
  }

  protected onDoubleClick(): void {
    this.toggleDoubleTapZoom();
  }

  protected onDocumentKeydown(event: KeyboardEvent): void {
    if (!this.open()) {
      return;
    }

    switch (event.key) {
      case 'Escape':
        event.preventDefault();
        this.close();
        break;
      case '+':
      case '=':
        event.preventDefault();
        this.zoomIn();
        break;
      case '-':
      case '_':
        event.preventDefault();
        this.zoomOut();
        break;
      case '0':
        event.preventDefault();
        this.resetZoom();
        break;
      case 'ArrowLeft':
        event.preventDefault();
        if (this.zoom() > ZOOM_MIN) {
          this.panBy(KEYBOARD_PAN_STEP_PX, 0);
        } else if (this.media().length > 1) {
          this.stepSlide(-1);
        }
        break;
      case 'ArrowRight':
        event.preventDefault();
        if (this.zoom() > ZOOM_MIN) {
          this.panBy(-KEYBOARD_PAN_STEP_PX, 0);
        } else if (this.media().length > 1) {
          this.stepSlide(1);
        }
        break;
      case 'ArrowUp':
        if (this.zoom() > ZOOM_MIN) {
          event.preventDefault();
          this.panBy(0, KEYBOARD_PAN_STEP_PX);
        }
        break;
      case 'ArrowDown':
        if (this.zoom() > ZOOM_MIN) {
          event.preventDefault();
          this.panBy(0, -KEYBOARD_PAN_STEP_PX);
        }
        break;
      default:
        break;
    }
  }

  private toggleDoubleTapZoom(): void {
    if (this.zoom() > ZOOM_MIN + 0.05) {
      this.resetTransform();
    } else {
      this.setZoom(ZOOM_DOUBLE_TAP);
    }
  }

  private resetTransform(): void {
    this.zoom.set(ZOOM_MIN);
    this.panX.set(0);
    this.panY.set(0);
    this.isDragging.set(false);
    this.dragStartPointer = null;
    this.activePointers.clear();
  }

  private applyClampedPan(targetX: number, targetY: number, currentZoom: number): void {
    const stageEl = this.stageRef()?.nativeElement;
    const imgEl = this.imageRef()?.nativeElement;

    const stageWidth = stageEl?.clientWidth || 800;
    const stageHeight = stageEl?.clientHeight || 600;
    const baseWidth = imgEl?.offsetWidth || stageWidth;
    const baseHeight = imgEl?.offsetHeight || stageHeight;

    const clamped = clampPanOffset(
      targetX,
      targetY,
      currentZoom,
      stageWidth,
      stageHeight,
      baseWidth,
      baseHeight,
    );

    this.panX.set(clamped.x);
    this.panY.set(clamped.y);
  }

  private releaseLockAndRestoreFocus(restoreFocus = true): void {
    if (this.isScrollLocked) {
      this.scrollLock.unlock();
      this.isScrollLocked = false;
    }
    if (restoreFocus && this.isBrowser && this.previouslyFocused) {
      const target = this.previouslyFocused;
      this.previouslyFocused = null;
      queueMicrotask(() => target.focus());
    } else if (!restoreFocus) {
      this.previouslyFocused = null;
    }
  }
}
