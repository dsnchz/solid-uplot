import { flush } from "solid-js";
import type uPlot from "uplot";

import type { SolidUplotPluginBus, VoidStruct } from "./createPluginBus.ts";
import { type CursorData, getCursorData } from "./utils/getCursorData.ts";

/**
 * The cursor state every SolidUplot chart publishes on its plugin bus.
 *
 * Cursor tracking is built into the chart: it is always on, runs before every other plugin,
 * and writes this message to `bus.data.cursor`, so any plugin — built in or your own — can
 * read the cursor position.
 *
 * Fields are mutable because Solid 2.0 store setters are draft-first.
 */
export type CursorPluginMessage = {
  /**
   * The id of the chart the pointer is currently over, or `undefined` when it is over none
   * of the charts sharing this bus.
   */
  sourceId?: string;
  /**
   * Cursor data for each chart on this bus, keyed by chart id. `undefined` when the cursor
   * is not over a data point of that chart.
   */
  state: {
    [plotId: string]: CursorData | undefined;
  };
};

/**
 * The cursor slice of every plugin bus. `createPluginBus` seeds it, so `bus.data.cursor` is
 * always defined.
 */
export type CursorPluginMessageBus = {
  cursor: CursorPluginMessage;
};

/**
 * Built-in cursor tracking, installed first on every chart by `SolidUplot`.
 * @internal
 */
export const createCursorPlugin = <T extends VoidStruct>(
  bus: SolidUplotPluginBus<T>,
): uPlot.Plugin => {
  let pointerEnter: () => void;
  let pointerLeave: () => void;

  // Write the new cursor data onto the existing entry leaf by leaf, so a reader of
  // `position.left` re-runs only when that value moved. Never swap in a fresh object: even
  // where nothing reads it (when `reconcile` would replace it whole), Solid's dev diagnostics
  // report the swap in the consumer's console.
  const writeCursorState = (u: uPlot) => {
    bus.setData((s) => {
      const next = getCursorData(u);
      const current = s.cursor.state[u.root.id];
      if (!next || !current) {
        s.cursor.state[u.root.id] = next;
        return;
      }
      Object.assign(current, { idx: next.idx, xValue: next.xValue, visible: next.visible });
      Object.assign(current.position, next.position);
    });
  };

  return {
    hooks: {
      ready: (u: uPlot) => {
        pointerEnter = () => {
          bus.setData((s) => {
            s.cursor.sourceId = u.root.id;
          });
        };

        pointerLeave = () => {
          bus.setData((s) => {
            s.cursor.sourceId = undefined;
          });
        };

        u.over.addEventListener("pointerenter", pointerEnter);
        u.over.addEventListener("pointerleave", pointerLeave);
      },

      // uPlot fires a hook for every plugin in one synchronous cascade, while Solid commits
      // store writes on a microtask. Flushing here makes this chart's cursor state current
      // for the plugins whose setCursor hooks run after it (it runs first).
      setCursor: (u: uPlot) => {
        writeCursorState(u);
        flush();
      },

      // No flush: uPlot fires setData from `u.setData()`, which SolidUplot calls inside an
      // effect callback, where Solid is already flushing and flush() is a no-op.
      setData: (u: uPlot) => {
        writeCursorState(u);
      },

      destroy: (u: uPlot) => {
        // Chart destruction runs inside Solid's reactive teardown, where store writes are
        // illegal — defer removing this chart's cursor state until the disposal pass is over.
        queueMicrotask(() => {
          bus.setData((s) => {
            s.cursor.state[u.root.id] = undefined;
          });
        });

        u.over.removeEventListener("pointerenter", pointerEnter);
        u.over.removeEventListener("pointerleave", pointerLeave);
      },
    },
  };
};
