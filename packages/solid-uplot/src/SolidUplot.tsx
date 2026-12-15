import "uplot/dist/uPlot.min.css";

import type { JSX } from "@solidjs/web";
import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  DEV,
  getOwner,
  isHydrating,
  isPending,
  latest,
  Loading,
  merge,
  omit,
  onSettled,
  type ParentProps,
  untrack,
} from "solid-js";
import uPlot from "uplot";

import {
  ChartContext,
  ChartInternalsContext,
  type ChartStatus,
  createChartPositions,
  createChartSignalsPlugin,
  type UplotContext,
} from "./chart.tsx";
import {
  createPluginBus,
  type SolidUplotPluginBus,
  type UplotPluginFactory,
  type VoidStruct,
} from "./createPluginBus.ts";
import { createCursorPlugin } from "./cursor.ts";
import { createCursorMovePlugin, type OnCursorMoveParams } from "./eventPlugins.ts";
import { getSeriesData, type SeriesDatum } from "./utils/getSeriesData.ts";

/** Placement options for children components relative to the chart */
export type ChildrenPlacement = "top" | "bottom";

/**
 * A SolidJS-compatible uPlot plugin that can be either a standard uPlot plugin
 * or a factory function that creates a plugin with access to the plugin bus
 *
 * @template T - The type of the plugin bus data structure
 */
export type SolidUplotPlugin<T extends VoidStruct = VoidStruct> =
  | uPlot.Plugin
  | UplotPluginFactory<T>;

/**
 * Configuration options for the SolidUplot component, extending uPlot.Options
 * with SolidJS-specific enhancements
 *
 * @template T - The type of the plugin bus data structure
 */
export type SolidUplotOptions<T extends VoidStruct = VoidStruct> = Omit<
  uPlot.Options,
  "plugins" | "width" | "height" | "data"
> & {
  /**
   * Chart width in pixels.
   *
   * Used as a fixed dimension when `autoResize` is disabled.
   * Ignored when `autoResize` is enabled — the chart fills its
   * container's width automatically.
   *
   * @default 600
   */
  readonly width?: number;
  /**
   * Chart height in pixels.
   *
   * Used as a fixed dimension when `autoResize` is disabled.
   * Ignored when `autoResize` is enabled — the chart fills its
   * container's height automatically.
   *
   * @default 300
   */
  readonly height?: number;
  /** Chart data - accepts AlignedData or number[][] */
  readonly data?: uPlot.AlignedData | number[][];
  /**
   * Plugin bus shared by this chart's plugins. Omit it and the chart uses its own bus; pass
   * one to share plugin state between charts or with components outside the chart.
   */
  readonly pluginBus?: SolidUplotPluginBus<T>;
  /** Array of plugins to apply to the chart */
  readonly plugins?: SolidUplotPlugin<T>[];
};

/**
 * Metadata provided to the onCreate callback when the chart is initialized
 */
export type OnCreateMeta = {
  /** Array of series data extracted from the chart configuration */
  readonly seriesData: SeriesDatum[];
};

/**
 * Events that can be passed to the SolidUplot component
 */
type SolidUplotEvents = {
  /** Callback fired when the uPlot instance is created */
  readonly onCreate?: (u: uPlot, meta: OnCreateMeta) => void;
  /** Callback fired when the cursor moves */
  readonly onCursorMove?: (params: OnCursorMoveParams) => void;
};

/**
 * Props for the SolidUplot component
 *
 * @template T - The type of the plugin bus data structure
 */
