import { flush } from "solid-js";
import uPlot from "uplot";

import type { SolidUplotPluginBus, VoidStruct } from "./createPluginBus.ts";

/** A selected range in data values, `min` ≤ `max`. */
export type SelectionRange = {
  readonly min: number;
  readonly max: number;
};

/**
 * A chart's drag-select rectangle (uPlot's `u.select`) as data ranges and pixels.
 *
 * The data ranges are the source of truth: after a resize or a zoom, the rectangle is drawn again
 * over the same values.
 */
export type SelectionData = {
  /** True while the pointer is still down; false once the selection is released. */
  readonly dragging: boolean;
  /** The selected x range. */
  readonly x: SelectionRange;
  /** The selected range of each y scale, when the cursor drags in y (`cursor.drag.y`). */
  readonly y?: Readonly<Record<string, SelectionRange>>;
  /** The rectangle in CSS pixels, relative to the plotting area. */
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
};

/**
 * The selection state every SolidUplot chart publishes on its plugin bus, keyed by chart id:
 * `undefined` while that chart has no selection.
 */
export type SelectionPluginMessage = {
  state: {
    [plotId: string]: SelectionData | undefined;
  };
};

/**
 * The selection slice of every plugin bus. `createPluginBus` seeds it, so `bus.data.selection` is
 * always defined.
 */
export type SelectionPluginMessageBus = {
  selection: SelectionPluginMessage;
};

const HIDDEN = { left: 0, top: 0, width: 0, height: 0 } as const;

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

const sorted = (a: number, b: number): SelectionRange =>
  a <= b ? { min: a, max: b } : { min: b, max: a };

const xScaleKey = (u: uPlot) => u.series[0]?.scale ?? "x";

/** Whether the x scale runs horizontally (uPlot's default) or vertically (transposed charts). */
const xIsHorizontal = (u: uPlot) => (u.scales[xScaleKey(u)]?.ori ?? 0) === 0;

/** The selection uPlot shows now, or `undefined` when it shows none. */
const readSelection = (u: uPlot, dragging: boolean): SelectionData | undefined => {
  const { left, top, width, height } = u.select;
  if (!(width > 0 && height > 0)) return undefined;

  const xKey = xScaleKey(u);
  const horizontal = xIsHorizontal(u);
  const [xOff, xDim, yOff, yDim] = horizontal
    ? [left, width, top, height]
    : [top, height, left, width];

  let y: Record<string, SelectionRange> | undefined;
  if (u.cursor.drag?.y) {
    y = {};
    for (const [key, scale] of Object.entries(u.scales)) {
      // The scales uPlot's own y drag-zoom ranges: ranged, and not derived from another scale.
      if (key === xKey || scale.from != null || scale.min == null) continue;
      y[key] = sorted(u.posToVal(yOff + yDim, key), u.posToVal(yOff, key));
    }
  }

  return {
    dragging,
    x: sorted(u.posToVal(xOff, xKey), u.posToVal(xOff + xDim, xKey)),
    ...(y && { y }),
    left,
    top,
    width,
    height,
  };
};

/** Where `selection` lies now: its data ranges in pixels, clipped to the plotting area. */
const rectFor = (u: uPlot, selection: SelectionData) => {
  const xKey = xScaleKey(u);
  const plotWidth = u.bbox.width / uPlot.pxRatio;
  const plotHeight = u.bbox.height / uPlot.pxRatio;
  const horizontal = xIsHorizontal(u);

  const span = (a: number, b: number, size: number): [number, number] => {
    const start = Math.max(0, Math.min(a, b));
    const end = Math.min(size, Math.max(a, b));
    return end > start ? [start, end - start] : [0, 0];
  };

  const [xOff, xDim] = span(
    u.valToPos(selection.x.min, xKey),
    u.valToPos(selection.x.max, xKey),
    horizontal ? plotWidth : plotHeight,
  );
  // Without y ranges the selection spans the whole height, as uPlot draws an x-only drag.
  const yKey = selection.y && Object.keys(selection.y)[0];
  const yRange = yKey ? selection.y![yKey]! : undefined;
  const [yOff, yDim] = yRange
    ? span(
        u.valToPos(yRange.max, yKey!),
        u.valToPos(yRange.min, yKey!),
        horizontal ? plotHeight : plotWidth,
      )
    : [0, horizontal ? plotHeight : plotWidth];

  return horizontal
    ? { left: xOff, width: xDim, top: yOff, height: yDim }
    : { top: xOff, height: xDim, left: yOff, width: yDim };
};

/** Each chart's selection plugin, for `clearSelection`. */
const clearers = new WeakMap<uPlot, () => void>();

