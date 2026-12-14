import { createEffect, createRoot, deep, reconcile } from "solid-js";

import type { UplotPluginFactory } from "../createPluginBus.ts";
import type { CursorPluginMessage } from "../cursor.ts";

const DEFAULT_UNFOCUSED_ALPHA = 0.1 as const;
const DEFAULT_FOCUSED_ALPHA = 1 as const;
const DEFAULT_REBUILD_PATHS = false as const;

/**
 * Target a series by its label.
 */
type SeriesByLabel = {
  /**
   * The label of the series.
   */
  readonly label: string;
  readonly index?: never;
  readonly zeroIndex?: never;
};

/**
 * Target a series by its uPlot index.
 */
type SeriesByIndex = {
  readonly label?: never;
  /**
   * The index of the y-series as according to uPlot.
   *
   * For example, if we have 3 y-series, they would have the following uPlot-based indices:
   * - 1
   * - 2
   * - 3
   *
   * Note that the x-series is not included in this indexing (which starts at index 0 within uPlot).
   */
  readonly index: number;
  readonly zeroIndex?: never;
};

/**
 * Target a series by its zero-based index.
 */
type SeriesByZeroIndex = {
  readonly label?: never;
  readonly index?: never;
  /**
   * The zero-based index of the series.
   *
   * This is the index of the y-series if we were to treat them with zero-based indexing.
   *
   * For example, if we have 3 y-series, they would have the following zero-based indices:
   * - 0
   * - 1
   * - 2
   *
   * Note that the x-series is not included in this zero-based indexing.
   */
  readonly zeroIndex: number;
};

/**
 * Defines how to target a specific series for focusing.
 * Can target by label, uPlot index, or zero-based index.
 */
export type SeriesFocusTarget = SeriesByLabel | SeriesByIndex | SeriesByZeroIndex;

/** Identity of a focus target, so `reconcile` can match targets across updates. */
const focusTargetKey = (target: SeriesFocusTarget) =>
  target.label ?? `index:${target.index ?? `zero:${target.zeroIndex}`}`;

/** Identity of a whole focus state; `""` (nothing focused) is every series at full alpha. */
const focusTargetsKey = (targets: readonly SeriesFocusTarget[] | undefined) =>
  targets?.length ? JSON.stringify(targets.map(focusTargetKey)) : "";

/**
 * Message structure for focus series plugin communication via the plugin bus.
 *
 * Fields are mutable because Solid 2.0 store setters are draft-first:
 * plugins update this message by mutating the draft in `bus.setData`.
 */
export type FocusSeriesPluginMessage = {
  /**
   * The id of the source that triggered the focus series event.
   */
  sourceId: string;

  /**
   * The list of target series to focus.
   */
  targets: SeriesFocusTarget[];
};

/**
 * The message bus interface for the focus series plugin.
 * Defines the structure of focus series data shared between plugins.
 */
export type FocusSeriesPluginMessageBus = {
  /**
   * Focus series plugin message containing source and target information.
   */
  focusSeries?: FocusSeriesPluginMessage;
};

/**
 * Configuration options for the focus series plugin.
 */
export type FocusSeriesPluginOptions = {
  /**
   * The vertical distance in pixels required to focus a series.
   * If the cursor's Y position is within this threshold of a Y value, that series is considered focused.
   *
   * @default 5
   */
  readonly pxThreshold?: number;

  /**
   * The alpha value to set for unfocused series.
   *
   * @default 0.1
   */
  readonly unfocusedAlpha?: number;

  /**
   * The alpha value to set for focused series.
   *
   * @default 1
   */
  readonly focusedAlpha?: number;

  /**
   * Whether to rebuild the paths of the series during redraw.
   * When set to `false`, uPlot will use the cached Path2D objects for the series.
   *
   * @default false
   */
  readonly rebuildPaths?: boolean;

  /**
   * Decides whether a chart that is not under the pointer applies focus from the bus. It is an
   * additional condition to `cursor.sourceId !== u.root.id`, which always applies first so the
   * source chart does not redraw twice.
   *
   * Use it to filter, for example to react only to specific source charts.
   *
   * Bus reads inside the callback are tracked: it re-runs whenever a value it reads changes.
   * Reading `cursor.state` positions makes it run on every pointer move. That costs only the
   * callback: the chart still repaints only when its focused series change.
   *
   * @default undefined (non-source charts always apply focus from the bus)
   */
  readonly shouldRedrawOnBusUpdate?: (params: {
    /** The current chart instance (the one evaluating whether to redraw) */
    readonly u: uPlot;
    /** Current cursor state from the bus (may be from another chart) */
    readonly cursor: CursorPluginMessage;
    /** Current focus series state from the bus */
    readonly focusSeries: FocusSeriesPluginMessage | undefined;
  }) => boolean;
};

