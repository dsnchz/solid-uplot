import type { JSX } from "@solidjs/web";

/**
 * Simple legend placement options - only top corners to avoid axis conflicts
 */
export type LegendPlacement = "top-left" | "top-right";

/**
 * The legend container's style, shared by the `legend()` plugin and `<LegendOverlay>` so the two place
 * and size a legend identically.
 * @internal
 */
export const legendContainerStyle = (
  placement: LegendPlacement,
  offset: number,
  zIndex: number | undefined,
  style: JSX.CSSProperties | undefined,
): JSX.CSSProperties => ({
  position: "absolute",
  [placement === "top-left" ? "left" : "right"]: `${offset}px`,
  top: `${offset}px`,
  // Percentages resolve against the legend's positioned parent, which covers the plotting area
  // and is sized by uPlot on every resize: the limits follow the plot without measuring it.
  "max-width": `calc(100% - ${offset * 2}px)`,
  "max-height": `calc(100% - ${offset * 2}px)`,
  "z-index": zIndex,
  "pointer-events": "none",
  overflow: "auto",
  ...style,
});
