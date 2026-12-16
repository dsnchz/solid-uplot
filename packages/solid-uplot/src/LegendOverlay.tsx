import type { JSX } from "@solidjs/web";
import { merge } from "solid-js";

import { Overlay, useUplot } from "./chart.tsx";
import { legendContainerStyle, type LegendPlacement } from "./legendStyle.ts";

export type LegendOverlayProps = {
  /** Corner of the plotting area. @default "top-left" */
  readonly placement?: LegendPlacement;
  /** Distance from the plotting area's edges, in CSS pixels. @default 8 */
  readonly pxOffset?: number;
  /** id of the legend container. @default `${chartId}-legend`, from the chart's `id` */
  readonly id?: string;
  /** Class for the legend container. */
  readonly class?: string;
  /** Styles for the legend container, merged over its placement styles. */
  readonly style?: JSX.CSSProperties;
  /** z-index of the legend container. @default 10 */
  readonly zIndex?: number;
  /** The legend content. Read the chart with `useUplot()`. */
  readonly children: JSX.Element;
};

/**
 * A legend in a corner of the chart's plotting area. Use inside `<SolidUplot>`; the content is
 * yours and reads the chart with `useUplot()`.
 *
 * It is a child, not a plugin: showing or hiding it (`<Show>`) leaves the chart alone, and the
 * content reaches app context and state like any other component. The container is placed and
 * sized like the `legend()` plugin's: it stays within the plotting area on every resize, scrolls
 * when its content is larger, and ignores the pointer (give interactive items
 * `pointer-events: auto`).
 *
 * ```tsx
 * <SolidUplot data={data} series={series}>
 *   <LegendOverlay placement="top-right">
 *     <MyLegend />
 *   </LegendOverlay>
 * </SolidUplot>
 * ```
 */
export const LegendOverlay = (props: LegendOverlayProps): JSX.Element => {
  const { u } = useUplot();
  const options = merge(
    { placement: "top-left" as LegendPlacement, pxOffset: 8, zIndex: 10 },
    props,
  );

  return (
    <Overlay>
      <div
        id={options.id ?? `${u().root.id}-legend`}
        class={options.class}
        role="group"
        aria-label="Chart legend"
        style={legendContainerStyle(
          options.placement,
          options.pxOffset,
          options.zIndex,
          options.style,
        )}
      >
        {props.children}
      </div>
    </Overlay>
  );
};

/**
 * @deprecated Renamed to `<LegendOverlay>` (same component, same props), to match `<Overlay>` and
 * `<LoadingOverlay>` and to tell it apart from the deprecated `legend()` plugin. Removed in 2.0.
 */
export const Legend = LegendOverlay;

/** @deprecated Renamed to `LegendOverlayProps`. Removed in 2.0. */
export type LegendComponentProps = LegendOverlayProps;
