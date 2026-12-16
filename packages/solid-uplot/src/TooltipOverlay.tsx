import { type JSX, Portal } from "@solidjs/web";
import { type Accessor, Loading, merge, Show, untrack } from "solid-js";

import { useUplot } from "./chart.tsx";
import {
  createElementSize,
  type TooltipCursorPlacement,
  type TooltipPosition,
  tooltipPosition,
} from "./tooltipPosition.ts";
import type { CursorData } from "./utils/getCursorData.ts";

export type TooltipOverlayProps = {
  /** Preferred corner of the tooltip relative to the cursor. @default "top-left" */
  readonly placement?: TooltipCursorPlacement;
  /**
   * Position the tooltip in viewport coordinates (`position: fixed`). Use it when the chart sits
   * in a fixed context such as a dialog, so the tooltip is not clipped. @default false
   */
  readonly fixed?: boolean;
  /** Adjusts or replaces the calculated position. */
  readonly onPositionCalculated?: (
    position: TooltipPosition,
    placement: TooltipCursorPlacement,
  ) => TooltipPosition;
  /** id of the tooltip element. @default `${chartId}-tooltip`, from the chart's `id` */
  readonly id?: string;
  /** Class for the tooltip element. */
  readonly class?: string;
  /** Styles for the tooltip element, merged over its positioning styles. */
  readonly style?: JSX.CSSProperties;
  /** z-index of the tooltip element. @default 20 */
  readonly zIndex?: number;
  /**
   * The tooltip content: a function that receives the cursor (its index, x value and position;
   * always defined while the tooltip shows), or plain JSX that reads the chart with
   * `useUplot()`. As with `<Show>`, a function child taking an argument receives the cursor.
   */
  readonly children: JSX.Element | ((cursor: Accessor<CursorData>) => JSX.Element);
};

/**
 * A tooltip that follows the cursor while it is over a data point. Use inside `<SolidUplot>`.
 *
 * It is a child, not a plugin: showing or hiding it (`<Show>`) leaves the chart alone, and the
 * content reaches app context and state like any other component. It is placed exactly like the
 * `tooltip()` plugin's: next to the cursor at `placement`, flipped to stay in the viewport, in
 * the chart's root (so it is not clipped to the plotting area), ignoring the pointer.
 *
 * ```tsx
 * <SolidUplot data={data} series={series}>
 *   <TooltipOverlay placement="top-right">
 *     {(cursor) => <MyTooltip idx={cursor().idx} />}
 *   </TooltipOverlay>
 * </SolidUplot>
 * ```
 */
export const TooltipOverlay = (props: TooltipOverlayProps): JSX.Element => {
  const { u, bus } = useUplot();
  const options = merge(
    { placement: "top-left" as TooltipCursorPlacement, fixed: false, zIndex: 20 },
    props,
  );
  // This chart's cursor data: defined while the cursor is over one of its data points.
  const cursor = () => bus.data.cursor.state[u().root.id];

  return (
    // Its own boundary: waiting for the chart never holds back sibling children.
    <Loading>
      <Portal mount={u().root}>
        <Show when={cursor()}>
          {(current) => {
            const [size, measure] = createElementSize();
            const position = () =>
              tooltipPosition(
                u(),
                current(),
                size(),
                options.placement,
                options.fixed,
                options.onPositionCalculated,
              );

            return (
              <div
                ref={measure}
                id={options.id ?? `${u().root.id}-tooltip`}
                class={options.class}
                role="tooltip"
                aria-label="Chart tooltip"
                style={{
                  position: options.fixed ? "fixed" : "absolute",
                  "z-index": options.zIndex,
                  "pointer-events": "none",
                  left: `${position().left}px`,
                  top: `${position().top}px`,
                  ...options.style,
                }}
              >
                {untrack(() => {
                  const children = props.children;
                  return typeof children === "function" && children.length > 0
                    ? (children as (cursor: Accessor<CursorData>) => JSX.Element)(current)
                    : (children as JSX.Element);
                })}
              </div>
            );
          }}
        </Show>
      </Portal>
    </Loading>
  );
};

/**
 * @deprecated Renamed to `<TooltipOverlay>` (same component, same props), to match `<Overlay>` and
 * `<LoadingOverlay>` and to tell it apart from the deprecated `tooltip()` plugin. Removed in 2.0.
 */
export const Tooltip = TooltipOverlay;

/** @deprecated Renamed to `TooltipOverlayProps`. Removed in 2.0. */
export type TooltipComponentProps = TooltipOverlayProps;
