import "uplot/dist/uPlot.min.css";

import type { JSX } from "@solidjs/web";
import {
  type Accessor,
  affects,
  createEffect,
  createMemo,
  createRoot,
  createSignal,
  createUniqueId,
  DEV,
  Errored,
  getOwner,
  isHydrating,
  isPending,
  latest,
  Loading,
  merge,
  omit,
  onCleanup,
  onSettled,
  type ParentProps,
  refresh,
  runWithOwner,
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
import { clearSelection, createSelectionPlugin } from "./selection.ts";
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
 * A rejected source still throws; see `settle` in the component.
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

type ChartConfig = {
  readonly options: object;
  readonly plugins: readonly unknown[];
  readonly bus: unknown;
  readonly autoResize: boolean | undefined;
};

/**
 * A new chart only when something changed: equal options re-derived from a refetched response
 * keep the chart. The bus is compared by reference, never by content.
 */
const sameConfig = (a: ChartConfig, b: ChartConfig) =>
  sameOption(a.options, b.options) &&
  sameItems(a.plugins, b.plugins) &&
  a.bus === b.bus &&
  a.autoResize === b.autoResize;

/** Each series' `show` (uPlot's default is shown), index for index. */
const visibilityOf = (series: unknown): readonly boolean[] =>
  Array.isArray(series) ? series.map((s) => !(isPlainObject(s) && s["show"] === false)) : [];

const sameVisibility = (a: readonly boolean[], b: readonly boolean[]) =>
  a.length === b.length && a.every((show, i) => show === b[i]);

/** The series with `show` left out: a visibility change alone is applied to the live chart. */
const withoutShow = (series: unknown): unknown =>
  Array.isArray(series)
    ? series.map((s) => {
        if (!isPlainObject(s) || !("show" in s)) return s;
        const { show: _show, ...rest } = s;
        return rest;
      })
    : series;

/** The options with each series' `show` set to the current visibility. */
const withVisibility = (options: uPlot.Options, visibility: readonly boolean[]): uPlot.Options => {
  if (!Array.isArray(options.series)) return options;
  return {
    ...options,
    series: options.series.map((s, i) => {
      const show = visibility[i];
      return show === undefined || (s?.show !== false) === show ? s : { ...s, show };
    }),
  };
};

/**
 * Reads a guard outside tracking, from an effect's apply phase: imperative code, not a
 * computation. A rejected guard throws on read; its last good value stands in.
 */
const peek = <V,>(guard: () => V, fallback: () => V): V => {
  try {
    return untrack(guard);
  } catch {
    return untrack(fallback);
  }
};

/** The x window a rebuilt chart inherits. */
type XWindow = {
  readonly key: string;
  readonly min: number;
  readonly max: number;
  /** The x scale's options it was shown under: a change to them means a new way of ranging. */
  readonly scaleOptions: unknown;
  /** The data it was shown over. */
  readonly data: uPlot.AlignedData | undefined;
};

/**
 * The chart's current x window (the axis uPlot drag-zooms by default). Read from the chart itself:
 * uPlot applies scale changes in a microtask, so a zoom can't be told apart from auto-ranging as
 * it happens. Carrying an un-zoomed window is harmless: with the same data it is the full extent,
 * and with new data it is only carried when `resetScales` is off, where uPlot keeps it too.
 */
const readXWindow = (
  u: uPlot,
  scaleOptions: unknown,
  data: uPlot.AlignedData | undefined,
): XWindow | undefined => {
  const key = u.series[0]?.scale ?? "x";
  const scale = u.scales[key];
  if (scale?.min == null || scale.max == null) return undefined;
  return { key, min: scale.min, max: scale.max, scaleOptions, data };
};

const ignore = (): void => {};

/** What an input reads as, while errors are handled, when its source was rejected. */
const FAILED: unique symbol = Symbol("failed");
type Failed = { readonly [FAILED]: true; readonly error: Accessor<unknown> };
const isFailed = (value: unknown): value is Failed =>
  typeof value === "object" && value !== null && FAILED in value;

/** One input's state, ranked: a chart's status is its inputs' highest. */
const STATUS_RANK: Record<ChartStatus, number> = { ready: 0, updating: 1, loading: 2, error: 3 };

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

  const generatedId = createUniqueId();
  const _props = merge(
    {
      id: generatedId,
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

  // One memo per prop. A prop holding a call compiles to a getter (`plugins={[focusSeries()]}` is
  // `get plugins() { return [focusSeries()] }`) that returns something new each time it runs. Read
  // together, every getter would re-run whenever any one prop's signals changed, and the fresh
  // results would recreate the chart; read apart, each re-runs only for its own signals.
  const options = chartOptions as Record<string, unknown>;
  const series = createMemo(() => _props.series as unknown, { name: "SolidUplot.series" });
  // `show` is applied to the live chart (see the visibility effect): the chart's series options
  // ignore it, so a visibility change alone keeps the chart.
  const seriesShape = createMemo(series, {
    equals: (a, b) => sameOption(withoutShow(a), withoutShow(b)),
    name: "SolidUplot.option.series",
  });
  const optionFields = new Map<string, Accessor<unknown>>([["series", seriesShape]]);
  // A key's memo is created on its first read, inside the config computation. It lives in this
  // scope, made up front (an owner of its own, so the component's hydration ids don't depend on
  // when a key is first read) and disposed with the component.
  const [optionScope, disposeOptionScope] = createRoot((dispose) => [getOwner(), dispose] as const);
  onCleanup(disposeOptionScope);
  const option = (key: string) => {
    let read = optionFields.get(key);
    if (!read) {
      read = runWithOwner(optionScope, () =>
        createMemo(() => options[key], { equals: sameOption, name: `SolidUplot.option.${key}` }),
      )!;
      optionFields.set(key, read);
    }
    return read();
  };
  const plugins = createMemo(() => _props.plugins as readonly unknown[], {
    equals: sameItems,
    name: "SolidUplot.plugins",
  });
  // The bus plugins get, and the one useUplot().bus forwards to: one evaluation of the prop, so an
  // inline `pluginBus={createPluginBus()}` is created once and both see the same bus.
  const currentBus = createMemo(() => _props.pluginBus ?? ownBus, { name: "SolidUplot.bus" });
  const autoResizeProp = createMemo(() => _props.autoResize, { name: "SolidUplot.autoResizeProp" });

  // Async-safe inputs (see createGuard). Everything in `config` is fixed for a chart's
  // lifetime, so a change recreates the chart; `size` and `update` go to the live chart.
  const config = createGuard(
    () => ({
      options: Object.fromEntries(
        Object.keys(chartOptions).map((key) => [key, option(key)]),
      ) as object,
      plugins: plugins(),
      bus: currentBus(),
      autoResize: autoResizeProp(),
    }),
    "config",
    sameConfig,
  );
  // Each series' `show`, applied with `setSeries` instead of a new chart.
  const visibility = createGuard(() => visibilityOf(series()), "visibility", sameVisibility);
  const size = createGuard(() => ({ width: _props.width, height: _props.height }), "size");
  const update = createGuard(
    () => ({ data: _props.data as uPlot.AlignedData, resetScales: _props.resetScales }),
    "data",
  );

  // The wrapper's own props: async-safe like the rest (defaults while pending).
  const presentation = createGuard(
    () => ({
      id: _props.id,
      class: _props.class,
      style: _props.style,
      childrenPlacement: _props.childrenPlacement,
    }),
    "presentation",
  );

  // `<LoadingOverlay error>`s mounted in this chart. While there is one ("handled"), a rejected
  // input is shown by it and the chart stays; otherwise it goes to <Errored>, as in 1.0.
  const [errorHandlers, setErrorHandlers] = createSignal(0, { name: "SolidUplot.errorHandlers" });
  const handled = () => errorHandlers() > 0;
  /** Error arm of the effects that read inputs: rethrown to <Errored> unless handled. */
  const routeError = (reason: unknown) => {
    if (untrack(errorHandlers) === 0) throw reason;
  };

  /**
   * An input as markup and status() read it.
   *
   * Unhandled (no `<LoadingOverlay error>`): straight from the guard, as before.
   *
   * Handled: through an error boundary around the guard, the primitive `<Errored>` is built on
   * (reached through `<Errored>` itself, called as the function a component is, so it runs on
   * solid-js's own runtime). A rejection reads as a FAILED value instead of throwing, and the
   * boundary recovers on its own when the input changes. A `catch` inside a computation can't do
   * this: a source that fails after succeeding marks the reader errored without re-running it.
   * `lastGood` keeps the value from before the failure, so the chart and markup keep it.
   */
  const settle = <V extends object>(guard: () => V | typeof ABSENT, name: string) => {
    // Created on first use (see `arm`): only charts that handle errors pay for them, and never on
    // the server or during hydration, where <Errored> renders instead of returning a value.
    let armed:
      | {
          /** The guard through the boundary: its value, or FAILED. */
          readonly caught: Accessor<V | typeof ABSENT | Failed>;
          /** The value from before a failure, kept while it lasts. */
          readonly lastGood: Accessor<V | typeof ABSENT>;
        }
      | undefined;
    const arm = () => {
      if (armed) return;
      runWithOwner(owner, () => {
        const boundary = Errored({
          get children() {
            return guard() as unknown as JSX.Element;
          },
          fallback: ((error: Accessor<unknown>) =>
            ({ [FAILED]: true, error }) satisfies Failed) as unknown as JSX.Element,
        }) as unknown as Accessor<V | typeof ABSENT | Failed>;
        const kept = createMemo<V | typeof ABSENT>(
          (previous) => {
            const current = boundary();
            return isFailed(current) ? (previous ?? ABSENT) : current;
          },
          { name: `SolidUplot.${name}.lastGood` },
        );
        armed = { caught: boundary, lastGood: kept };
      });
    };
    const failure = (): Failed | undefined => {
      const current = armed?.caught();
      return isFailed(current) ? current : undefined;
    };
    const value = () => (handled() && armed ? armed.lastGood() : guard());
    const state = (): ChartStatus => {
      // latest(), not a plain read: a memo that reads a refetching input and isPending() becomes
      // one more reader the refetch's frame waits on, which holds back the user's own isPending()
      // UI under their <Loading> (the hand-written overlay test).
      const absent = (handled() && armed ? latest(armed.lastGood) : latest(guard)) === ABSENT;
      // Inline, never through a memo of its own: a memo derived from isPending is part of the
      // held update, so its `true` would land only with the refetch (as `false`). It doesn't
      // throw for a rejected guard, and sees a refetch after a failure.
      if (isPending(guard)) return absent ? "loading" : "updating";
      if (handled() && failure()) return "error";
      return absent ? "loading" : "ready";
    };
    // refresh() re-runs the failed source upstream of the guard (the user's memo), shared by every
    // input that reads it: one request, where each boundary's reset() would send its own. On its
    // own it is a quiet re-ask; affects() makes it read as pending until it lands, so the error
    // gives way to "loading" / "updating" meanwhile. The boundary recovers when the guard has a
    // value again.
    const retry = () => {
      if (!untrack(failure)) return;
      affects(guard);
      // The guards are memos (refreshable); typed as plain accessors here.
      void refresh(guard as unknown as Parameters<typeof refresh>[0]).catch(ignore);
    };
    return {
      arm,
      value,
      error: () => failure()?.error(),
      failed: () => handled() && failure() !== undefined,
      state,
      retry,
    };
  };

  const inputs = {
    config: settle(config, "config"),
    size: settle(size, "size"),
    update: settle(update, "data"),
    presentation: settle(presentation, "presentation"),
  };
  const allInputs = Object.values(inputs);

  // The options a chart is built from: the guard, or its settled copy while errors are handled.
  // One memo with the options' equality, so neither switching between the two nor recovering
  // from an error rebuilds the chart unless the options changed.
  const chartConfig = createMemo(() => inputs.config.value(), {
    name: "SolidUplot.chartConfig",
    equals: (a, b) => a === b || (a !== ABSENT && b !== ABSENT && sameConfig(a, b)),
  });

  const autoResize = () => {
    const current = inputs.config.value();
    return current !== ABSENT && current.autoResize;
  };
  const look = () => {
    const current = inputs.presentation.value();
    return current === ABSENT
      ? { id: generatedId, class: undefined, style: undefined, childrenPlacement: "top" }
      : current;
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
  // Where the async inputs stand: the highest-ranked input state.
  const status = createMemo<ChartStatus>(
    () =>
      allInputs.reduce<ChartStatus>((worst, input) => {
        const state = input.state();
        return STATUS_RANK[state] > STATUS_RANK[worst] ? state : worst;
      }, "ready"),
    { name: "SolidUplot.status" },
  );
  const context: UplotContext = {
    u: uplot,
    data,
    pos,
    bus: bus as SolidUplotPluginBus,
    cursor: () => bus.data.cursor.state[uplot().root.id],
    selection: () => bus.data.selection.state[uplot().root.id],
    clearSelection: () => {
      const instance = untrack(chart)?.u;
      if (instance) clearSelection(instance);
    },
    status,
  };
  const internals = {
    instance: () => chart()?.u,
    container: () => container as HTMLDivElement | undefined,
    mounted: ready,
    optionsLoading: () => inputs.config.value() === ABSENT,
    // Called from onSettled (components may not write signals while they render). Deferred a
    // microtask, past a hydration pass (as chart creation is): the error boundaries are created
    // there, then errors count as handled. The release is deferred too: teardown may not write.
    handleErrors: () => {
      let state: "pending" | "active" | "released" = "pending";
      queueMicrotask(() => {
        if (state === "released") return;
        for (const input of allInputs) input.arm();
        state = "active";
        setErrorHandlers((n) => n + 1);
      });
      return () => {
        if (state === "active") queueMicrotask(() => setErrorHandlers((n) => n - 1));
        state = "released";
      };
    },
    error: () => allInputs.find((input) => input.failed())?.error(),
    retry: () => {
      for (const input of allInputs) input.retry();
    },
  };

  // What the live chart last received. The update effects skip values it already has —
  // notably the data and size it was just created with, which would otherwise redraw it.
  let appliedUpdate:
    | { readonly data: uPlot.AlignedData; readonly resetScales?: boolean }
    | undefined;
  let appliedSize: { readonly width: number; readonly height: number } | undefined;
  let appliedVisibility: readonly boolean[] = [];
  // The zoom of the chart being replaced, read as it is destroyed; the next chart inherits it.
  let carriedZoom: XWindow | undefined;
  // The data last sent to the chart, and the data its scales were last committed for. uPlot applies
  // a data update's scales in a microtask, so for a moment the window shown is still the previous
  // data's: the window a rebuild inherits is compared by the data it belongs to.
  let sentData: uPlot.AlignedData | undefined;
  let windowData: uPlot.AlignedData | undefined;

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
      const current = chartConfig();
      return ready() && current !== ABSENT ? current : undefined;
    },
    {
      error: routeError,
      effect: (current) => {
        if (!current) return;

        // Plugin factories may perform side effects (e.g. initializing plugin bus
        // state), so they are invoked here in the apply phase — never in a
        // tracked computation, where writes are illegal in Solid 2.0.
        // Cursor tracking is installed first on every chart, so every other plugin can read
        // `bus.data.cursor` — including during the same uPlot hook cascade.
        const plugins: uPlot.Plugin[] = [
          createCursorPlugin(current.bus),
          createSelectionPlugin(current.bus),
          ...current.plugins.map((plugin) =>
            typeof plugin === "function" ? plugin({ bus: current.bus, owner }) : plugin,
          ),
        ];

        plugins.push(
          createChartSignalsPlugin({
            layout: () => {
              windowData = sentData;
              setLayout((n) => n + 1);
            },
            data: () => setDataRevision((n) => n + 1),
          }),
        );

        // Always installed, reading the current callback on each move: swapping or adding
        // `onCursorMove` changes what it calls, not the chart.
        plugins.push(createCursorMovePlugin(() => untrack(() => _props.onCursorMove)));

        // The current size and data: a never-loaded value reads ABSENT and a refetching one keeps
        // its previous value. A rejected one throws on read; the last good value stands in.
        const sizeNow = peek(size, inputs.size.value);
        const updateNow = peek(update, inputs.update.value);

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

        // The series as they are shown now: `current` keeps the series a visibility change
        // alone left it with (see seriesShape).
        const visibilityNow = peek(visibility, (): typeof ABSENT => ABSENT);
        const builtOptions =
          visibilityNow === ABSENT
            ? (current.options as uPlot.Options)
            : withVisibility(current.options as uPlot.Options, visibilityNow);
        appliedVisibility = visibilityOf(builtOptions.series);

        const instance = new uPlot(
          {
            ...builtOptions,
            ...initialSize,
            plugins,
          },
          initialData,
          container,
        );

        // A rebuild (an options change) keeps the x zoom, unless the x scale's own options changed
        // (a new way of ranging x) or new data arrives with it while `resetScales` is on (a data
        // update resets the zoom too).
        const zoom = carriedZoom;
        carriedZoom = undefined;
        const resetScales = updateNow === ABSENT || updateNow.resetScales !== false;
        const optionsOf = (key: string) => (current.options as uPlot.Options).scales?.[key];
        if (
          zoom &&
          instance.scales[zoom.key] &&
          sameOption(zoom.scaleOptions, optionsOf(zoom.key)) &&
          (initialData === zoom.data || !resetScales)
        ) {
          instance.setScale(zoom.key, { min: zoom.min, max: zoom.max });
        }

        appliedUpdate = updateNow === ABSENT ? { data: initialData } : updateNow;
        appliedSize = initialSize;
        sentData = windowData = initialData;

        untrack(() => _props.onCreate)?.(instance, { seriesData: getSeriesData(instance) });

        setChart({ u: instance, autoResize: current.autoResize });

        // uPlot measures where the plot sits on the page when the pointer enters it and on window
        // scroll or resize. Children above the chart can move it in the middle of a hover (a
        // header that grows with the hovered value); without a re-measure the cursor lands off
        // by that shift. When this component's box changes size, drop uPlot's measurement so the
        // next pointer move takes a fresh one.
        const layoutObserver = new ResizeObserver(() => instance.syncRect(true));
        layoutObserver.observe(container.parentElement!);

        const xKey = instance.series[0]?.scale ?? "x";
        return () => {
          carriedZoom = readXWindow(instance, optionsOf(xKey), windowData);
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
      error: routeError,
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

  // A series' `show` changed: apply it to the live chart. Only series whose prop changed are
  // touched, so a series hidden from code (a custom legend's `setSeries`) stays hidden.
  createEffect(
    // Reads visibility only once there is a chart: options landing before it (async) would
    // otherwise run this twice, once for them and again when the chart they build appears.
    () => {
      const current = chart();
      return current && { current, next: visibility() };
    },
    {
      error: routeError,
      effect: (value) => {
        if (!value || value.next === ABSENT) return;
        const { current, next } = value;
        const previous = appliedVisibility;
        appliedVisibility = next;
        // Series 0 is the x values: it has no visibility.
        for (let i = 1; i < next.length; i++) {
          if (next[i] !== previous[i] && current.u.series[i]) {
            current.u.setSeries(i, { show: next[i] });
          }
        }
      },
    },
    { name: "SolidUplot.visibility" },
  );

  createEffect(
    () => ({ current: chart(), next: update() }),
    {
      error: routeError,
      effect: ({ current, next }) => {
        if (!current || next === ABSENT) return;
        if (next.data === appliedUpdate?.data && next.resetScales === appliedUpdate.resetScales) {
          return;
        }
        appliedUpdate = next;
        sentData = next.data;
        current.u.setData(next.data, next.resetScales);
      },
    },
    { name: "SolidUplot.data" },
  );

  // The chart exists only in the browser, after mount. Until then (and in server-rendered
  // markup) the container reserves the chart's size, so the page does not shift when it
  // mounts. Minimums, not sizes: uPlot's own title and legend add to the root's height.
  const reservedSize = () => {
    const current = inputs.size.value();
    // Async width/height still loading: the chart is drawn at the defaults meanwhile.
    const { width, height } =
      current === ABSENT ? { width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT } : current;
    return { "min-width": `${width}px`, "min-height": `${height}px` };
  };

  return (
    <ChartContext value={context}>
      <ChartInternalsContext value={internals}>
        <div
          id={`${look().id}-root`}
          ref={_props.ref}
          class={["solid-uplot", look().class]}
          style={{
            display: "flex",
            "flex-direction": look().childrenPlacement === "top" ? "column" : "column-reverse",
            // When autoResize is enabled, fill the parent container
            ...(autoResize() && {
              width: "100%",
              height: "100%",
              "min-width": "0",
            }),
            ...look().style,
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