export type SolidUplotProps<T extends VoidStruct = VoidStruct> = SolidUplotOptions<T> &
  SolidUplotEvents & {
    /** Classes for the outer wrapper `div.solid-uplot`, added after `solid-uplot` */
    readonly class?: string;

    /** CSS styles for the outer wrapper `div.solid-uplot` (`position` is not accepted) */
    readonly style?: Omit<JSX.CSSProperties, "position">;

    /** Ref to the outer wrapper `div.solid-uplot` (id `${id}-root`) */
    readonly ref?: JSX.Ref<HTMLDivElement>;

    /**
     * Enable automatic resizing to fit container.
     *
     * When enabled, the chart uses a ResizeObserver to continuously
     * match its container's dimensions. The `width` and `height` props
     * are ignored — the chart fills whatever space its container provides.
     *
     * The container **must** have defined dimensions (explicit height/width,
     * flex layout, grid layout, etc.). If the container has no height, the
     * chart will render at 0px and a development-mode warning will be logged.
     *
     * @default false
     */
    readonly autoResize?: boolean;

    /**
     * Whether to reset scales when chart data is updated
     * @default true
     */
    readonly resetScales?: boolean;
    /**
     * Where to place children components relative to the chart
     * @default "top"
     */
    readonly childrenPlacement?: ChildrenPlacement;
  };

const DEFAULT_WIDTH = 600;
const DEFAULT_HEIGHT = 300;

/** What a guarded prop reads while its async source has never produced a value. */
const ABSENT: unique symbol = Symbol("absent");

/**
 * Reads props through a memo with a `loadingValue` (pattern from solidjs/solid#4789), so an
 * async prop that has not loaded yet reads as {@link ABSENT} instead of throwing
 * `NotReadyError`. Nothing in the component suspends: the chart works with or without a
 * `<Loading>` boundary, and a refetch keeps the previous value until the new one lands.
 * A rejected source still throws; see {@link escalate}.
 */
const createGuard = <V,>(read: () => V, name: string, equals?: (a: V, b: V) => boolean) =>
  createMemo<V | typeof ABSENT>(read, {
    loadingValue: ABSENT,
    name: `SolidUplot.${name}`,
    ...(equals && {
      equals: (a: V | typeof ABSENT, b: V | typeof ABSENT) =>
        a === ABSENT || b === ABSENT ? a === b : equals(a, b),
    }),
  });

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (value === null || typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

/**
 * Equality for chart options: arrays and plain objects by content, everything else (functions,
 * class instances, DOM nodes, typed arrays) by reference. Options derived from a response are
 * rebuilt on every refetch; this keeps an unchanged result from recreating the chart.
 */
const sameOption = (a: unknown, b: unknown): boolean => {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a)) {
    return Array.isArray(b) && a.length === b.length && a.every((v, i) => sameOption(v, b[i]));
  }
  if (!isPlainObject(a) || !isPlainObject(b)) return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => Object.hasOwn(b, key) && sameOption(a[key], b[key]))
  );
};

/** Same entries by reference: plugin factories and plugin objects are compared as given. */
const sameItems = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((v, i) => v === b[i]);

/**
 * Error arm of the effects that read guarded props. Without one, Solid only logs an effect's
 * compute error (a rejected async prop) and skips the run; rethrowing sends it to the nearest
 * `<Errored>` boundary, as a rejected async read in JSX would.
 */
const escalate = (error: unknown): never => {
  throw error;
};

/**
 * A SolidJS wrapper component for uPlot charts with enhanced features
 *
 * This component provides:
 * - Reactive data updates
 * - Plugin system with communication bus
 * - Automatic resizing capabilities
 * - Flexible children placement
 * - TypeScript support with generics
 *
 * @template T - The type of the plugin bus data structure for type-safe plugin communication
 *
 * @param props - Component props extending uPlot options with SolidJS enhancements
 * @returns JSX element containing the chart and any children components
 *
 * @example
 * ```tsx
 * // Fixed size
 * <SolidUplot
 *   data={chartData}
 *   width={600}
 *   height={400}
 *   series={[{}, { label: "Series 1", stroke: "red" }]}
 * />
 *
 * // Auto resize (container must have dimensions)
 * <div style={{ height: "400px" }}>
 *   <SolidUplot
 *     data={chartData}
 *     autoResize
 *     series={[{}, { label: "Series 1", stroke: "red" }]}
 *   />
 * </div>
 * ```
 */
