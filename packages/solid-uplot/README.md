<p align="center">
  <img src="https://assets.solidjs.com/banner?project=solid-uplot&type=Ecosystem&background=tiles" alt="@dschz/solid-uplot banner" />
</p>

# @dschz/solid-uplot

[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![uPlot](https://img.shields.io/badge/uPlot-~1.6.32-orange)](https://github.com/leeoniya/uPlot)
[![npm](https://img.shields.io/npm/v/@dschz/solid-uplot?color=blue)](https://www.npmjs.com/package/@dschz/solid-uplot)
[![Bundle Size](https://img.shields.io/bundlephobia/minzip/@dschz/solid-uplot)](https://bundlephobia.com/package/@dschz/solid-uplot)
[![JSR](https://jsr.io/badges/@dschz/solid-uplot/score)](https://jsr.io/@dschz/solid-uplot)
[![CI](https://github.com/dsnchz/solid-uplot/actions/workflows/ci.yaml/badge.svg)](https://github.com/dsnchz/solid-uplot/actions/workflows/ci.yaml)
[![Discord](https://img.shields.io/badge/Discord-%235865F2.svg?logo=discord&logoColor=white)](https://discord.gg/6wkpXQCNn6)

> 💹 SolidJS wrapper for [uPlot](https://github.com/leeoniya/uPlot) — an ultra-fast, small footprint charting library for time-series data.

## ✨ Features

- ✅ Fully reactive SolidJS 2.0 wrapper around uPlot
- 🔌 Plugin system support with inter-plugin communication
- 🎯 Fine-grained control over chart lifecycle
- 💡 Lightweight and fast
- 💻 TypeScript support out of the box
- 🎨 Built-in plugins for tooltips, legends, cursor tracking, and series focusing
- 📱 Responsive sizing support with auto-resize capabilities
- ⏳ Async-ready: pass pending async data and options straight in, no `<Loading>` boundary needed
- 🖥️ Server-rendering ready: renders on the server and hydrates; the chart draws in the browser

## 📦 Installation

```bash
npm install solid-js @solidjs/web uplot @dschz/solid-uplot
pnpm install solid-js @solidjs/web uplot @dschz/solid-uplot
yarn add solid-js @solidjs/web uplot @dschz/solid-uplot
bun install solid-js @solidjs/web uplot @dschz/solid-uplot
```

Requires Solid 2.0 (`solid-js` and `@solidjs/web` `^2.0.0`) and `uplot ~1.6.32` (1.6.32 or a later 1.6.x; 1.7 is not supported yet), with `"jsx": "preserve"` and `"jsxImportSource": "@solidjs/web"` in your tsconfig. On Solid 1.x, use `@dschz/solid-uplot@^0.6` (see [Migrating from 0.6.x to 1.0](#-migrating-from-06x-to-10)).

`<SolidUplot>` imports uPlot's stylesheet (`uplot/dist/uPlot.min.css`) itself, so your bundler must handle CSS imports. Vite does; esbuild emits a separate `.css` file that your page has to link.

The [JSR package](https://jsr.io/@dschz/solid-uplot) (`npx jsr add @dschz/solid-uplot`, `deno add jsr:@dschz/solid-uplot`) is the same compiled browser build with the same API and types. JSR has no export conditions, so it lacks the `solid` condition that server rendering compiles from: for SSR, install from npm. Use 0.6.3 or later there: earlier JSR versions published uncompiled TypeScript source, which breaks in Node, Bun and Vite projects.

## 🎮 Live Demo

This repo ships with a **live, running playground** — a full showcase of every feature in the library. It's the fastest way to see `solid-uplot` in action and explore real, working examples of charts, plugins, responsive sizing, and external integrations.

### Running the Playground

```bash
git clone https://github.com/dsnchz/solid-uplot.git
cd solid-uplot

# Install dependencies
bun install

# Build library
bun run build

# Start the playground
bun start
```

The playground runs at `http://localhost:3000` and includes interactive demos for:

- All built-in plugins (tooltip, legend, focus series) on top of the built-in cursor tracking
- Responsive and auto-resize chart patterns
- Custom plugin development
- External component integration via the plugin bus

## 📁 Package Structure

This package provides three main export paths for different functionality:

### `@dschz/solid-uplot`

Core components and plugin system:

```tsx
import { SolidUplot, createPluginBus } from "@dschz/solid-uplot";
import type {
  ChildrenPlacement,
  CursorPluginMessage,
  CursorPluginMessageBus,
  OnCreateMeta,
  OnCursorMoveParams,
  SolidUplotOptions,
  SolidUplotPlugin,
  SolidUplotPluginBus,
  SolidUplotProps,
  UplotPluginFactory,
  UplotPluginFactoryContext,
} from "@dschz/solid-uplot";
```

### `@dschz/solid-uplot/plugins`

**Cursor tracking is built in.** Cursor position is the core primitive every chart plugin builds on, so `SolidUplot` installs it on every chart, ahead of all other plugins. Every plugin — built in or your own — can read `bus.data.cursor` (see [Built-in Cursor Tracking](#built-in-cursor-tracking)). There is no plugin to add; its message types (`CursorPluginMessage`, `CursorPluginMessageBus`) are exported from `@dschz/solid-uplot`.

This export path provides three plugins:

- `focusSeries`: transmits which series are visually emphasized
- `tooltip`: plugin that allows you to present a custom JSX tooltip around the cursor
- `legend`: plugin that allows you to present a custom JSX component as your legend over the canvas drawing area.

```tsx
import { tooltip, legend, focusSeries } from "@dschz/solid-uplot/plugins";
import type {
  FocusSeriesPluginMessage,
  FocusSeriesPluginMessageBus,
  FocusSeriesPluginOptions,
  SeriesFocusTarget,
  TooltipProps,
  TooltipPluginOptions,
  TooltipCursorPlacement,
  LegendProps,
  LegendPluginOptions,
  LegendPlacement,
} from "@dschz/solid-uplot/plugins";
```

### `@dschz/solid-uplot/utils`

Some convenience utility functions for getting certain bits of data from a `uPlot` instance (except for `getColorString` which translates a series' `stroke` or `fill` into a color value).

```tsx
import {
  getSeriesData,
  getCursorData,
  getColorString,
  getNewCalendarDayIndices,
} from "@dschz/solid-uplot/utils";
import type { SeriesDatum, CursorData, GetSeriesDataOptions } from "@dschz/solid-uplot/utils";
```

## 🚀 Quick Start

```tsx
import { For } from "solid-js";
import { SolidUplot } from "@dschz/solid-uplot";
import { tooltip, legend } from "@dschz/solid-uplot/plugins";
import type { TooltipProps, LegendProps } from "@dschz/solid-uplot/plugins";
import { getColorString } from "@dschz/solid-uplot/utils";

// Create a tooltip component
const MyTooltip = (props: TooltipProps) => (
  <div style={{ background: "white", padding: "8px", border: "1px solid #ccc" }}>
    <div>X: {props.cursor.xValue}</div>
    <For each={props.seriesData}>
      {(series) => {
        const value = props.u.data[series.seriesIdx]?.[props.cursor.idx];
        return (
          <div>
            {series.label}: {value}
          </div>
        );
      }}
    </For>
  </div>
);

// Create a legend component
const MyLegend = (props: LegendProps) => (
  <div style={{ background: "rgba(255,255,255,0.9)", padding: "8px" }}>
    <For each={props.seriesData}>
      {(series) => (
        <div style={{ display: "flex", "align-items": "center", gap: "4px" }}>
          <div
            style={{
              width: "12px",
              height: "12px",
              background: getColorString(series.stroke),
            }}
          />
          <span>{series.label}</span>
        </div>
      )}
    </For>
  </div>
);

const MyChart = () => {
  return (
    <SolidUplot
      data={[
        [0, 1, 2, 3], // x values
        [10, 20, 30, 40], // y values for series 1
        [15, 25, 35, 45], // y values for series 2
      ]}
      width={600}
      height={400}
      series={[
        {},
        { label: "Series 1", stroke: "#1f77b4" },
        { label: "Series 2", stroke: "#ff7f0e" },
      ]}
      plugins={[tooltip(MyTooltip), legend(MyLegend, { placement: "top-right", pxOffset: 12 })]}
    />
  );
};
```

No plugin bus and no cursor plugin needed: every chart tracks the cursor itself and gives its plugins a bus of its own. Create a bus with `createPluginBus()` only to share it between charts or with components outside the chart (see [Plugin Bus Architecture](#plugin-bus-architecture)).

## ⏳ Async Data

Pass async values straight in — no `<Loading>` boundary needed:

```tsx
import { createMemo } from "solid-js";

const data = createMemo(() => fetchSeries(range())); // returns a Promise

<SolidUplot series={series} data={data()} />;
```

- The chart is created right away and draws the data when it lands.
- A refetch keeps the previous data on screen until the new data arrives; use `isPending(() => data())` for your own "updating" indicator.
- Async chart options (`series`, `axes`, `scales`, ...) delay chart creation until they have all loaded; async `width` / `height` use their defaults until they load.
- The chart never suspends a surrounding `<Loading>`. Want a placeholder before the first data? Read the value under your own boundary: `<Loading fallback={<Spinner />}><Show when={data()}>{(d) => <SolidUplot data={d()} />}</Show></Loading>`.
- Don't gate the chart on `isPending` (`<Show when={!isPending(() => data())}>`): that unmounts it on every refetch and builds a new chart when the data lands. Show an "updating" indicator next to the chart instead.
- A rejected async prop (first load or refetch) throws to the nearest `<Errored>`, which replaces the chart with its fallback; `reset()` retries the failed source and brings the chart back with the new data. With no `<Errored>` boundary, Solid halts the app, as it does for any unhandled error, so wrap charts that take async props in one: `<Errored fallback={(err, reset) => <button onClick={reset}>Retry</button>}><SolidUplot data={data()} /></Errored>`.

## 📏 Responsive Sizing

For responsive charts that automatically adapt to container size changes, use the `autoResize` prop:

```tsx
<div style={{ width: "100%", height: "400px" }}>
  <SolidUplot
    autoResize={true}
    data={data}
    series={series}
    // Chart will automatically resize to fill the container
  />
</div>
```

For more advanced responsive patterns, you can use [`createElementSize`](https://github.com/solidjs-community/solid-primitives/tree/main/packages/resize-observer) from `@solid-primitives/resize-observer` (4.x supports Solid 2.0) for a signal-based approach:

```bash
npm install @solid-primitives/resize-observer
```

```tsx
import { createElementSize } from "@solid-primitives/resize-observer";

const ResponsiveChart = () => {
  let container!: HTMLDivElement;
  const size = createElementSize(() => container);

  return (
    <div style={{ width: "100%", height: "400px" }}>
      <div ref={container} style={{ width: "100%", height: "100%" }}>
        <SolidUplot data={data} width={size.width ?? 0} height={size.height ?? 0} series={series} />
      </div>
    </div>
  );
};
```

## 🖥️ Server-Side Rendering

`<SolidUplot>` works in server-rendered Solid 2.0 apps: `@solidjs/vite-plugin` with `ssr: true`, or its `start` mode. The plugin resolves the package's `solid` export condition and compiles the library for the server and the browser.

uPlot draws on a canvas and needs the DOM, so the chart itself is created in the browser:

- The server renders the wrapper (`id="${id}-root"`), your children and an empty chart container. With a fixed `width` and `height`, the container reserves that size, so the page does not shift when the chart mounts; with `autoResize`, it fills its parent.
- After hydration, the chart is created in that container. `onCreate`, `onCursorMove` and plugin factories (tooltip, legend, your own) run in the browser only.
- A chart without an `id` gets a generated one, and it is the same on the server and the client.

Without the `solid` condition (other server setups, or the JSR package), the prebuilt build is browser-only and must not render on the server. Load it with `clientOnly`:

```tsx
import { clientOnly } from "@solidjs/web";

const SolidUplot = clientOnly(() => import("@dschz/solid-uplot"), { export: "SolidUplot" });

<SolidUplot
  fallback={<div style={{ height: "300px" }} />}
  width={600}
  height={300}
  data={data()}
/>;
```

## 🔌 Enhanced Plugin System

The cornerstone feature of `SolidUplot` is its refined plugin system that enables extensible functionality and inter-plugin communication through a reactive message bus.

### Plugin Bus Architecture

The Plugin Bus System enables plugins to communicate with each other and external components through a reactive store. This architecture provides:

- **Type-safe communication**: All plugin messages are fully typed
- **Reactive updates**: Changes in plugin state automatically trigger updates
- **Decoupled components**: Plugins can interact without direct dependencies
- **Extensible**: Easy to add new plugins that integrate with existing ones

Every chart has a bus. A chart without a `pluginBus` prop creates its own, so plugins work on a single chart with no setup. Create one with `createPluginBus()` and pass it as `pluginBus` only to share plugin state between charts (mirrored focus, synced tooltips; see [Synced Charts](#synced-charts)) or to read and write it from components outside the chart (see [External Component Integration](#external-component-integration)).

### Built-in Cursor Tracking

Cursor position is the core primitive: tooltips, focus and your own plugins all need it. So it is not a plugin you add — `SolidUplot` installs cursor tracking on every chart, before any other plugin, and publishes it on the bus as `bus.data.cursor` (a `CursorPluginMessage`):

```tsx
bus.data.cursor.sourceId; // id of the chart the pointer is over (undefined when over none)
bus.data.cursor.state[chartId]; // CursorData for that chart (undefined when not over a point)
```

- `sourceId`: the id of the chart the pointer is currently over; `undefined` when it is over none of the charts sharing the bus.
- `state[plotId]`: the `CursorData` of each chart on the bus, keyed by chart id (`u.root.id`: the chart's `id` prop, or a generated one). `CursorData` holds `plotId`, `idx` (closest data index), `xValue`, `position` (`left`/`top` in CSS pixels, relative to the plotting area) and `visible`.

`bus.data.cursor` is always defined (`createPluginBus()` seeds it with `{ state: {} }`), and because cursor tracking runs first, a plugin's `setCursor` hook already sees the position for the event being handled:

```tsx
import type { UplotPluginFactory } from "@dschz/solid-uplot";

const logCursor: UplotPluginFactory = ({ bus }) => ({
  hooks: {
    setCursor: (u) => {
      const cursor = bus.data.cursor.state[u.root.id]; // CursorData | undefined
      if (cursor) console.log(cursor.idx, cursor.xValue, cursor.position);
    },
  },
});
```

### Built-in Plugins

#### Focus Series Plugin

Highlights series based on cursor proximity:

```tsx
import { focusSeries } from "@dschz/solid-uplot/plugins";
import type { FocusSeriesPluginMessageBus } from "@dschz/solid-uplot/plugins";

const focusPlugin = focusSeries({
  pxThreshold: 15, // Distance threshold for focusing (default: 5)
});
```

#### Tooltip Plugin

Renders custom tooltips with automatic positioning and overflow handling:

```tsx
import { type Component, For, Show } from "solid-js";
import { tooltip } from "@dschz/solid-uplot/plugins";
import type { TooltipProps } from "@dschz/solid-uplot/plugins";
import { getColorString } from "@dschz/solid-uplot/utils";

const MyTooltip: Component<TooltipProps> = (props) => {
  return (
    <div
      style={{
        background: "white",
        border: "1px solid #ccc",
        padding: "8px",
        "border-radius": "4px",
        "box-shadow": "0 2px 4px rgba(0,0,0,0.1)",
      }}
    >
      <div style={{ "font-weight": "bold", "margin-bottom": "8px" }}>X: {props.cursor.xValue}</div>
      <For each={props.seriesData}>
        {(series) => {
          const value = () => props.u.data[series.seriesIdx]?.[props.cursor.idx];
          return (
            <Show when={series.visible}>
              <div style={{ display: "flex", "align-items": "center", "margin-bottom": "4px" }}>
                <div
                  style={{
                    width: "10px",
                    height: "10px",
                    "border-radius": "50%",
                    "background-color": getColorString(series.stroke),
                    "margin-right": "6px",
                  }}
                />
                <span style={{ color: getColorString(series.stroke) }}>
                  {series.label}: {value()?.toFixed(2)}
                </span>
              </div>
            </Show>
          );
        }}
      </For>
    </div>
  );
};

const tooltipPlugin = tooltip(MyTooltip, {
  placement: "top-left", // "top-left" | "top-right" | "bottom-left" | "bottom-right"
  zIndex: 20,
});
```

#### Legend Plugin

Adds customizable legends with smart positioning and interactive features:

```tsx
import { type Component, For, Show } from "solid-js";
import { legend } from "@dschz/solid-uplot/plugins";
import type { LegendProps } from "@dschz/solid-uplot/plugins";
import { getColorString } from "@dschz/solid-uplot/utils";

const MyLegend: Component<LegendProps> = (props) => {
  // Access cursor data for interactive features
  const cursorVisible = () => props.bus.data.cursor.state[props.u.root.id]?.visible;

  return (
    <div
      style={{
        background: "white",
        border: "1px solid #ddd",
        "border-radius": "4px",
        padding: "8px",
        "box-shadow": "0 2px 4px rgba(0,0,0,0.1)",
        // Dim when tooltip is active
        opacity: cursorVisible() ? 0.6 : 1,
        transition: "opacity 200ms",
      }}
    >
      <div style={{ "font-weight": "bold", "margin-bottom": "8px" }}>Legend</div>
      <For each={props.seriesData}>
        {(series) => (
          <Show when={series.visible}>
            <div
              style={{
                display: "flex",
                "align-items": "center",
                gap: "6px",
                "margin-bottom": "4px",
              }}
            >
              <div
                style={{
                  width: "12px",
                  height: "12px",
                  "background-color": getColorString(series.stroke),
                  "border-radius": "2px",
                }}
              />
              <span style={{ "font-size": "14px" }}>{series.label}</span>
            </div>
          </Show>
        )}
      </For>
    </div>
  );
};

const legendPlugin = legend(MyLegend, {
  placement: "top-left", // "top-left" | "top-right"
  pxOffset: 8, // Distance from chart edges (default: 8)
  zIndex: 10,
});
```

**Legend Plugin Features:**

- **Simple positioning**: Only top-left or top-right corners to avoid axis conflicts
- **Size-constrained**: Legend cannot exceed chart drawing area dimensions
- **Layout-agnostic**: You control internal layout and styling
- **Non-interfering**: Designed to work harmoniously with chart interactions
- **Plugin bus integration**: Access cursor and focus data for smart interactions
- **Automatic cleanup**: Proper memory management and DOM cleanup

### Plugin Bus Type Safety

When you create a bus yourself (to share it), type it with the message types of the plugins that use it. The cursor state is always included, so it never needs to be listed:

```tsx
import { createPluginBus } from "@dschz/solid-uplot";
import type { FocusSeriesPluginMessageBus } from "@dschz/solid-uplot/plugins";

// Create a bus that includes all plugin message types (cursor state is built in)
const bus = createPluginBus<FocusSeriesPluginMessageBus>();

const MyChart = () => {
  return (
    <SolidUplot
      data={data}
      series={series}
      pluginBus={bus}
      plugins={[focusSeries(), tooltip(MyTooltip), legend(MyLegend)]}
    />
  );
};
```

### Creating Custom Plugins

The plugin system is open to extension. When authoring plugins for public consumption, follow this pattern:

```tsx
import type { UplotPluginFactory } from "@dschz/solid-uplot";

// 1. Define your plugin's message type
export type MyPluginMessage = {
  value: number;
  timestamp: number;
};

// 2. Define your plugin's message bus
export type MyPluginMessageBus = {
  myPlugin?: MyPluginMessage;
};

// 3. Export your plugin factory. Every chart passes a bus, and `bus.data.cursor` is
// always there, so the plugin needs no bus check and no cursor type.
export const myPlugin = (options = {}): UplotPluginFactory<MyPluginMessageBus> => {
  return ({ bus }) => ({
    hooks: {
      ready: () => {
        // Initialize plugin state. Solid 2.0 store setters take a function that edits a draft.
        bus.setData((s) => {
          s.myPlugin = { value: 0, timestamp: Date.now() };
        });
      },
      setCursor: (u) => {
        // The built-in cursor state is current for this event
        const cursor = bus.data.cursor.state[u.root.id];
        if (!cursor) return;

        // Edit the draft in place: derive a field from its previous value, update another
        bus.setData((s) => {
          if (!s.myPlugin) return;
          s.myPlugin.value += 1;
          s.myPlugin.timestamp = Date.now();
        });
      },
      destroy: () => {
        // Chart teardown runs inside Solid's disposal, where store writes are not allowed:
        // defer clearing the plugin state until it is over
        queueMicrotask(() => {
          bus.setData((s) => {
            delete s.myPlugin;
          });
        });
      },
    },
  });
};
```

Use it like a built-in plugin; a single chart needs no bus: `<SolidUplot data={data} series={series} plugins={[myPlugin()]} />`. To read `bus.data.myPlugin` from outside the chart, create the bus with `createPluginBus<MyPluginMessageBus>()` and pass it as `pluginBus`.

### App Context in Plugin UI

Tooltip and legend components render under the `<SolidUplot>` component's owner, so `useContext` inside them sees your app's providers (theme, i18n, stores, ...) like any other child component.

Plugin factories receive that owner as `ctx.owner`. A custom plugin that mounts Solid UI renders it under the owner to get the same behavior:

```tsx
import { render } from "@solidjs/web";
import { runWithOwner } from "solid-js";
import type { UplotPluginFactory } from "@dschz/solid-uplot";

export const overlay = (): UplotPluginFactory => {
  return ({ owner }) => {
    let dispose: (() => void) | undefined;

    return {
      hooks: {
        ready: (u) => {
          // <MyOverlay /> can call useContext and see the app's providers
          dispose = runWithOwner(owner ?? null, () => render(() => <MyOverlay />, u.over));
        },
        destroy: () => {
          dispose?.();
        },
      },
    };
  };
};
```

### External Component Integration

The plugin bus enables powerful integrations between charts and external components. When a component outside the chart reads or writes plugin state, create the bus yourself and pass it to both:

```tsx
import { createPluginBus } from "@dschz/solid-uplot";
import type { FocusSeriesPluginMessageBus } from "@dschz/solid-uplot/plugins";

// Created outside the chart so DataGrid can write to it
const bus = createPluginBus<FocusSeriesPluginMessageBus>();

// External component that can trigger series focus
const DataGrid = (props: { bus: typeof bus }) => {
  const handleRowHover = (seriesLabel: string) => {
    props.bus.setData((s) => {
      s.focusSeries = { sourceId: "data-grid", targets: [{ label: seriesLabel }] };
    });
  };

  return <table>{/* Grid implementation */}</table>;
};

// Chart and grid interact through shared bus
const MyDashboard = () => {
  return (
    <div>
      <DataGrid bus={bus} />
      <SolidUplot data={data} series={series} pluginBus={bus} plugins={[focusSeries()]} />
    </div>
  );
};
```

## 🔧 API Reference

### SolidUplot Component

```tsx
type SolidUplotEvents = {
  /** Callback fired when the uPlot instance is created */
  readonly onCreate?: (u: uPlot, meta: OnCreateMeta) => void;
  /** Callback fired when the cursor moves */
  readonly onCursorMove?: (params: OnCursorMoveParams) => void;
};

// Main component props (extends all uPlot.Options except plugins, width, height, data)
type SolidUplotProps<T extends Record<string, unknown> = Record<string, unknown>> =
  SolidUplotOptions<T> &
    SolidUplotEvents & {
      // ref, class and style apply to the outer wrapper div.solid-uplot (id `${id}-root`),
      // which holds the children and the chart's own div.solid-uplot-chart

      // Ref to the outer wrapper element
      ref?: JSX.Ref<HTMLDivElement>;

      // Classes for the outer wrapper, added after the default "solid-uplot"
      class?: string;

      // CSS styles for the outer wrapper (position is not accepted)
      style?: Omit<JSX.CSSProperties, "position">;

      // Enable automatic resizing to fit container (default: false)
      autoResize?: boolean;

      // Whether to reset scales when chart data is updated (default: true)
      resetScales?: boolean;

      // Where to place children components relative to the chart (default: "top")
      childrenPlacement?: "top" | "bottom";
    };

// Configuration options extending uPlot.Options with SolidJS enhancements
type SolidUplotOptions<T extends Record<string, unknown> = Record<string, unknown>> = Omit<
  uPlot.Options,
  "plugins" | "width" | "height" | "data"
> & {
  // Chart dimensions
  width?: number; // default: 600
  height?: number; // default: 300

  // Chart data
  data?: uPlot.AlignedData | number[][];

  // Plugin configuration
  plugins?: SolidUplotPlugin<T>[];
  // Optional: omit it and the chart uses its own bus. Pass one to share plugin
  // state between charts or with components outside the chart.
  pluginBus?: SolidUplotPluginBus<T>;
};

// Plugin type (can be standard uPlot plugin or factory function)
type SolidUplotPlugin<T extends Record<string, unknown> = Record<string, unknown>> =
  | uPlot.Plugin
  | UplotPluginFactory<T>;
```

Every prop that feeds the chart (`data`, `width`, `height` and the uPlot options) also accepts a pending async value; see [Async Data](#-async-data).

### Plugin Bus

```tsx
// Plugin bus: a Solid store. Every bus carries the built-in cursor state on top of T.
// `setData` is Solid 2.0's draft setter: bus.setData((s) => { s.myPlugin = { value: 1 }; })
type SolidUplotPluginBus<T extends Record<string, unknown> = Record<string, unknown>> = {
  readonly data: Store<T & CursorPluginMessageBus>;
  readonly setData: StoreSetter<T & CursorPluginMessageBus>;
};

// Create a plugin bus (seeded with `cursor: { state: {} }`)
const createPluginBus: <T extends Record<string, unknown> = Record<string, unknown>>(
  initialData?: Omit<T, "cursor"> & Partial<CursorPluginMessageBus>,
) => SolidUplotPluginBus<T>;

// Built-in cursor state, at `bus.data.cursor`
type CursorPluginMessage = {
  sourceId?: string; // id of the chart the pointer is over
  state: { [plotId: string]: CursorData | undefined };
};

type CursorPluginMessageBus = { cursor: CursorPluginMessage };

// Context passed to every plugin factory
type UplotPluginFactoryContext<T extends Record<string, unknown> = Record<string, unknown>> = {
  // The `pluginBus` prop, or the chart's own bus when none is passed. Always defined.
  readonly bus: SolidUplotPluginBus<T>;
  // Owner of the <SolidUplot> component: mount plugin UI under it to see app context
  readonly owner?: Owner | null;
};

// Plugin factory: receives the context, returns a standard uPlot plugin
type UplotPluginFactory<T extends Record<string, unknown> = Record<string, unknown>> = (
  ctx: UplotPluginFactoryContext<T>,
) => uPlot.Plugin;
```

### Built-in Plugin Options

```tsx
// Focus Series Plugin
const focusSeries = (
  options?: FocusSeriesPluginOptions,
): UplotPluginFactory<FocusSeriesPluginMessageBus>;

type FocusSeriesPluginOptions = {
  pxThreshold?: number; // default: 5
  unfocusedAlpha?: number; // default: 0.1
  focusedAlpha?: number; // default: 1
  rebuildPaths?: boolean; // default: false
  // Extra condition for applying bus focus on charts that are not the cursor source.
  // Its bus reads are tracked: reading cursor positions re-runs it on every move
  // (the chart still repaints only when its focused series change).
  shouldRedrawOnBusUpdate?: (params: {
    u: uPlot;
    cursor: CursorPluginMessage;
    focusSeries: FocusSeriesPluginMessage | undefined;
  }) => boolean;
};

// Tooltip Plugin
const tooltip = (
  Component: Component<TooltipProps>,
  options?: TooltipPluginOptions,
): UplotPluginFactory<FocusSeriesPluginMessageBus>;

type TooltipCursorPlacement = "top-left" | "top-right" | "bottom-left" | "bottom-right";

type TooltipPluginOptions = {
  placement?: TooltipCursorPlacement; // default: "top-left"
  fixed?: boolean; // fixed positioning, for charts in dialogs/modals (default: false)
  onPositionCalculated?: (
    position: { left: number; top: number },
    placement: TooltipCursorPlacement,
  ) => { left: number; top: number };
  id?: string; // default: `${chartId}-tooltip`
  class?: string;
  style?: JSX.CSSProperties;
  zIndex?: number; // default: 20
};

type TooltipProps = {
  u: uPlot;
  cursor: CursorData;
  seriesData: SeriesDatum[];
  focusedSeries?: FocusSeriesPluginMessage;
};

// Legend Plugin
const legend = (
  Component: Component<LegendProps>,
  options?: LegendPluginOptions,
): UplotPluginFactory<FocusSeriesPluginMessageBus>;

type LegendPlacement = "top-left" | "top-right";

type LegendPluginOptions = {
  placement?: LegendPlacement; // default: "top-left"
  pxOffset?: number; // default: 8
  id?: string; // default: `${chartId}-legend`
  class?: string;
  style?: JSX.CSSProperties;
  zIndex?: number; // default: 10
};

type LegendProps = {
  u: uPlot;
  seriesData: SeriesDatum[];
  bus: SolidUplotPluginBus<FocusSeriesPluginMessageBus>;
};
```

## 📚 Examples

### Basic Chart

```tsx
import { SolidUplot } from "@dschz/solid-uplot";

const BasicChart = () => {
  return (
    <SolidUplot
      data={[
        [0, 1, 2, 3],
        [10, 20, 30, 40],
        [15, 25, 35, 45],
      ]}
      width={600}
      height={400}
      scales={{
        x: { time: false },
      }}
      series={[
        {},
        { label: "Series 1", stroke: "#1f77b4" },
        { label: "Series 2", stroke: "#ff7f0e" },
      ]}
    />
  );
};
```

### Chart with All Plugins

```tsx
import { type Component, For } from "solid-js";
import { SolidUplot } from "@dschz/solid-uplot";
import { tooltip, legend, focusSeries } from "@dschz/solid-uplot/plugins";
import type { TooltipProps, LegendProps } from "@dschz/solid-uplot/plugins";
import { getColorString } from "@dschz/solid-uplot/utils";

const MyTooltip: Component<TooltipProps> = (props) => (
  <div style={{ background: "white", padding: "8px", border: "1px solid #ccc" }}>
    <div>Time: {new Date(props.cursor.xValue * 1000).toLocaleTimeString()}</div>
    <For each={props.seriesData}>
      {(series) => {
        const value = props.u.data[series.seriesIdx]?.[props.cursor.idx];
        return (
          <div style={{ color: getColorString(series.stroke) }}>
            {series.label}: {value?.toFixed(2)}
          </div>
        );
      }}
    </For>
  </div>
);

const MyLegend: Component<LegendProps> = (props) => {
  const cursorVisible = () => props.bus.data.cursor.state[props.u.root.id]?.visible;

  return (
    <div
      style={{
        background: "white",
        border: "1px solid #ddd",
        padding: "8px",
        opacity: cursorVisible() ? 0.6 : 1,
        transition: "opacity 200ms",
      }}
    >
      <For each={props.seriesData}>
        {(series) => (
          <div style={{ display: "flex", "align-items": "center", gap: "6px" }}>
            <div
              style={{
                width: "12px",
                height: "12px",
                background: getColorString(series.stroke),
              }}
            />
            <span>{series.label}</span>
          </div>
        )}
      </For>
    </div>
  );
};

// A single chart needs no plugin bus: it creates its own
const FullFeaturedChart = () => {
  return (
    <SolidUplot
      data={[
        [0, 1, 2, 3, 4, 5],
        [10, 20, 30, 40, 50, 60],
        [15, 25, 35, 45, 55, 65],
        [5, 15, 25, 35, 45, 55],
      ]}
      width={800}
      height={500}
      series={[
        {},
        { label: "Revenue", stroke: "#1f77b4" },
        { label: "Profit", stroke: "#ff7f0e" },
        { label: "Expenses", stroke: "#2ca02c" },
      ]}
      plugins={[
        focusSeries({ pxThreshold: 20 }),
        tooltip(MyTooltip, { placement: "top-right" }),
        legend(MyLegend, { placement: "top-left", pxOffset: 12 }),
      ]}
    />
  );
};
```

### Responsive Chart

```tsx
import { SolidUplot } from "@dschz/solid-uplot";
import { tooltip } from "@dschz/solid-uplot/plugins";
import type uPlot from "uplot";

// MyTooltip is the tooltip component from "Chart with All Plugins" above.
const data: uPlot.AlignedData = [
  [0, 1, 2, 3],
  [10, 20, 30, 40],
  [15, 25, 35, 45],
];
const series: uPlot.Series[] = [
  {},
  { label: "Series 1", stroke: "#1f77b4" },
  { label: "Series 2", stroke: "#ff7f0e" },
];

const ResponsiveChart = () => {
  return (
    <div style={{ width: "100%", height: "400px", border: "1px solid #ccc" }}>
      <SolidUplot autoResize={true} data={data} series={series} plugins={[tooltip(MyTooltip)]} />
    </div>
  );
};
```

### External Integration

```tsx
import { createPluginBus, SolidUplot } from "@dschz/solid-uplot";
import { focusSeries, type FocusSeriesPluginMessageBus } from "@dschz/solid-uplot/plugins";

// data and series as in "Responsive Chart" above.
const Dashboard = () => {
  // Created by the app, not the chart, so the buttons below can write focus to it
  const bus = createPluginBus<FocusSeriesPluginMessageBus>();

  const handleSeriesToggle = (seriesLabel: string) => {
    bus.setData((s) => {
      s.focusSeries = { sourceId: "external-control", targets: [{ label: seriesLabel }] };
    });
  };

  return (
    <div>
      <div>
        <button onClick={() => handleSeriesToggle("Series 1")}>Focus Series 1</button>
        <button onClick={() => handleSeriesToggle("Series 2")}>Focus Series 2</button>
      </div>
      <SolidUplot data={data} series={series} plugins={[focusSeries()]} pluginBus={bus} />
    </div>
  );
};
```

### Synced Charts

Charts that share a bus share plugin state: hovering one chart focuses the same series in all of them. Pair the shared bus with uPlot's cursor sync so every chart's cursor (and tooltip) follows along:

```tsx
import { SolidUplot, createPluginBus } from "@dschz/solid-uplot";
import { focusSeries, tooltip } from "@dschz/solid-uplot/plugins";
import type { FocusSeriesPluginMessageBus } from "@dschz/solid-uplot/plugins";
import type uPlot from "uplot";

// MyTooltip is the tooltip component from "Chart with All Plugins" above.
const series: uPlot.Series[] = [{}, { label: "Usage %", stroke: "#1f77b4" }];
const cpuData: uPlot.AlignedData = [
  [0, 1, 2, 3],
  [35, 52, 48, 61],
];
const memoryData: uPlot.AlignedData = [
  [0, 1, 2, 3],
  [62, 64, 71, 69],
];

const SyncedCharts = () => {
  // One bus for both charts, so focus is mirrored across them
  const bus = createPluginBus<FocusSeriesPluginMessageBus>();
  const plugins = [focusSeries(), tooltip(MyTooltip)];
  const cursor = { sync: { key: "dashboard" } };

  return (
    <div>
      <SolidUplot
        data={cpuData}
        series={series}
        cursor={cursor}
        pluginBus={bus}
        plugins={plugins}
      />
      <SolidUplot
        data={memoryData}
        series={series}
        cursor={cursor}
        pluginBus={bus}
        plugins={plugins}
      />
    </div>
  );
};
```

## 🔄 Migrating from 0.6.x to 1.0

1.0 is the Solid 2.0 release; 0.6.x is the last Solid 1 release. The components, plugins and plugin bus work as in 0.6: the changes below come from Solid 2.0, except the element ids.

**Requirements**

- `solid-js` and `@solidjs/web` `^2.0.0` are peer dependencies (was `solid-js >=1.6.0`): `npm install solid-js@^2 @solidjs/web@^2`.
- tsconfig: `"jsxImportSource": "@solidjs/web"`.
- `uplot >=1.6.32` is unchanged.
- Staying on Solid 1? Keep `@dschz/solid-uplot@^0.6`.

**Plugin bus writes use Solid 2.0's draft setter.** `bus.setData` is a Solid store setter, and Solid 2.0 replaced the path forms with one function argument that edits a draft (or returns a replacement value). Reading `bus.data` is unchanged.

```tsx
// 0.6.x
bus.setData("focusSeries", { sourceId: "data-grid", targets: [{ label: "Series 1" }] });

// 1.0
bus.setData((s) => {
  s.focusSeries = { sourceId: "data-grid", targets: [{ label: "Series 1" }] };
});
```

| 0.6.x                                           | 1.0                                                                |
| ----------------------------------------------- | ------------------------------------------------------------------ |
| `setData("focusSeries", { sourceId, targets })` | `setData((s) => { s.focusSeries = { sourceId, targets }; })`       |
| `setData("myPlugin", { value: 1 })` (merge)     | `setData((s) => { if (s.myPlugin) s.myPlugin.value = 1; })`        |
| `setData("myPlugin", "items", id, item)`        | `setData((s) => { if (s.myPlugin) s.myPlugin.items[id] = item; })` |
| `setData("myPlugin", "value", (p) => p + 1)`    | `setData((s) => { if (s.myPlugin) s.myPlugin.value += 1; })`       |
| `setData("myPlugin", undefined)`                | `setData((s) => { delete s.myPlugin; })`                           |

- Assigning an object replaces it; the 0.6.x object-at-a-path form merged. To merge, `Object.assign(s.myPlugin, { ... })`.
- Writes become visible on the next microtask: `bus.data` still shows the old value right after `setData` until Solid flushes (`flush()` from `solid-js` applies them now). The built-in cursor state is the exception inside uPlot's `setCursor` hooks: it is already current there.
- Write from event handlers, `onSettled`, plugin factories, or uPlot hooks. Writing from a component body, a memo, or an effect's compute function throws in Solid 2.0; seed initial values with `createPluginBus(initialData)`.
- In a custom plugin, a write from the `destroy` hook runs during teardown, where writes are not allowed: defer it with `queueMicrotask`.

**Types**

- `SolidUplotPluginBus["setData"]` is Solid's `StoreSetter` (was `SetStoreFunction`). In Solid 2.0, `Store` and `StoreSetter` come from `solid-js` (was `solid-js/store`).
- The bus message types (`CursorPluginMessage`, `FocusSeriesPluginMessage`) no longer mark their fields `readonly`, so drafts can assign them.

**Behavior changes**

- An explicit `undefined` prop overrides its default: `width={undefined}` no longer falls back to 600. Omit the prop to get the default.
- The chart is created after the component mounts and settles, not synchronously during the initial render. `onCreate` still fires once per chart; in tests, `await waitFor(...)` on it, and call `flush()` after setting a signal before asserting.
- Element ids derive from the chart's `id` (generated when not given), so several charts on a page no longer share ids: the wrapper is `${id}-root` (was `solid-uplot-root`), the tooltip `${id}-tooltip` (was `solid-uplot-tooltip-root`) and the legend `${id}-legend` (was `solid-uplot-legend-root`). Pass the tooltip/legend `id` option to keep a fixed id; select the wrapper by its `solid-uplot` class.

**New in 1.0**

- Async props: `data`, `width`, `height` and the chart options accept pending async values, with no `<Loading>` boundary (see [Async Data](#-async-data)).
- The package ships a `solid` export condition (the JSX-preserved source), so bundlers with Solid's compiler (`@solidjs/vite-plugin`) compile the library for your target; other tools keep using the prebuilt `import` build.
- Server-side rendering: the component renders on the server and hydrates, and the chart container reserves the chart's size (see [Server-Side Rendering](#️-server-side-rendering)).

### Coming from 0.5.x?

First apply the 0.6 changes, then the 1.0 changes above:

- **`cursor()` is gone: cursor tracking is built in.** Delete `cursor()` from your `plugins` arrays; the import no longer exists.
- Import `CursorPluginMessage` / `CursorPluginMessageBus` from `@dschz/solid-uplot` (they were in `@dschz/solid-uplot/plugins`). Every bus type includes the cursor state, so `createPluginBus<CursorPluginMessageBus & FocusSeriesPluginMessageBus>()` becomes `createPluginBus<FocusSeriesPluginMessageBus>()`.
- `bus.data.cursor` is always defined and plugin factories always receive a bus: drop `?.`, `if (bus.data.cursor)` and `if (!bus)` checks.
- `pluginBus` is optional: a single chart needs no bus. Keep passing one to share it between charts or with components outside the chart.
- `SolidUplotPluginBus<T>` is a named type (was `ReturnType<typeof createPluginBus<T>>`), and `FocusSeriesPluginOptions` is no longer generic: drop its type argument.

```tsx
// 0.5.x
const bus = createPluginBus<CursorPluginMessageBus & FocusSeriesPluginMessageBus>();
<SolidUplot
  data={data}
  series={series}
  pluginBus={bus}
  plugins={[cursor(), focusSeries(), tooltip(MyTooltip)]}
/>;

// 0.6.x and 1.0: no cursor(), and a single chart needs no bus
<SolidUplot data={data} series={series} plugins={[focusSeries(), tooltip(MyTooltip)]} />;
```

## 🤖 Agent Cheatsheet

[`llms.txt`](https://github.com/dsnchz/solid-uplot/blob/main/packages/solid-uplot/llms.txt) is a dense summary of the API and its Solid 2.0 conventions for coding agents. It ships in the npm package (`node_modules/@dschz/solid-uplot/llms.txt`).

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

Also check out the [Discord](https://discord.gg/6wkpXQCNn6) community.

## 📄 License

MIT
