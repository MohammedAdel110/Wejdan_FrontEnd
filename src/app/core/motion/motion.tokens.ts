/**
 * Wejdan Gallery Motion Grammar
 * Quiet museum choreography: slow architectural deceleration, subtle distances,
 * GPU-composited properties only (transform, opacity, clip-path).
 */
export const GALLERY_MOTION = {
  ease: {
    editorial: 'power3.out',
    curtain: 'expo.out',
    silk: 'power2.out',
  },
  duration: {
    fast: 0.48,
    base: 0.92,
    editorial: 1.15,
    curtain: 1.3,
    line: 1.1,
  },
  distance: {
    subtle: 16,
    editorial: 26,
  },
  scrollTrigger: {
    start: 'top 86%',
  },
} as const;

export type RevealVariant = 'fade-up' | 'fade' | 'curtain' | 'line';
