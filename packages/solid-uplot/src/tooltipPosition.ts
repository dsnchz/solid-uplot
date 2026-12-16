import { type Accessor, createSignal, onCleanup } from "solid-js";
import type uPlot from "uplot";

import type { CursorData } from "./utils/getCursorData.ts";

/**
 * Defines the preferred placement of the tooltip relative to the cursor position.
 */
export type TooltipCursorPlacement = "top-left" | "top-right" | "bottom-left" | "bottom-right";

/** A tooltip's position, in the coordinates its `position` style uses. */
export type TooltipPosition = { left: number; top: number };

type Size = { readonly width: number; readonly height: number };

/**
 * An element's border-box size as a signal, kept current by a ResizeObserver (0×0 until the
 * first measurement, which lands after layout and before paint). Call inside the owner that
 * renders the element; pass `ref` to it.
 * @internal
 */
export const createElementSize = (): readonly [Accessor<Size>, (el: HTMLElement) => void] => {
  const [size, setSize] = createSignal<Size>(
    { width: 0, height: 0 },
    { equals: (a, b) => a.width === b.width && a.height === b.height },
  );
  let observer: ResizeObserver | undefined;
  const ref = (el: HTMLElement) => {
    observer?.disconnect();
    observer = new ResizeObserver(() =>
      setSize({ width: el.offsetWidth, height: el.offsetHeight }),
    );
    observer.observe(el);
  };
  onCleanup(() => observer?.disconnect());
  return [size, ref];
};

const TOOLTIP_OFFSET_X = 8;
const TOOLTIP_OFFSET_Y = 8;

const getTooltipPosition = (
  placement: TooltipCursorPlacement,
  left: number,
  top: number,
  tooltipWidth: number,
  tooltipHeight: number,
  rootOffset: { left: number; top: number },
): { left: number; top: number } => {
  const baseX = placement.includes("left")
    ? left - tooltipWidth - TOOLTIP_OFFSET_X
    : left + TOOLTIP_OFFSET_X;
  const baseY = placement.includes("top")
    ? top - tooltipHeight - TOOLTIP_OFFSET_Y
    : top + TOOLTIP_OFFSET_Y;

  // Convert to viewport coordinates for overflow detection.
  // For fixed positioning: coordinates are already viewport-relative (rootOffset is {0,0}).
  // For absolute positioning: coordinates are container-relative,
  // so add the container's viewport offset to get viewport coordinates.
  const viewportX = baseX + rootOffset.left;
  const viewportY = baseY + rootOffset.top;

  const overflowsLeft = viewportX < 0;
  const overflowsRight = viewportX + tooltipWidth > window.innerWidth;
  const overflowsTop = viewportY < 0;
  const overflowsBottom = viewportY + tooltipHeight > window.innerHeight;

  let flipX = false;
  let flipY = false;

  if (placement.includes("left") && overflowsLeft) flipX = true;
  if (placement.includes("right") && overflowsRight) flipX = true;
  if (placement.includes("top") && overflowsTop) flipY = true;
  if (placement.includes("bottom") && overflowsBottom) flipY = true;

  // Adjust directions AFTER flips
  const finalX =
    flipX && placement.includes("left")
      ? left + TOOLTIP_OFFSET_X // was left-aligned, flip to right
      : flipX && placement.includes("right")
        ? left - tooltipWidth - TOOLTIP_OFFSET_X // was right-aligned, flip to left
        : baseX;

  const finalY =
    flipY && placement.includes("top")
      ? top + TOOLTIP_OFFSET_Y // was top-aligned, flip to bottom
      : flipY && placement.includes("bottom")
        ? top - tooltipHeight - TOOLTIP_OFFSET_Y // was bottom-aligned, flip to top
        : baseY;

  return {
    left: finalX,
    top: finalY,
  };
};

/**
 * Where a tooltip goes for the cursor: next to it at `placement`, flipped to stay in the
 * viewport. Shared by the `tooltip()` plugin and `<TooltipOverlay>` so the two place a tooltip
 * identically. The tooltip is rendered inside `u.root`; `fixed` positions it in viewport
 * coordinates instead (inside a dialog or another fixed context).
 * @internal
 */
export const tooltipPosition = (
  u: uPlot,
  cursor: CursorData,
  tooltipSize: Size,
  placement: TooltipCursorPlacement,
  fixed: boolean,
  onPositionCalculated?: (
    position: TooltipPosition,
    placement: TooltipCursorPlacement,
  ) => TooltipPosition,
): TooltipPosition => {
  const overRect = u.over.getBoundingClientRect();
  const rootRect = u.root.getBoundingClientRect();
  // Measured by a ResizeObserver, not read here: a read here would run before the first
  // measurement (placing a new tooltip as if it had no size) and force layout on every move.
  const tooltipWidth = tooltipSize.width;
  const tooltipHeight = tooltipSize.height;

  // Calculate cursor position in viewport coordinates
  const cursorViewportLeft = overRect.left + cursor.position.left;
  const cursorViewportTop = overRect.top + cursor.position.top;

  // For fixed positioning: use viewport coordinates directly
  // For absolute positioning: convert to container-relative coordinates
  // (the tooltip is rendered inside u.root, whose parent has position: relative)
  const positionedLeft = fixed ? cursorViewportLeft : cursorViewportLeft - rootRect.left;
  const positionedTop = fixed ? cursorViewportTop : cursorViewportTop - rootRect.top;

  // rootOffset is used by getTooltipPosition to convert back to viewport
  // coordinates for edge-detection / overflow flipping.
  // For fixed: already viewport-relative, so offset is {0, 0}.
  // For absolute: add rootRect origin to get back to viewport coords.
  const rootOffset = fixed ? { left: 0, top: 0 } : { left: rootRect.left, top: rootRect.top };

  const calculatedPosition = getTooltipPosition(
    placement,
    positionedLeft,
    positionedTop,
    tooltipWidth,
    tooltipHeight,
    rootOffset,
  );

  // Allow user to override or modify the calculated position
  return onPositionCalculated
    ? onPositionCalculated(calculatedPosition, placement)
    : calculatedPosition;
};