/**
 * Clears a chart's selection: the drawn rectangle and its bus entry.
 * @internal
 */
export const clearSelection = (u: uPlot) => clearers.get(u)?.();

/**
 * Built-in selection tracking, installed on every chart by `SolidUplot` after the cursor plugin.
 *
 * uPlot draws the drag-select rectangle without telling anyone while the pointer moves, fires its
 * `setSelect` hook only on release, and hides the rectangle without a hook (after a drag-zoom, on
 * double-click). So the state is read from `u.select` at each point it can change: on each move of
 * a drag (`setCursor`), when the button is released, and on double-click.
 * @internal
 */
export const createSelectionPlugin = <T extends VoidStruct>(
  bus: SolidUplotPluginBus<T>,
): uPlot.Plugin => {
  let dragging = false;
  // The selection as last read or drawn. Hooks read this, never the bus: Solid applies bus writes
  // on a microtask, so a hook running before that (uPlot's setScale commit, also a microtask) would
  // see a cleared selection still there and draw it again.
  let shown: SelectionData | undefined;
  let pointerDown: (e: MouseEvent) => void;
  let pointerUp: () => void;
  let doubleClick: (e: MouseEvent) => void;

  // Leaf by leaf onto the existing entry, as the cursor plugin does: a reader of `x.min` re-runs
  // only when that value moved.
  const write = (u: uPlot, next: SelectionData | undefined) => {
    shown = next;
    bus.setData((s) => {
      const state = s.selection.state;
      const current = state[u.root.id] as Mutable<SelectionData> | undefined;
      if (!next || !current || Boolean(next.y) !== Boolean(current.y)) {
        state[u.root.id] = next;
        return;
      }
      current.dragging = next.dragging;
      Object.assign(current.x, next.x);
      if (next.y && current.y) {
        const currentY = current.y as Record<string, Mutable<SelectionRange>>;
        const keys = Object.keys(next.y);
        const sameKeys =
          keys.length === Object.keys(currentY).length && keys.every((key) => key in currentY);
        // The y scales only change with the chart's options; then the ranges are replaced whole.
        if (sameKeys) for (const key of keys) Object.assign(currentY[key]!, next.y[key]);
        else current.y = next.y;
      }
      Object.assign(current, {
        left: next.left,
        top: next.top,
        width: next.width,
        height: next.height,
      });
    });
  };

  // A resize or a zoom moved the data under the rectangle: draw it over its data ranges again.
  const redraw = (u: uPlot) => {
    if (dragging || !shown) return;
    const rect = rectFor(u, shown);
    // Not a hook-firing call: this can't come back here.
    u.setSelect(rect, false);
    shown = { ...shown, ...rect };
    bus.setData((s) => {
      const entry = s.selection.state[u.root.id];
      if (entry) Object.assign(entry, rect);
    });
  };

  return {
    hooks: {
      // Registered after uPlot's own handlers, so they run after uPlot has updated `u.select`.
      ready: (u: uPlot) => {
        clearers.set(u, () => {
          u.setSelect(HIDDEN, false);
          write(u, undefined);
        });
        pointerUp = () => {
          dragging = false;
          // uPlot's mouseup handler (added when the button went down) has run: the rectangle is
          // final, or hidden (a drag-zoom, an unchanged or too-short drag).
          write(u, readSelection(u, false));
        };
        pointerDown = (e) => {
          // uPlot starts a drag only for a primary-button press on the plotting area itself.
          if (e.button !== 0 || e.target !== u.over) return;
          dragging = true;
          document.addEventListener("mouseup", pointerUp, { once: true });
        };
        doubleClick = (e) => {
          // uPlot's double-click resets the zoom and hides the rectangle, without a hook.
          if (e.target !== u.over) return;
          write(u, undefined);
        };
        u.over.addEventListener("mousedown", pointerDown);
        u.over.addEventListener("dblclick", doubleClick);
      },

      setCursor: (u: uPlot) => {
        // Hovering without a drag costs this one check.
        if (!dragging) return;
        write(u, readSelection(u, true));
        // As in the cursor plugin: current for the plugins whose hooks run after this one.
        flush();
      },

      setSize: redraw,
      setScale: redraw,

      destroy: (u: uPlot) => {
        clearers.delete(u);
        // As in the cursor plugin: store writes are illegal during Solid's disposal.
        queueMicrotask(() => {
          bus.setData((s) => {
            s.selection.state[u.root.id] = undefined;
          });
        });
        u.over.removeEventListener("mousedown", pointerDown);
        u.over.removeEventListener("dblclick", doubleClick);
        document.removeEventListener("mouseup", pointerUp);
      },
    },
  };
};
