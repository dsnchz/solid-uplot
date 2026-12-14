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
