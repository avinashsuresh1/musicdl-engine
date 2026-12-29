export const MOBILE_BREAKPOINT_PX = 768;
export const COMPACT_BREAKPOINT_PX = 640;
export const SHORT_VIEWPORT_HEIGHT_PX = 512;

export interface VisualizerMetrics {
  zoomX: number;
  laneHeight: number;
}

export function isMobileViewport(width: number): boolean {
  return width <= MOBILE_BREAKPOINT_PX;
}

export function isCompactViewport(width: number): boolean {
  return width <= COMPACT_BREAKPOINT_PX;
}

export function getVisualizerMetrics(viewportWidth: number): VisualizerMetrics {
  if (isCompactViewport(viewportWidth)) {
    return { zoomX: 28, laneHeight: 38 };
  }
  return { zoomX: 40, laneHeight: 45 };
}

export function clampBottomPanelHeight(
  rectBottom: number,
  clientY: number,
  viewportHeight: number
): number {
  const isShort = viewportHeight <= SHORT_VIEWPORT_HEIGHT_PX;
  const minHeight = isShort ? 72 : 96;
  const maxHeight = viewportHeight * (isShort ? 0.55 : 0.6);
  return Math.max(minHeight, Math.min(rectBottom - clientY, Math.max(minHeight, maxHeight)));
}

export function shouldAutoCloseSidebarOnSelect(viewportWidth: number): boolean {
  return isMobileViewport(viewportWidth);
}
