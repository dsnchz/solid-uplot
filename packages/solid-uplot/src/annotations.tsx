import type { JSX } from "@solidjs/web";

import { Overlay } from "./chart.tsx";

type LineProps = {
  /** Line color. @default "currentColor" */
  readonly stroke?: string;
  /** Line thickness in CSS pixels. @default 1 */
  readonly width?: number;
  /** Draw a dashed line. @default false */
  readonly dashed?: boolean;
  /** `"over"` (default) draws above the series, `"under"` behind them. */
  readonly layer?: "over" | "under";
  /** Class for the line element. */
  readonly class?: string;
  /** Styles for the line element, merged over its positioning styles. */
  readonly style?: JSX.CSSProperties;
  /** Content placed on the line, such as a label. Position it relative to the line. */
  readonly children?: JSX.Element;
};

export type HLineProps = LineProps & {
  /** The value the line marks, on the `scale` y scale. */
  readonly y: number;
  /** The y scale `y` is on. @default "y" */
  readonly scale?: string;
};

export type VLineProps = LineProps & {
  /** The value the line marks, on the x scale. */
  readonly x: number;
};

const border = (width = 1, dashed = false, stroke = "currentColor") =>
  `${width}px ${dashed ? "dashed" : "solid"} ${stroke}`;

/**
 * A horizontal line across the plotting area at a y value. It follows zoom and resize, and is
 * clipped when the value is out of view. Use inside `<SolidUplot>`.
 *
 * ```tsx
 * <HLine y={300} stroke="#f59e0b" dashed>
 *   <span style={{ position: "absolute", right: "4px", bottom: "2px" }}>SLO 300 ms</span>
 * </HLine>
 * ```
 */
export const HLine = (props: HLineProps): JSX.Element => (
  <Overlay layer={props.layer}>
    {(pos) => (
      <div
        class={props.class}
        data-hline=""
        style={{
          position: "absolute",
          left: "0",
          width: "100%",
          height: "0",
          top: `${pos.y(props.y, props.scale)}px`,
          // Centre the line's thickness on the value.
          "margin-top": `${-(props.width ?? 1) / 2}px`,
          "border-top": border(props.width, props.dashed, props.stroke),
          ...props.style,
        }}
      >
        {props.children}
      </div>
    )}
  </Overlay>
);

/**
 * A vertical line across the plotting area at an x value. It follows zoom and resize, and is
 * clipped when the value is out of view. Use inside `<SolidUplot>`.
 *
 * ```tsx
 * <VLine x={deploy.time} stroke="#7c3aed">
 *   <span style={{ position: "absolute", left: "4px", top: "2px" }}>{deploy.title}</span>
 * </VLine>
 * ```
 */
export const VLine = (props: VLineProps): JSX.Element => (
  <Overlay layer={props.layer}>
    {(pos) => (
      <div
        class={props.class}
        data-vline=""
        style={{
          position: "absolute",
          top: "0",
          height: "100%",
          width: "0",
          left: `${pos.x(props.x)}px`,
          "margin-left": `${-(props.width ?? 1) / 2}px`,
          "border-left": border(props.width, props.dashed, props.stroke),
          ...props.style,
        }}
      >
        {props.children}
      </div>
    )}
  </Overlay>
);

export type BandProps = {
  /** Start of the x range. Leave out both x bounds for a band across the full width. */
  readonly x1?: number;
  /** End of the x range (either order). */
  readonly x2?: number;
  /** Start of the y range. Leave out both y bounds for a band across the full height. */
  readonly y1?: number;
  /** End of the y range (either order). */
  readonly y2?: number;
  /** The y scale `y1`/`y2` are on. @default "y" */
  readonly scale?: string;
  /** Fill color. @default "rgba(128, 128, 128, 0.15)" */
  readonly fill?: string;
  /** `"under"` (default) draws behind the series, `"over"` above them. */
  readonly layer?: "over" | "under";
  /** Class for the band element. */
  readonly class?: string;
  /** Styles for the band element, merged over its positioning styles. */
  readonly style?: JSX.CSSProperties;
  /** Content placed in the band, such as a label. Position it relative to the band. */
  readonly children?: JSX.Element;
};

/** Pixel start and size of a value range; the full extent when the range is left out. */
const span = (
  a: number | undefined,
  b: number | undefined,
  toPx: (value: number, scaleKey?: string) => number,
  scaleKey?: string,
) => {
  if (a == null || b == null) return { start: "0", size: "100%" };
  const pa = toPx(a, scaleKey);
  const pb = toPx(b, scaleKey);
  return { start: `${Math.min(pa, pb)}px`, size: `${Math.abs(pa - pb)}px` };
};

/**
 * A shaded region of the plotting area: an x range (full height), a y range (full width), or
 * both (a rectangle). It follows zoom and resize and is clipped to the plotting area. Drawn
 * behind the series by default. Use inside `<SolidUplot>`.
 *
 * ```tsx
 * <Band x1={incident.start} x2={incident.end} fill="rgba(239, 68, 68, 0.15)">
 *   <span style={{ position: "absolute", top: "4px", left: "4px" }}>{incident.title}</span>
 * </Band>
 * ```
 */
export const Band = (props: BandProps): JSX.Element => (
  <Overlay layer={props.layer ?? "under"}>
    {(pos) => {
      const x = () => span(props.x1, props.x2, pos.x);
      const y = () => span(props.y1, props.y2, pos.y, props.scale);
      return (
        <div
          class={props.class}
          data-band=""
          style={{
            position: "absolute",
            left: x().start,
            width: x().size,
            top: y().start,
            height: y().size,
            background: props.fill ?? "rgba(128, 128, 128, 0.15)",
            ...props.style,
          }}
        >
          {props.children}
        </div>
      );
    }}
  </Overlay>
);

export type MarkerProps = {
  /** The point's value on the x scale. */
  readonly x: number;
  /** The point's value on the `scale` y scale. */
  readonly y: number;
  /** The y scale `y` is on. @default "y" */
  readonly scale?: string;
  /** `"over"` (default) draws above the series, `"under"` behind them. */
  readonly layer?: "over" | "under";
  /** Class for the marker element. */
  readonly class?: string;
  /** Styles for the marker element, merged over its positioning styles. */
  readonly style?: JSX.CSSProperties;
  /** The marker's content, centred on the point. */
  readonly children: JSX.Element;
};

/**
 * Content centred on a data point. It follows zoom and resize and is clipped to the plotting
 * area. Use inside `<SolidUplot>`.
 *
 * ```tsx
 * <Marker x={peak.time} y={peak.value}>
 *   <span class="badge">peak</span>
 * </Marker>
 * ```
 */
export const Marker = (props: MarkerProps): JSX.Element => (
  <Overlay layer={props.layer}>
    {(pos) => (
      <div
        class={props.class}
        data-marker=""
        style={{
          position: "absolute",
          left: `${pos.x(props.x)}px`,
          top: `${pos.y(props.y, props.scale)}px`,
          transform: "translate(-50%, -50%)",
          ...props.style,
        }}
      >
        {props.children}
      </div>
    )}
  </Overlay>
);