/**
 * Creates a focus series plugin that visually highlights series based on cursor proximity.
 *
 * This plugin dims non-focused series and highlights the series closest to the cursor position.
 * When the cursor is within the specified pixel threshold of a series data point, that series
 * becomes focused while others are dimmed.
 *
 * **Features:**
 * - Automatic series focusing based on cursor proximity
 * - Configurable pixel threshold for focus detection
 * - Cross-chart focus synchronization via plugin bus
 * - Smooth visual feedback with alpha transparency
 * - Support for targeting series by label, index, or zero-based index
 *
 * **Requirements:**
 * - Nothing extra: it reads the chart's built-in cursor state. Share a plugin bus between
 *   charts to mirror focus across them.
 *
 * **Usage:**
 * ```typescript
 * import { createPluginBus } from '@dschz/solid-uplot';
 * import { focusSeries, type FocusSeriesPluginMessageBus } from '@dschz/solid-uplot/plugins';
 *
 * const bus = createPluginBus<FocusSeriesPluginMessageBus>();
 *
 * <SolidUplot
 *   // ... other props
 *   plugins={[focusSeries({ pxThreshold: 10 })]}
 *   pluginBus={bus}
 * />
 * ```
 *
 * @param options - Configuration options for focus behavior
 * @returns A plugin factory function that creates the focus series plugin instance
 */
export const focusSeries = (
  options: FocusSeriesPluginOptions = {},
): UplotPluginFactory<FocusSeriesPluginMessageBus> => {
  return ({ bus }) => {
    const {
      pxThreshold = 5,
      unfocusedAlpha = DEFAULT_UNFOCUSED_ALPHA,
      focusedAlpha = DEFAULT_FOCUSED_ALPHA,
      rebuildPaths = DEFAULT_REBUILD_PATHS,
    } = options;

    let dispose: () => void;
    let pointerLeave: () => void;

    // The focus state on this chart's canvas. Like uPlot's own `setFocus`, a chart repaints
    // only when it changes: an unchanged focus on a mouse move costs no redraw.
    let appliedKey = "";

    const applyFocus = (u: uPlot, focusTargets: readonly SeriesFocusTarget[] | undefined) => {
      const key = focusTargetsKey(focusTargets);
      if (key === appliedKey) return;
      appliedKey = key;

      for (let i = 1; i < u.series.length; i++) {
        const s = u.series[i]!;

        if (!focusTargets?.length) {
          s.alpha = 1; // restore alpha of all series
          continue;
        }

        const target = focusTargets.find((t) => {
          if ("label" in t) return t.label === s.label;
          if ("zeroIndex" in t) return t.zeroIndex === i - 1;
          return "index" in t && t.index === i;
        });

        s.alpha = target ? focusedAlpha : unfocusedAlpha;
      }

      u.redraw(rebuildPaths);
    };

    return {
      hooks: {
        ready: (u) => {
          pointerLeave = () => {
            bus.setData((s) => {
              s.focusSeries = undefined;
            });
          };

          /**
           * This microtask is to cover the edge case where a user may initialize the bus state with
           * data (i.e. from the url on browser refresh). For some reason, even though the plugin
           * ready lifecycle event is called after the uPlot chart has been created, the chart does
           * not seem to apply the focus series state unless we delay it via a microtask.
           *
           * We eagerly do this action of reading the focusSeries bus state once and only once.
           * The rest is driven by Solid's reactivity system inside of the `createRoot` block below.
           */
          queueMicrotask(() => {
            if (bus.data.focusSeries) {
              applyFocus(u, bus.data.focusSeries.targets);
            }
          });

          u.over.addEventListener("pointerleave", pointerLeave);

          dispose = createRoot((dispose) => {
            createEffect(
              () => {
                // Compute phase: every reactive read happens here, and the
                // apply phase below receives plain (snapshotted) values.
                const cursor = bus.data.cursor;
                const focusSeries = bus.data.focusSeries;

                const isNotSourceChart = cursor.sourceId !== u.root.id;
                const userRedrawCondition =
                  options.shouldRedrawOnBusUpdate?.({ u, cursor, focusSeries }) ?? true;

                return {
                  shouldRedraw: isNotSourceChart && userRedrawCondition,
                  // `deep` tracks every target: the source chart updates the message in place
                  // (reconcile), so tracking only the message would miss changed targets.
                  focusTargets: focusSeries ? deep(focusSeries).targets : undefined,
                };
              },
              (current) => {
                if (!current.shouldRedraw) return;

                applyFocus(u, current.focusTargets);
              },
            );

            return dispose;
          });
        },
        setCursor: (u) => {
          // The built-in cursor plugin runs first and flushes its write, so this read
          // is current for this hook cascade.
          const cursor = bus.data.cursor;
          const chartCursor = cursor.state[u.root.id];

          // Do nothing if this chart instance is not the source of the focus.
          if (!chartCursor || cursor.sourceId !== u.root.id) return;

          const focusTargets: SeriesFocusTarget[] = [];

          for (let i = 1; i < u.series.length; i++) {
            const s = u.series[i]!;
            const yVals = u.data[i];
            const val = yVals?.[chartCursor.idx];

            if (!s.show || !yVals || val == null) continue;

            const yPos = u.valToPos(val, s.scale!);
            const dist = Math.abs(yPos - chartCursor.position.top);

            if (dist <= pxThreshold) {
              if (s.label != null) {
                focusTargets.push({ label: s.label as string });
              } else {
                focusTargets.push({ index: i });
              }
            }
          }

          applyFocus(u, focusTargets);

          // Merge into the existing message so readers re-run only for what moved.
          bus.setData((s) => {
            const next = { sourceId: u.root.id, targets: focusTargets };
            if (s.focusSeries) reconcile(next, focusTargetKey)(s.focusSeries);
            else s.focusSeries = next;
          });
        },
        destroy: (u: uPlot) => {
          dispose();
          u.over.removeEventListener("pointerleave", pointerLeave);
        },
      },
    };
  };
};