export const SolidUplot = <T extends VoidStruct = VoidStruct>(
  props: ParentProps<SolidUplotProps<T>>,
): JSX.Element => {
  let container!: HTMLDivElement;
  // Plugins mount their Solid UI (tooltip, legend) under this owner so app context reaches it.
  const owner = getOwner();
  // The bus used when no `pluginBus` is passed, so plugins always have one.
  const ownBus = createPluginBus<T>();

  const _props = merge(
    {
      id: createUniqueId(),
      childrenPlacement: "top" as ChildrenPlacement,
      width: DEFAULT_WIDTH,
      height: DEFAULT_HEIGHT,
      autoResize: false,
      data: [] as uPlot.AlignedData,
      resetScales: true,
      plugins: [] as SolidUplotPlugin<T>[],
      legend: {
        show: false,
      },
    },
    props,
  );

  // Everything not omitted here is a "new chart" option: a change recreates the chart.
  const chartOptions = omit(
    _props,
    // component-local props
    "children",
    "childrenPlacement",
    "class",
    "autoResize",
    "onCreate",
    "onCursorMove",
    "style",
    "ref",
    // updateable options (applied to the live chart without recreation)
    "data",
    "width",
    "height",
    "resetScales",
    // plugin system props
    "pluginBus",
    "plugins",
  );

  // Async-safe inputs (see createGuard). Everything in `config` is fixed for a chart's
  // lifetime, so a change recreates the chart; `size` and `update` go to the live chart.
  const config = createGuard(
    () => ({
      // Spreading reads (and therefore tracks) every remaining option key.
      options: { ...chartOptions },
      plugins: _props.plugins,
      bus: _props.pluginBus ?? ownBus,
      onCursorMove: _props.onCursorMove,
      autoResize: _props.autoResize,
    }),
    "config",
    // A new chart only when something changed: equal options re-derived from a refetched
    // response keep the chart (and its zoom). The bus is compared by reference, never by content.
    (a, b) =>
      sameOption(a.options, b.options) &&
      sameItems(a.plugins, b.plugins) &&
      a.bus === b.bus &&
      a.onCursorMove === b.onCursorMove &&
      a.autoResize === b.autoResize,
  );
  const size = createGuard(() => ({ width: _props.width, height: _props.height }), "size");
  const update = createGuard(
    () => ({ data: _props.data as uPlot.AlignedData, resetScales: _props.resetScales }),
    "data",
  );

  const autoResize = () => {
    const current = config();
    return current !== ABSENT && current.autoResize;
  };

  // uPlot needs a connected container (it measures the DOM), so chart creation
  // waits for the first settle instead of running on the raw ref.
  const [ready, setReady] = createSignal(false);
  const [chart, setChart] = createSignal<{ readonly u: uPlot; readonly autoResize: boolean }>();
  // Bumped on every uPlot scale or size change; `pos` reads it, so data-positioned UI re-runs on
  // zoom and resize (and never on cursor moves).
  const [layout, setLayout] = createSignal(0);
  // The instance as an async value: pending until uPlot exists. Client-only: on the server it
  // stays pending, and the nearest <Loading> renders its fallback instead of waiting for it.
  const uplot = createMemo<uPlot>(() => chart()?.u ?? new Promise<never>(() => {}), {
    ssrSource: "client",
    name: "SolidUplot.uplot",
  });
  const pos = createChartPositions(uplot, layout);
  // Bumped on every uPlot setData. A plain accessor, not a memo: in-place updates keep the same
  // array reference, and a memo would treat them as unchanged.
  const [dataRevision, setDataRevision] = createSignal(0);
  const data = () => {
    dataRevision();
    return uplot().data;
  };
  // A stable bus for useUplot() to hand out: it forwards to the current `pluginBus` (or the
  // chart's own), so a destructured `bus` follows a change of the prop.
  const currentBus = createMemo(() => _props.pluginBus ?? ownBus);
  const bus: SolidUplotPluginBus<T> = {
    get data() {
      return currentBus().data;
    },
    // Writes only happen where nothing tracks (event handlers, effect apply phases, uPlot hooks;
    // Solid 2 rejects them in tracked computations), so this untrack changes no behavior. It
    // states that for the lint rule, which cannot see where this function runs.
    setData: ((...args: unknown[]) =>
      (untrack(currentBus).setData as (...a: unknown[]) => void)(
        ...args,
      )) as SolidUplotPluginBus<T>["setData"],
  };
  // Where the async inputs stand: a guard reads ABSENT until its first value, and is pending
  // while a refetch is in flight (it holds the previous value meanwhile).
  //
  // The ABSENT check reads through latest(): a plain read of a guard whose source is refetching
  // makes this memo one more reader the refetch's frame waits on, which holds back the user's
  // own isPending() UI under their <Loading> (the hand-written loading overlay test).
  const status = createMemo<ChartStatus>(
    () => {
      const inputs = latest(() => [config(), size(), update()]);
      if (inputs.includes(ABSENT)) return "loading";
      return isPending(() => {
        config();
        size();
        update();
      })
        ? "updating"
        : "ready";
    },
    { name: "SolidUplot.status" },
  );
  const context: UplotContext = {
    u: uplot,
    data,
    pos,
    bus: bus as SolidUplotPluginBus,
    status,
  };
  const internals = {
    instance: () => chart()?.u,
    container: () => container as HTMLDivElement | undefined,
    mounted: ready,
    optionsLoading: () => config() === ABSENT,
  };

  // What the live chart last received. The update effects skip values it already has —
  // notably the data and size it was just created with, which would otherwise redraw it.
  let appliedUpdate:
    | { readonly data: uPlot.AlignedData; readonly resetScales?: boolean }
    | undefined;
  let appliedSize: { readonly width: number; readonly height: number } | undefined;

  // When hydrating, create the chart after the hydration pass, not inside it. Children that read
  // the chart wait for it; a <Loading> the server rendered as a fallback ends hydration only once
  // that wait is over, and effects updated inside the pass wait for its end, so creating the chart
  // inside it would deadlock.
  const hydrating = isHydrating();
  onSettled(() => {
    if (hydrating) queueMicrotask(() => setReady(true));
    else setReady(true);
  });

  createEffect(
    () => {
      const current = config();
      return ready() && current !== ABSENT ? current : undefined;
    },
    {
      error: escalate,
      effect: (current) => {
        if (!current) return;

        // Plugin factories may perform side effects (e.g. initializing plugin bus
        // state), so they are invoked here in the apply phase — never in a
        // tracked computation, where writes are illegal in Solid 2.0.
        // Cursor tracking is installed first on every chart, so every other plugin can read
        // `bus.data.cursor` — including during the same uPlot hook cascade.
        const plugins: uPlot.Plugin[] = [
          createCursorPlugin(current.bus),
          ...current.plugins.map((plugin) =>
            typeof plugin === "function" ? plugin({ bus: current.bus, owner }) : plugin,
          ),
        ];

        plugins.push(
          createChartSignalsPlugin({
            layout: () => setLayout((n) => n + 1),
            data: () => setDataRevision((n) => n + 1),
          }),
        );

        // Add internal cursor move plugin if callback is provided
        if (current.onCursorMove) {
          plugins.push(createCursorMovePlugin(current.onCursorMove));
        }

        // Guards never throw, so these untracked reads are safe: a never-loaded value
        // reads ABSENT and a refetching one keeps its previous value.
        const sizeNow = untrack(size);
        const updateNow = untrack(update);

        const getInitialSize = () => {
          if (current.autoResize) {
            // For autoResize, use container dimensions if available.
            // Fallback to the defaults for initial uPlot construction only —
            // the ResizeObserver will immediately correct to actual size.
            const rect = container.getBoundingClientRect();
            return {
              width: rect.width > 0 ? Math.floor(rect.width) : DEFAULT_WIDTH,
              height: rect.height > 0 ? Math.floor(rect.height) : DEFAULT_HEIGHT,
            };
          }
          return sizeNow === ABSENT ? { width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT } : sizeNow;
        };

        const initialSize = getInitialSize();
        const initialData = updateNow === ABSENT ? ([] as uPlot.AlignedData) : updateNow.data;

        const instance = new uPlot(
          {
            ...current.options,
            ...initialSize,
            plugins,
          },
          initialData,
          container,
        );

        appliedUpdate = updateNow === ABSENT ? { data: initialData } : updateNow;
        appliedSize = initialSize;

        untrack(() => _props.onCreate)?.(instance, { seriesData: getSeriesData(instance) });

        setChart({ u: instance, autoResize: current.autoResize });

        // uPlot measures where the plot sits on the page when the pointer enters it and on window
        // scroll or resize. Children above the chart can move it in the middle of a hover (a
        // header that grows with the hovered value); without a re-measure the cursor lands off
        // by that shift. When this component's box changes size, drop uPlot's measurement so the
        // next pointer move takes a fresh one.
        const layoutObserver = new ResizeObserver(() => instance.syncRect(true));
        layoutObserver.observe(container.parentElement!);

        return () => {
          layoutObserver.disconnect();
          instance.destroy();
        };
      },
    },
    { name: "SolidUplot.create" },
  );

  createEffect(
    () => ({ current: chart(), next: size() }),
    {
      error: escalate,
      effect: ({ current, next }) => {
        if (!current || current.autoResize || next === ABSENT) return;
        if (next.width === appliedSize?.width && next.height === appliedSize?.height) return;
        appliedSize = next;
        current.u.setSize(next);
      },
    },
    { name: "SolidUplot.size" },
  );

  createEffect(
    () => chart(),
    (current) => {
      if (!current?.autoResize) return;

      const instance = current.u;
      let hasWarnedZeroHeight = false;

      const resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const { width, height } = entry.contentRect;

          if (height === 0 && !hasWarnedZeroHeight && DEV) {
            hasWarnedZeroHeight = true;
            console.warn(
              "[SolidUplot] autoResize observed 0px height. " +
                "Ensure the parent container has an explicit height " +
                "or is within a flex/grid layout that provides height.",
            );
          }

          instance.setSize({ width: Math.floor(width), height: Math.floor(height) });
        }
      });

      resizeObserver.observe(container);

      return () => {
        resizeObserver.disconnect();
      };
    },
    { name: "SolidUplot.autoResize" },
  );

  createEffect(
    () => ({ current: chart(), next: update() }),
    {
      error: escalate,
      effect: ({ current, next }) => {
        if (!current || next === ABSENT) return;
        if (next.data === appliedUpdate?.data && next.resetScales === appliedUpdate.resetScales) {
          return;
        }
        appliedUpdate = next;
        current.u.setData(next.data, next.resetScales);
      },
    },
    { name: "SolidUplot.data" },
  );

  // The chart exists only in the browser, after mount. Until then (and in server-rendered
  // markup) the container reserves the chart's size, so the page does not shift when it
  // mounts. Minimums, not sizes: uPlot's own title and legend add to the root's height.
  const reservedSize = () => {
    const current = size();
    // Async width/height still loading: the chart is drawn at the defaults meanwhile.
    const { width, height } =
      current === ABSENT ? { width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT } : current;
    return { "min-width": `${width}px`, "min-height": `${height}px` };
  };

  return (
    <ChartContext value={context}>
      <ChartInternalsContext value={internals}>
        <div
          id={`${_props.id}-root`}
          ref={_props.ref}
          class={["solid-uplot", _props.class]}
          style={{
            display: "flex",
            "flex-direction": _props.childrenPlacement === "top" ? "column" : "column-reverse",
            // When autoResize is enabled, fill the parent container
            ...(autoResize() && {
              width: "100%",
              height: "100%",
              "min-width": "0",
            }),
            ..._props.style,
          }}
        >
          {/* The safety net for children reading the chart before it exists: without it their wait
            would reach a <Loading> above this component, whose fallback would replace the
            chart's own container, so the chart could never be created. */}
          <Loading>{_props.children}</Loading>
          <div
            ref={(el) => (container = el)}
            class="solid-uplot-chart"
            style={{
              position: "relative",
              // When autoResize is enabled, use flex to fill remaining space.
              // flex-basis: 0 prevents content from dictating size (fixes infinite height bug).
              // min-width/min-height: 0 allow the chart to shrink freely within
              // the flex container. The parent must provide dimensions — if it
              // doesn't, the chart collapses to 0px (with a dev-mode warning).
              ...(autoResize()
                ? { flex: "1 1 0", "min-height": "0", "min-width": "0" }
                : reservedSize()),
            }}
          />
        </div>
      </ChartInternalsContext>
    </ChartContext>
  );
};
