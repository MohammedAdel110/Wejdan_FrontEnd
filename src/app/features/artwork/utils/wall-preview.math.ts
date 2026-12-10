/**
 * Exact-scale SVG Wall Preview geometry calculator (SRS FR-STORE-07 & Section 7.6).
 * All coordinates are expressed in real-world centimetres (cm) mapped 1:1 to SVG `viewBox` units.
 */

export const DEFAULT_WALL_WIDTH_CM = 350;
export const DEFAULT_WALL_HEIGHT_CM = 270;
export const SOFA_WIDTH_CM = 220;
export const SOFA_HEIGHT_CM = 85;
export const FRAME_BORDER_CM = 5;
export const PAINTING_CLEARANCE_ABOVE_SOFA_CM = 20;
export const FLOOR_BAND_CM = 20;
export const MIN_WALL_SIDE_MARGIN_CM = 28;
export const MIN_WALL_TOP_MARGIN_CM = 24;

export interface CmRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface WallPreviewLayout {
  readonly wallWidthCm: number;
  readonly wallHeightCm: number;
  readonly floorBandCm: number;
  readonly viewBoxWidth: number;
  readonly viewBoxHeight: number;
  readonly viewBox: string;
  readonly isWallEnlarged: boolean;
  readonly isFramed: boolean;
  readonly frameBorderCm: number;
  readonly artworkWidthCm: number;
  readonly artworkHeightCm: number;
  readonly outerWidthCm: number;
  readonly outerHeightCm: number;
  readonly clearanceAboveSofaCm: number;
  readonly floorY: number;
  readonly sofa: CmRect;
  readonly outerFrame: CmRect;
  readonly canvas: CmRect;
}

/**
 * Computes exact centimetre geometry for an artwork mounted above a 220 × 85 cm sofa
 * on a 350 × 270 cm wall. Enlarges the wall proportionally if the painting (including
 * optional 5 cm frame per side) exceeds safe margins, while keeping the sofa strictly
 * at 220 × 85 cm true scale.
 */
export function computeWallPreviewLayout(
  rawWidthCm: number,
  rawHeightCm: number,
  isFramed: boolean,
): WallPreviewLayout {
  const artworkWidthCm = sanitizePositiveCm(rawWidthCm, 60);
  const artworkHeightCm = sanitizePositiveCm(rawHeightCm, 80);
  const frameBorderCm = isFramed ? FRAME_BORDER_CM : 0;

  const outerWidthCm = roundCm(artworkWidthCm + frameBorderCm * 2);
  const outerHeightCm = roundCm(artworkHeightCm + frameBorderCm * 2);

  const minRequiredWallWidth = outerWidthCm + MIN_WALL_SIDE_MARGIN_CM * 2;
  const minRequiredWallHeight =
    SOFA_HEIGHT_CM + PAINTING_CLEARANCE_ABOVE_SOFA_CM + outerHeightCm + MIN_WALL_TOP_MARGIN_CM;

  const widthScale = Math.max(1, minRequiredWallWidth / DEFAULT_WALL_WIDTH_CM);
  const heightScale = Math.max(1, minRequiredWallHeight / DEFAULT_WALL_HEIGHT_CM);
  const scale = Math.max(widthScale, heightScale);
  const isWallEnlarged = scale > 1;

  const wallWidthCm = isWallEnlarged
    ? Math.ceil(DEFAULT_WALL_WIDTH_CM * scale)
    : DEFAULT_WALL_WIDTH_CM;
  const wallHeightCm = isWallEnlarged
    ? Math.ceil(DEFAULT_WALL_HEIGHT_CM * scale)
    : DEFAULT_WALL_HEIGHT_CM;

  const floorY = wallHeightCm;
  const viewBoxWidth = wallWidthCm;
  const viewBoxHeight = wallHeightCm + FLOOR_BAND_CM;

  const sofa: CmRect = {
    x: roundCm((wallWidthCm - SOFA_WIDTH_CM) / 2),
    y: roundCm(floorY - SOFA_HEIGHT_CM),
    width: SOFA_WIDTH_CM,
    height: SOFA_HEIGHT_CM,
  };

  const outerFrame: CmRect = {
    x: roundCm((wallWidthCm - outerWidthCm) / 2),
    y: roundCm(sofa.y - PAINTING_CLEARANCE_ABOVE_SOFA_CM - outerHeightCm),
    width: outerWidthCm,
    height: outerHeightCm,
  };

  const canvas: CmRect = {
    x: roundCm(outerFrame.x + frameBorderCm),
    y: roundCm(outerFrame.y + frameBorderCm),
    width: artworkWidthCm,
    height: artworkHeightCm,
  };

  return {
    wallWidthCm,
    wallHeightCm,
    floorBandCm: FLOOR_BAND_CM,
    viewBoxWidth,
    viewBoxHeight,
    viewBox: `0 0 ${viewBoxWidth} ${viewBoxHeight}`,
    isWallEnlarged,
    isFramed,
    frameBorderCm,
    artworkWidthCm,
    artworkHeightCm,
    outerWidthCm,
    outerHeightCm,
    clearanceAboveSofaCm: PAINTING_CLEARANCE_ABOVE_SOFA_CM,
    floorY,
    sofa,
    outerFrame,
    canvas,
  };
}

export function formatCmValue(value: number): string {
  if (!Number.isFinite(value)) {
    return '0';
  }
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '');
}

function sanitizePositiveCm(value: number, fallback: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  return roundCm(value);
}

function roundCm(value: number): number {
  return Math.round(value * 100) / 100;
}
