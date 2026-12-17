import { type JSX, Portal } from "@solidjs/web";
import { type Accessor, createContext, Loading, untrack, useContext } from "solid-js";
import uPlot from "uplot";

import type { SolidUplotPluginBus, VoidStruct } from "./createPluginBus.ts";
import type { SelectionData } from "./selection.ts";
import type { CursorData } from "./utils/getCursorData.ts";

/**
 * Data-to-pixel positions on a live chart. Every read is reactive: it re-runs when the chart's
 * scales or size change (zoom, resize, data that moves an auto range), and never on cursor moves.
 *
 * Positions are CSS pixels relative to the plotting area, the box `<Overlay>` covers.
 */
export type UplotPositions = {
  /** Pixel offset from the plot's left edge for a value on the x scale. */
  readonly x: (value: number) => number;
  /** Pixel offset from the plot's top edge for a value on a y scale (default `"y"`). */
  readonly y: (value: number, scaleKey?: string) => number;
  /** Plotting area width in CSS pixels. */
  readonly width: number;
  /** Plotting area height in CSS pixels. */
  readonly height: number;
  /** The scale's current range; `null` bounds before the scale has one. */
  readonly scale: (key: string) => { readonly min: number | null; readonly max: number | null };
};

/**
 * Where a chart's async inputs stand (its data, its size and its options):
 * - `"loading"`: one of them has not produced a first value yet. While options load there is no
 *   chart; while only the data loads, the chart is drawn empty.
 * - `"updating"`: all have a value, and one is being refetched. The chart keeps showing the
 *   previous values.
 * - `"ready"`: nothing is pending. A chart whose inputs are all plain values is always ready.
 * - `"error"`: an input was rejected, and a `<LoadingOverlay error>` is showing it (without one,
 *   the rejection goes to the nearest `<Errored>` instead). The chart keeps its last good values.
 */
export type ChartStatus = "loading" | "updating" | "ready" | "error";

/**
 * What `useUplot()` returns: the chart of the nearest `<SolidUplot>`, built to be destructured.
 * Every property is stable for the component's lifetime; what changes is what they read.
 */
export type UplotContext<T extends VoidStruct = VoidStruct> = {
  /**
   * The current uPlot instance. An accessor because the instance does not exist when components
   * are set up and is replaced when the chart is recreated; reading it before the chart exists
   * waits for it (Solid 2's async model: the nearest `<Loading>` shows its fallback meanwhile).
   *
   * The instance itself is not reactive: uPlot mutates it internally, so reading `u().data`,
   * `u().scales` or `u().series` in a computation does not re-run it on a change. Read data
   * through `data()`, positions through `pos` and cursor state through `bus`.
   */
  readonly u: Accessor<uPlot>;
  /**
   * The chart's data (`u().data`), reactively: readers re-run on every uPlot `setData`, including
   * updates that mutate the arrays in place and pass the same reference. Not on cursor moves.
   * Waits for the chart, like `u()`.
   */
  readonly data: Accessor<uPlot.AlignedData>;
  /** Reactive data-to-pixel positions for the current chart. Reads wait for the chart. */
  readonly pos: UplotPositions;
  /**
   * The chart's plugin bus, a reactive store. Available at once (it does not wait for the chart),
   * and it follows a change of the `pluginBus` prop.
   */
  readonly bus: SolidUplotPluginBus<T>;
  /**
   * This chart's cursor: the data point under the pointer (its index, x value and position), or
   * `undefined` while the pointer is not over one. A shorthand for
   * `bus.data.cursor.state[u().root.id]`, so reads wait for the chart, like `u()`. Inside
   * `<TooltipOverlay>` content it is always defined: the content only shows while it is.
   */
  readonly cursor: Accessor<CursorData | undefined>;
  /**
   * This chart's drag-select rectangle: its x range (and y ranges with `cursor.drag.y`) in data
   * values, its pixels, and whether the pointer is still down. `undefined` while there is none.
   * A shorthand for `bus.data.selection.state[u().root.id]`; reads wait for the chart, like `u()`.
   *
   * By default a drag zooms and uPlot then hides the rectangle, so this holds a value only while
   * dragging. Pass `cursor={{ drag: { setScale: false } }}` to keep the selection instead of
   * zooming. It follows resizes and zooms (the data ranges stay; the rectangle moves with them),
   * and clears on double-click or `clearSelection()`.
   */
  readonly selection: Accessor<SelectionData | undefined>;
  /** Clears this chart's selection: the drawn rectangle and `selection()`. A no-op before the chart exists. */
  readonly clearSelection: () => void;
  /**
   * Where the chart's async inputs stand: `"loading"`, `"updating"` or `"ready"` (see
   * {@link ChartStatus}). Available at once, like `bus`: it never waits for the chart.
   */
  readonly status: Accessor<ChartStatus>;
};

/** @internal */
export const ChartContext = createContext<UplotContext>();

/**
 * What chart UI that must render before the chart exists needs, without waiting for it.
 * @internal
 */
export type ChartInternals = {
  /** The current instance, or `undefined` before it exists (and always on the server). */
  readonly instance: Accessor<uPlot | undefined>;
  /** The chart's container, `div.solid-uplot-chart`: a plain ref, defined once `mounted()`. */
  readonly container: () => HTMLDivElement | undefined;
  /** True in the browser once the component has mounted (after hydration, when hydrating). */
  readonly mounted: Accessor<boolean>;
  /** True while the options have no first (good) value yet, so no chart can be created. */
  readonly optionsLoading: Accessor<boolean>;
  /** Registers an error handler (call from onSettled): rejected inputs are shown, not thrown. */
  readonly handleErrors: () => () => void;
  /** The first rejected input's error, or `undefined`. */
  readonly error: Accessor<unknown>;
  /** Re-runs the rejected inputs. */
  readonly retry: () => void;
};

/** @internal */
export const ChartInternalsContext = createContext<ChartInternals>();

/**
 * The chart of the nearest enclosing `<SolidUplot>`:
 *
 * ```tsx
 * const { u, data, pos, bus, cursor, selection, clearSelection, status } = useUplot();
 * ```
 *
 * `u()`, `data()` and `pos` reads wait for the chart (Solid 2's async model): until uPlot exists,
 * and always on the server, the nearest `<Loading>` shows its fallback. `<SolidUplot>` has one
 * around its children, and `<Overlay>` has its own. `cursor()` reads the chart too. `bus` and `status` never wait.
 *
 * Children that never wait render immediately and on the server. A child that waits holds back
 * its siblings until the chart exists, unless it has its own `<Loading>` (or sits in an
 * `<Overlay>`).
 *
 * Throws when called outside a `<SolidUplot>`.
 */
export const useUplot = <T extends VoidStruct = VoidStruct>(): UplotContext<T> =>
  useContext(ChartContext) as UplotContext<T>;

/**
 * One positions object per `<SolidUplot>`, bound to whichever chart is current: content
 * positioned with it survives a chart recreation. Every read tracks the chart and `layout()`,
 * which the chart bumps on setScale / setSize. Before the chart exists, reads wait for it.
 * @internal
 */
export const createChartPositions = (
  chart: Accessor<uPlot>,
  layout: Accessor<number>,
): UplotPositions => {
  const current = () => {
    layout();
    return chart();
  };

  return {
    x: (value) => {
      const u = current();
      return u.valToPos(value, u.series[0]?.scale ?? "x");
    },
    y: (value, scaleKey = "y") => current().valToPos(value, scaleKey),
    get width() {
      return current().bbox.width / uPlot.pxRatio;
    },
    get height() {
      return current().bbox.height / uPlot.pxRatio;
    },
    scale: (key) => {
      const scale = current().scales[key];
      return { min: scale?.min ?? null, max: scale?.max ?? null };
    },
  };
};

/**
 * Bumps `layout` whenever uPlot changes a scale or the chart's size, and `data` on every setData.
 * @internal
 */
export const createChartSignalsPlugin = (bump: {
  readonly layout: () => void;
  readonly data: () => void;
}): uPlot.Plugin => ({
  hooks: {
    setScale: () => bump.layout(),
    setSize: () => bump.layout(),
    setData: () => bump.data(),
  },
});

export type OverlayProps = {
  /**
   * `"over"` (default) draws above the series and can receive pointer events; `"under"` draws
   * behind the series (shaded regions, bands).
   */
  readonly layer?: "over" | "under";
  /** Class for the overlay layer element. */
  readonly class?: string;
  /** Styles for the overlay layer element, merged over its positioning styles. */
  readonly style?: JSX.CSSProperties;
  /**
   * The overlay content: a function that receives `pos` to place content by data value, or plain
   * JSX (components inside can read the chart with `useUplot()`).
   */
  readonly children: JSX.Element | ((pos: UplotPositions) => JSX.Element);
};

/**
 * Renders Solid UI on the chart's plotting area. Use inside `<SolidUplot>`.
 *
 * The layer covers exactly the plotting area and clips its content to it. It ignores the pointer
 * (`pointer-events: none`), so it never takes the cursor from the chart; give an element
 * `pointer-events: auto` to make it interactive (`layer="over"` only).
 *
 * Children are either a function of `pos`, for content placed by data value, or plain JSX, for
 * self-contained components (a legend, your own annotations) that read the chart with
 * `useUplot()`. As with `<Show>`, a function child taking an argument receives `pos`.
 *
 * ```tsx
 * <SolidUplot data={data} series={series}>
 *   <Overlay>
 *     {(pos) => <div class="threshold" style={{ top: `${pos.y(80)}px` }} />}
 *   </Overlay>
 *   <Overlay>
 *     <MyLegend />
 *   </Overlay>
 * </SolidUplot>
 * ```
 */
export const Overlay = (props: OverlayProps): JSX.Element => {
  const { u, pos } = useContext(ChartContext);
  // The chart's layer for this overlay; follows a recreated chart, so the content moves to the
  // new chart's plotting area instead of being rendered again.
  const mount = () => (props.layer === "under" ? u().under : u().over);

  return (
    // Its own boundary: an overlay waiting for the chart never holds back sibling children (and
    // on the server, where no chart exists, an overlay renders nothing).
    <Loading>
      <Portal mount={mount()}>
        <div
          class={props.class}
          data-overlay-layer={props.layer ?? "over"}
          style={{
            position: "absolute",
            inset: "0",
            overflow: "hidden",
            "pointer-events": "none",
            ...props.style,
          }}
        >
          {untrack(() => {
            // Read once, inside the layer: plain JSX is created here, under the chart's owner.
            const children = props.children;
            return typeof children === "function" && children.length > 0
              ? (children as (pos: UplotPositions) => JSX.Element)(pos)
              : // A zero-argument function is an ordinary reactive child, as anywhere in JSX.
                (children as JSX.Element);
          })}
        </div>
      </Portal>
    </Loading>
  );
};
