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

[![A live latency chart made with solid-uplot](https://raw.githubusercontent.com/dsnchz/solid-uplot/HEAD/assets/solid-uplot-playground.png)](https://dsnchz.github.io/solid-uplot/)

**[Try it live](https://dsnchz.github.io/solid-uplot/)**

## ✨ Features

- ✅ Fully reactive SolidJS 2.0 wrapper around uPlot
- 🧩 Chart UI as JSX: `<TooltipOverlay>`, `<LegendOverlay>`, and annotations placed by data value (`<HLine>`, `<VLine>`, `<Band>`, `<Marker>`, `<Overlay>`), with no uPlot hook code
- 🔌 Plugin system with a reactive bus for inter-plugin communication
- 🎯 Fine-grained control over chart lifecycle
- 💡 Lightweight and fast
- 💻 TypeScript support out of the box
- 🎨 Built-in cursor tracking and series focusing (`focusSeries`)
- 📱 Responsive sizing support with auto-resize capabilities
- ⏳ Async-ready: pass pending async data and options straight in, no `<Loading>` boundary needed
- 🌀 Loading and error states on the chart: `<LoadingOverlay>` shows a spinner while data loads, a badge while it refetches, and an error with retry when it fails, while the chart stays mounted with its last good data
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

The **[live playground](https://dsnchz.github.io/solid-uplot/)** is a full showcase of every feature in the library. It's the fastest way to see `solid-uplot` in action and explore real, working examples of charts, plugins, responsive sizing, and external integrations. It's deployed from `main`, so it shows the latest code.

### Running the Playground Locally

```bash
git clone https://github.com/dsnchz/solid-uplot.git
cd solid-uplot

# Install dependencies
bun install

# Build library
bun run build

# Start the playground
bun dev
```

The playground runs at `http://localhost:3000` and includes interactive demos for:

- Chart UI as components: tooltip, legend, overlays and annotations (the **Overlays** page)
- Async data: loading, refetch and error states with `<LoadingOverlay>`, with adjustable latency and a forced failure (the **Async Data** page)
- The built-in plugins (focus series, plus the deprecated tooltip and legend plugins) on top of the built-in cursor tracking
- Responsive and auto-resize chart patterns
- Custom plugin development
- External component integration via the plugin bus

## 📁 Package Structure

This package provides three main export paths for different functionality:

### `@dschz/solid-uplot`

The chart, the chart UI components, and the plugin system:

```tsx
import {
  SolidUplot,
  useUplot,
  TooltipOverlay,
  LegendOverlay,
  Overlay,
  HLine,
  VLine,
  Band,
  Marker,
  LoadingOverlay,
  createPluginBus,
} from "@dschz/solid-uplot";
import type {
  BandProps,
  ChartStatus,
  ChildrenPlacement,
  CursorPluginMessage,
  CursorPluginMessageBus,
  HLineProps,
  LegendOverlayProps,
  LoadingOverlayProps,
  MarkerProps,
  OnCreateMeta,
  OnCursorMoveParams,
  OverlayProps,
  SolidUplotOptions,
  SolidUplotPlugin,
  SolidUplotPluginBus,
  SolidUplotProps,
  TooltipOverlayProps,
  UplotContext,
  UplotPluginFactory,
  UplotPluginFactoryContext,
  UplotPositions,
  VLineProps,
} from "@dschz/solid-uplot";
```

`<TooltipOverlay>` and `<LegendOverlay>` were named `<Tooltip>` and `<Legend>` in 1.1 and 1.2. The old names (and `TooltipComponentProps`, `LegendComponentProps`) are still exported as deprecated aliases of the same components, and will be removed in 2.0.

### `@dschz/solid-uplot/plugins`

**Cursor tracking is built in.** Cursor position is the core primitive every chart plugin builds on, so `SolidUplot` installs it on every chart, ahead of all other plugins. Every plugin — built in or your own — can read `bus.data.cursor` (see [Built-in Cursor Tracking](#built-in-cursor-tracking)). There is no plugin to add; its message types (`CursorPluginMessage`, `CursorPluginMessageBus`) are exported from `@dschz/solid-uplot`. Selection tracking is built in the same way (`bus.data.selection`, read with [`selection()`](#selection)); its types (`SelectionData`, `SelectionRange`, `SelectionPluginMessage`, `SelectionPluginMessageBus`) are exported too.

This export path provides three plugins:

- `focusSeries`: transmits which series are visually emphasized
- `tooltip` (**deprecated**: use [`<TooltipOverlay>`](#tooltipoverlay)): a custom JSX tooltip around the cursor
- `legend` (**deprecated**: use [`<LegendOverlay>`](#legendoverlay)): a custom JSX legend over the plotting area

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
import { LegendOverlay, SolidUplot, TooltipOverlay, useUplot } from "@dschz/solid-uplot";
import { getColorString, getSeriesData } from "@dschz/solid-uplot/utils";

// Tooltip content: the cursor and the chart both come from useUplot()
const MyTooltip = () => {
  const { u, data, cursor } = useUplot();
  const idx = () => cursor()!.idx; // always defined inside <TooltipOverlay>
  return (
    <div style={{ background: "white", padding: "8px", border: "1px solid #ccc" }}>
      <div>X: {data()[0][idx()]}</div>
      <For each={getSeriesData(u())}>
        {(series) => (
          <div>
            {series.label}: {data()[series.seriesIdx]?.[idx()]}
          </div>
        )}
      </For>
    </div>
  );
};

// Legend content
const MyLegend = () => {
  const { u } = useUplot();
  return (
    <div style={{ background: "rgba(255,255,255,0.9)", padding: "8px" }}>
      <For each={getSeriesData(u())}>
        {(series) => (
          <div style={{ display: "flex", "align-items": "center", gap: "4px" }}>
            <div
              style={{ width: "12px", height: "12px", background: getColorString(series.stroke) }}
            />
            <span>{series.label}</span>
          </div>
        )}
      </For>
    </div>
  );
};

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
    >
      <TooltipOverlay>
        <MyTooltip />
      </TooltipOverlay>
      <LegendOverlay placement="top-right" pxOffset={12}>
        <MyLegend />
      </LegendOverlay>
    </SolidUplot>
  );
};
```

No plugin bus and no cursor plugin needed: every chart tracks the cursor itself and has a bus of its own. Create a bus with `createPluginBus()` only to share it between charts or with components outside the chart (see [Plugin Bus Architecture](#plugin-bus-architecture)).

### With async data

Pass the pending value straight in, and let `<LoadingOverlay>` show the wait and any failure on the chart:

```tsx
import { createMemo, createSignal } from "solid-js";
import { LoadingOverlay, SolidUplot } from "@dschz/solid-uplot";

const LatencyChart = () => {
  const [range, setRange] = createSignal("1h");
  // fetchLatency(range) returns a Promise of the chart's data: no <Loading> boundary needed
  const data = createMemo(() => fetchLatency(range()));

  return (
    <SolidUplot data={data()} series={[{}, { label: "p95 (ms)", stroke: "#2563eb" }]}>
      <LoadingOverlay
        updating={<span class="badge">Updating…</span>}
        error={(err, retry) => (
          <button onClick={retry}>Couldn't load ({String(err())}). Retry</button>
        )}
        delay={200}
      >
        <span class="spinner" />
      </LoadingOverlay>
    </SolidUplot>
  );
};
```

The chart mounts at once with its axes. The spinner covers the plotting area until the first data lands; changing `range()` refetches, with the badge over the previous data; a failed fetch shows the error over the last good data instead of replacing the chart. See [Loading overlay](#loading-overlay).

## 🧩 Chart UI as Components

Tooltips, legends and annotations are JSX children of `<SolidUplot>`. They read the chart through `useUplot()`, follow zoom and resize, and reach your app's context and state like any other component. Showing or hiding one (`<Show>`) leaves the chart alone; changing the `plugins` array recreates it.

### `useUplot()`

```tsx
const { u, data, pos, bus, cursor, selection, clearSelection, status } = useUplot();
```

| Property           | What it is                                                                                                                                                          | Reactive?                                                                                                                                                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `u()`              | The current uPlot instance                                                                                                                                          | The accessor changes when the chart is created or recreated. The instance itself is **not** reactive: uPlot mutates it internally, so reading `u().data` or `u().scales` in a computation does not re-run it on a change. |
| `data()`           | The chart's data (`u().data`)                                                                                                                                       | Re-runs on every uPlot `setData`, including in-place updates that pass the same arrays. Not on cursor moves.                                                                                                              |
| `pos`              | Data-to-pixel positions: `pos.x(value)`, `pos.y(value, scaleKey?)`, `pos.width`, `pos.height`, `pos.scale(key)` (CSS pixels relative to the plotting area)          | Re-run on zoom and resize. Not on cursor moves.                                                                                                                                                                           |
| `bus`              | The plugin bus: cursor state, focus, your plugins' messages                                                                                                         | A reactive store, updated field by field.                                                                                                                                                                                 |
| `cursor()`         | This chart's cursor (`idx`, `xValue`, `position`), or `undefined` while the pointer is not over a data point. Shorthand for `bus.data.cursor.state[u().root.id]`    | Re-runs as the cursor moves. Waits for the chart, like `u()`.                                                                                                                                                             |
| `selection()`      | This chart's drag-select rectangle: `x` (and `y` per scale) in data values, its pixels, and `dragging`; `undefined` when there is none. See [Selection](#selection) | Re-runs while dragging, on release, and when a resize or zoom moves the rectangle. Waits for the chart, like `u()`.                                                                                                       |
| `clearSelection()` | Clears the selection: the drawn rectangle and `selection()`                                                                                                         | A function; a no-op before the chart exists.                                                                                                                                                                              |
| `status()`         | Where the chart's async inputs stand: `"loading"`, `"updating"`, `"error"` or `"ready"` (see [Loading overlay](#loading-overlay))                                   | Re-runs when that changes. Never waits.                                                                                                                                                                                   |

Destructure once: every property stays correct for the component's lifetime, including when the chart is recreated. `useUplot()` works anywhere inside `<SolidUplot>` and throws outside it.

**Before the chart exists.** uPlot is created after the first render, in the browser. Reads of `u()`, `data()`, `pos`, `cursor()` and `selection()` wait for it, the Solid 2 way: the nearest `<Loading>` shows its fallback meanwhile. `bus` and `status()` never wait.

```tsx
import { Loading } from "solid-js";

const PointCount = () => {
  const { data } = useUplot();
  return <p>{data()[0].length} points</p>;
};

<SolidUplot data={data} series={series}>
  {/* Doesn't read the chart: renders at once, and on the server. */}
  <h2>p95 latency</h2>

  {/* Reads the chart: its own <Loading> keeps it from holding back the <h2>. */}
  <Loading fallback={<p>…</p>}>
    <PointCount />
  </Loading>

  {/* <TooltipOverlay>, <LegendOverlay>, <Overlay> and the annotations have their own boundary. */}
  <HLine y={300} />
</SolidUplot>;
```

- `<SolidUplot>` wraps its children in a `<Loading>` (no fallback). A child that reads the chart without a boundary of its own shares that one, so its siblings wait with it.
- A `<Loading>` above `<SolidUplot>` is safe: chart reads never reach it.
- On the server no chart is created: children that read it render their fallback, and the browser renders them after hydration.

### `<TooltipOverlay>`

```tsx
import { For } from "solid-js";
import { SolidUplot, TooltipOverlay, useUplot } from "@dschz/solid-uplot";
import { getColorString, getSeriesData } from "@dschz/solid-uplot/utils";

const MyTooltip = () => {
  const { u, data, cursor } = useUplot();
  const idx = () => cursor()!.idx; // always defined inside <TooltipOverlay>
  return (
    <div style={{ background: "white", border: "1px solid #ccc", padding: "8px" }}>
      <For each={getSeriesData(u())}>
        {(series) => (
          <div style={{ color: getColorString(series.stroke) }}>
            {series.label}: {data()[series.seriesIdx]?.[idx()]}
          </div>
        )}
      </For>
    </div>
  );
};

<SolidUplot data={data} series={series}>
  <TooltipOverlay placement="top-right">
    <MyTooltip />
  </TooltipOverlay>
</SolidUplot>;
```

- Shows while the cursor is over a data point and follows it.
- Sits next to the cursor at `placement` (`"top-left"` by default, `"top-right"`, `"bottom-left"`, `"bottom-right"`) and flips to stay in the viewport. It renders in the chart's root, so it isn't clipped to the plotting area, and ignores the pointer.
- `fixed` positions it in viewport coordinates, for charts in dialogs and other fixed contexts. `onPositionCalculated` adjusts or replaces the position.
- Children: JSX that reads the chart and the cursor with `useUplot()`. `cursor()` is typed as possibly `undefined` (elsewhere the pointer may be off the chart), but inside `<TooltipOverlay>` it is always defined, hence the `!`.
- Or a function of the cursor, whose accessor is typed as always defined (`idx`, `xValue`, `position`):

```tsx
<TooltipOverlay>{(cursor) => <span>x = {cursor().xValue}</span>}</TooltipOverlay>
```

#### Events under the crosshair

The tooltip's cursor is `useUplot().cursor()`, narrowed to defined while the tooltip shows. Any chart child can read it, not only the tooltip. Event markers that light up as the crosshair reaches them, and a tooltip that lists the events under it, read the same cursor:

```tsx
import { For } from "solid-js";
import { Marker, SolidUplot, TooltipOverlay, useUplot } from "@dschz/solid-uplot";

const events = [
  { time: deployTime, value: 42, label: "Deploy v2.3" },
  { time: alertTime, value: 88, label: "Alert fired" },
];

/** True while this chart's crosshair is within 6px of x value `x`. */
const useNearCursor = () => {
  const { cursor, pos } = useUplot();
  return (x: number) => {
    const current = cursor();
    return current != null && Math.abs(pos.x(x) - current.position.left) <= 6;
  };
};

const EventDot = (props: { time: number }) => {
  const near = useNearCursor();
  return <span class={["dot", near(props.time) && "active"]} />;
};

const EventsHere = () => {
  const near = useNearCursor();
  return <For each={events.filter((e) => near(e.time))}>{(e) => <div>{e.label}</div>}</For>;
};

<SolidUplot data={data} series={series}>
  <For each={events}>
    {(e) => (
      <Marker x={e.time} y={e.value}>
        <EventDot time={e.time} />
      </Marker>
    )}
  </For>
  <TooltipOverlay>
    <EventsHere />
  </TooltipOverlay>
</SolidUplot>;
```

- Compare pixels, not values. `cursor.xValue` is the x of the nearest sample, so an event between two samples never equals it.
- `pos` follows zoom, so the match stays right when the scale changes under a still crosshair: the end of a drag-zoom, or streaming data moving the x range.
- The marker needs no pointer events to light up: it reads the cursor, it doesn't listen for the mouse.

### `<LegendOverlay>`

```tsx
import { For } from "solid-js";
import { LegendOverlay, SolidUplot, useUplot } from "@dschz/solid-uplot";
import { getColorString, getSeriesData } from "@dschz/solid-uplot/utils";

const MyLegend = () => {
  const { u } = useUplot();
  return (
    <div style={{ background: "white", border: "1px solid #ddd", padding: "8px" }}>
      <For each={getSeriesData(u())}>
        {(series) => (
          <div style={{ display: "flex", "align-items": "center", gap: "6px" }}>
            <div
              style={{ width: "12px", height: "12px", background: getColorString(series.stroke) }}
            />
            <span>{series.label}</span>
          </div>
        )}
      </For>
    </div>
  );
};

<SolidUplot data={data} series={series}>
  <LegendOverlay placement="top-right" pxOffset={12}>
    <MyLegend />
  </LegendOverlay>
</SolidUplot>;
```

- Sits in the `"top-left"` (default) or `"top-right"` corner of the plotting area, `pxOffset` (8) in from its edges.
- Never larger than the plotting area, on every resize; it scrolls when its content is bigger.
- Ignores the pointer: give interactive items `pointer-events: auto`.

### Annotations: `<HLine>`, `<VLine>`, `<Band>`, `<Marker>`

UI placed by data value. Each follows zoom and resize and is clipped to the plotting area when its value is out of view.

```tsx
import { Band, HLine, Marker, SolidUplot, VLine } from "@dschz/solid-uplot";

<SolidUplot data={data} series={series}>
  {/* A shaded x range, behind the series */}
  <Band x1={incident.start} x2={incident.end} fill="rgba(239, 68, 68, 0.15)" />

  {/* A threshold line with a label */}
  <HLine y={300} stroke="#f59e0b" width={2} dashed>
    <span style={{ position: "absolute", right: "4px", top: "-18px" }}>SLO 300 ms</span>
  </HLine>

  {/* An event marker */}
  <VLine x={deploy.time} stroke="#9ca3af" />

  {/* Content centred on a data point */}
  <Marker x={peak.time} y={peak.value}>
    <span class="dot" />
  </Marker>
</SolidUplot>;
```

| Component  | Places                                                       | Props                                                                                                       |
| ---------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `<HLine>`  | a horizontal line at `y`                                     | `y`, `scale` (y scale, default `"y"`), `stroke` (default `currentColor`), `width` (1), `dashed`             |
| `<VLine>`  | a vertical line at `x`                                       | `x`, `stroke`, `width`, `dashed`                                                                            |
| `<Band>`   | a shaded x range (`x1`, `x2`), y range (`y1`, `y2`), or both | bounds in either order, `scale`, `fill` (default `rgba(128, 128, 128, 0.15)`); behind the series by default |
| `<Marker>` | its children, centred on (`x`, `y`)                          | `x`, `y`, `scale`                                                                                           |

All take `layer` (`"over"` above the series, `"under"` behind them), `class`, `style`, and children (a label on the line or band, the marker's content).

### `<Overlay>`

Anything else, placed with `pos`. The annotations are built on it.

```tsx
import { For } from "solid-js";
import { Overlay, SolidUplot } from "@dschz/solid-uplot";

<SolidUplot data={data} series={series}>
  {/* A function child receives pos */}
  <Overlay>
    {(pos) => (
      <For each={events}>
        {(event) => (
          <div class="event" style={{ position: "absolute", left: `${pos.x(event.time)}px` }} />
        )}
      </For>
    )}
  </Overlay>

  {/* Plain children read the chart with useUplot() */}
  <Overlay layer="under">
    <MyBackdrop />
  </Overlay>
</SolidUplot>;
```

- The layer covers exactly the plotting area and clips to it. `layer="under"` draws behind the series.
- It ignores the pointer. Give an element `pointer-events: auto` to make it clickable. Pressing or dragging on it never starts uPlot's drag-to-zoom: uPlot only starts one from the plotting area itself.
- Set styles as objects (`style={{ left: ... }}`), not strings: a string rewrites the element's whole style on every zoom.

### Selection

`selection()` is uPlot's drag-select rectangle as state. By default a drag zooms, and the rectangle only exists while you drag. With `cursor={{ drag: { setScale: false } }}` a drag selects instead, and your app decides what the selection does: filter a table, show a summary, zoom on a button.

```tsx
import { Show } from "solid-js";
import { Overlay, SolidUplot, useUplot } from "@dschz/solid-uplot";

const SelectionSummary = () => {
  const { u, data, selection, clearSelection } = useUplot();
  const count = () => {
    const current = selection();
    if (!current) return 0;
    return data()[0].filter((x) => x >= current.x.min && x <= current.x.max).length;
  };
  const zoomIn = () => {
    const current = selection();
    if (!current) return;
    u().setScale("x", { min: current.x.min, max: current.x.max });
    clearSelection();
  };
  return (
    <Show when={selection()}>
      {(current) => (
        <div
          style={{
            position: "absolute",
            left: `${current().left + current().width}px`,
            "pointer-events": "auto",
          }}
        >
          {count()} points
          <Show when={!current().dragging}>
            <button onClick={zoomIn}>Zoom in</button>
          </Show>
        </div>
      )}
    </Show>
  );
};

<SolidUplot data={data} series={series} cursor={{ drag: { setScale: false } }}>
  <Overlay>
    <SelectionSummary />
  </Overlay>
</SolidUplot>;
```

- `x` is the selected range in data values (`{ min, max }`); with `cursor.drag.y`, `y` holds a range per y scale. `left`, `top`, `width` and `height` are the rectangle in CSS pixels, relative to the plotting area. `dragging` is true until the button is released.
- The data range is what counts: after a resize or a zoom, the rectangle is drawn again over the same values.
- It clears on double-click (uPlot's zoom reset) and with `clearSelection()`. A drag that zooms leaves none behind.
- It lives on the bus as `bus.data.selection.state[chartId]`, next to the cursor, so components outside the chart can read it from a shared `pluginBus`.
- Hovering without a drag costs nothing.

## ⏳ Async Data

Pass async values straight in — no `<Loading>` boundary needed:

```tsx
import { createMemo } from "solid-js";

const data = createMemo(() => fetchSeries(range())); // returns a Promise

<SolidUplot series={series} data={data()} />;
```

- The chart is created right away and draws the data when it lands.
- A refetch keeps the previous data on screen until the new data arrives. [`<LoadingOverlay>`](#loading-overlay) shows the wait on the chart.
- Async chart options (`series`, `axes`, `scales`, ...) delay chart creation until they have all loaded; async `width` / `height` use their defaults (and reserve that size) until they load.
- A refetch of the options builds a new chart only when they changed. Options re-derived from a refetched response (`series={toSeries(res())}`) compare by content, functions by reference, so an unchanged result keeps the chart. (Its zoom follows `resetScales`, as for any data update: reset by default, kept with `resetScales={false}`.)
- When the options do change, the new chart keeps the x zoom (the window you dragged to), unless the x scale's own options changed (a new way of ranging x) or new data arrives in the same update while `resetScales` is on.
- `class`, `style`, `id` and `childrenPlacement` can be async too: the wrapper renders with its defaults (a generated id, placement `"top"`) until they land. `id` is also a uPlot option, so the chart waits for it like the other options.
- The chart never suspends a surrounding `<Loading>`. To replace the whole chart with a placeholder until the first data instead, read the value under your own boundary: `<Loading fallback={<Spinner />}><Show when={data()}>{(d) => <SolidUplot data={d()} />}</Show></Loading>`.
- Don't gate the chart on `isPending` (`<Show when={!isPending(() => data())}>`): that unmounts it on every refetch and builds a new chart when the data lands. Show an "updating" indicator next to the chart instead.
- A rejected async prop (first load or refetch) throws to the nearest `<Errored>`, which replaces the chart with its fallback, unless a [`<LoadingOverlay error>`](#loading-overlay) shows it on the chart instead; `reset()` retries the failed source and brings the chart back with the new data. With no `<Errored>` boundary, Solid halts the app, as it does for any unhandled error, so wrap charts that take async props in one: `<Errored fallback={(err, reset) => <button onClick={reset}>Retry</button>}><SolidUplot data={data()} /></Errored>`.

### Loading overlay

`<LoadingOverlay>` covers the chart while its async inputs are pending. It follows the chart's own props, so there is nothing to pass to it:

```tsx
import { createMemo } from "solid-js";
import { LoadingOverlay, SolidUplot } from "@dschz/solid-uplot";

const data = createMemo(() => fetchSeries(range()));

<SolidUplot series={series} data={data()}>
  <LoadingOverlay
    updating={<UpdatingBadge />}
    error={(err, retry) => <ErrorCard message={String(err())} onRetry={retry} />}
    delay={200}
  >
    <Spinner />
  </LoadingOverlay>
</SolidUplot>;
```

- **What it watches:** `data`, `width` / `height` and the options (`series`, `axes`, ...), together. On the first load it shows its children; during a refetch it shows `updating` (or the children, when `updating` is omitted; `updating={null}` shows nothing). The chart keeps showing the previous values meanwhile.
- **Where:** over the plotting area once the chart exists, so the axes stay visible. While options are still loading there is no chart yet, and it covers the chart's reserved box.
- **`delay`** (ms, default `0`): a wait shorter than this shows nothing, so a fast fetch doesn't flash. The clock starts when something becomes pending and stops when everything has landed; a second input becoming pending meanwhile doesn't restart it. 150–200 ms suits polling dashboards.
- **`error`:** a function of the error and a `retry`. Passing it makes the chart handle its inputs' failures: a rejected fetch no longer goes to `<Errored>` (which replaces the chart). The chart keeps its last good data (or, when the first load failed, its empty plot or reserved box) and the error shows over it at once, ignoring `delay`. `retry()` re-runs only the inputs that failed; while it runs, or after any input changes, the error gives way to the loading or updating content. The error content takes the pointer, so a retry button just works; the rest of the chart stays hoverable. Without `error`, failures go to `<Errored>` as before.
- **Cost:** it renders only while something is pending (or failed). A chart whose props are plain values never shows it and starts no timer.
- Content is centred by default; `class` and `style` restyle the box (`pointer-events: auto` to block the chart while it shows). It renders in the browser only.
- Its content can read the chart with `useUplot()`. `status()` and `bus` are always available; `u()`, `data()` and `pos` wait while options load (inside the overlay, without holding back other children).
- Streams (a memo returning an async iterable) show it until their first value only: waiting for the next item is not a refetch.

For anything else, read the same state yourself: `useUplot().status()` is `"loading"` (an input has no first value yet), `"updating"` (one is being refetched), `"error"` (one failed and a `<LoadingOverlay error>` is showing it) or `"ready"`.

```tsx
const Title = () => {
  const { status } = useUplot();
  return <h2 class={status() === "updating" ? "dim" : undefined}>p95 latency</h2>;
};
```

`<LoadingOverlay>` is shorthand for a pattern you can also write by hand, for full control over each phase:

```tsx
<SolidUplot series={series} data={data()}>
  <Loading
    fallback={
      <Overlay>
        <Spinner />
      </Overlay>
    }
  >
    <Show when={isPending(data)}>
      <Overlay>
        <UpdatingBadge />
      </Overlay>
    </Show>
  </Loading>
</SolidUplot>
```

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
- After hydration, the chart is created in that container. `onCreate`, `onCursorMove` and plugin factories run in the browser only, and so do children that read the chart (`<TooltipOverlay>`, `<LegendOverlay>`, `<Overlay>`, the annotations, and `useUplot()` readers): on the server they render their `<Loading>` fallback.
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

#### Tooltip and Legend Plugins (deprecated)

`tooltip()` and `legend()` still work but are deprecated in favor of [`<TooltipOverlay>`](#tooltipoverlay) and [`<LegendOverlay>`](#legendoverlay), which take the same options as props and are placed identically. See [Moving from `tooltip()` and `legend()` to components](#-moving-from-tooltip-and-legend-to-components).

### Plugin Bus Type Safety

When you create a bus yourself (to share it), type it with the message types of the plugins that use it. The cursor state is always included, so it never needs to be listed:

```tsx
import { createPluginBus } from "@dschz/solid-uplot";
import type { FocusSeriesPluginMessageBus } from "@dschz/solid-uplot/plugins";

// Create a bus that includes all plugin message types (cursor state is built in)
const bus = createPluginBus<FocusSeriesPluginMessageBus>();

const MyChart = () => {
  return (
    <SolidUplot data={data} series={series} pluginBus={bus} plugins={[focusSeries()]}>
      <TooltipOverlay>
        <MyTooltip />
      </TooltipOverlay>
    </SolidUplot>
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

### App Context in Custom Plugin UI

Chart UI components (`<TooltipOverlay>`, `<LegendOverlay>`, `<Overlay>`, ...) are ordinary children, so `useContext` inside them sees your app's providers (theme, i18n, stores, ...). Prefer them for UI.

A custom plugin that mounts Solid UI itself gets the same behavior by rendering under the `<SolidUplot>` component's owner, which plugin factories receive as `ctx.owner`:

```tsx
import { render } from "@solidjs/web";
import { runWithOwner } from "solid-js";
import type { UplotPluginFactory } from "@dschz/solid-uplot";

export const myOverlayPlugin = (): UplotPluginFactory => {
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

#### What updates and what recreates

Changes go to the live chart wherever uPlot has an API for them; a new chart is built only for changes uPlot can't apply in place.

| Change                                                                                                                     | What happens                                                                                       |
| -------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `data`                                                                                                                     | `u.setData(data, resetScales)`                                                                     |
| `width` / `height`                                                                                                         | `u.setSize(...)` (with `autoResize` off)                                                           |
| A series' `show`                                                                                                           | `u.setSeries(i, { show })`; only series whose `show` prop changed are touched                      |
| `onCursorMove`                                                                                                             | The new callback is used from the next move                                                        |
| Children (`<TooltipOverlay>`, `<LegendOverlay>`, `<Overlay>`, annotations, `<LoadingOverlay>`)                             | Nothing: showing, hiding or changing them never touches the chart                                  |
| Any other uPlot option (`series` labels and styles, `axes`, `scales`, `cursor`, ...), `plugins`, `pluginBus`, `autoResize` | A new chart (`onCreate` fires again); it keeps the x zoom unless the x scale's own options changed |

- Each prop is compared on its own, and options by content: arrays and plain objects by value, functions and other objects by reference. An option re-derived with equal content keeps the chart.
- So inline values are safe: `plugins={[focusSeries()]}`, `pluginBus={createPluginBus()}` or `axes={makeAxes()}` are evaluated once, and only re-evaluated when a signal they read changes, not when another prop does.
- A function written inline in an option that reads a signal (`series={[{ label: name(), value: (u, v) => ... }]}`) is a new function each time that signal changes, which builds a new chart. Hoist such functions out of the expression.

### Chart UI Components

```tsx
// Inside <SolidUplot>: the chart, destructured once
const useUplot: <T extends Record<string, unknown> = Record<string, unknown>>() => UplotContext<T>;

type UplotContext<T> = {
  u: Accessor<uPlot>; // the current instance; reads wait for the chart; not reactive inside
  data: Accessor<uPlot.AlignedData>; // reactive on every setData
  pos: UplotPositions; // reactive on zoom and resize
  bus: SolidUplotPluginBus<T>; // never waits; follows the pluginBus prop
  status: Accessor<ChartStatus>; // never waits
};

// Where the chart's async inputs (data, width/height, options) stand
type ChartStatus = "loading" | "updating" | "ready" | "error";

type UplotPositions = {
  x: (value: number) => number; // CSS px from the plotting area's left edge
  y: (value: number, scaleKey?: string) => number; // CSS px from its top edge (default scale "y")
  readonly width: number;
  readonly height: number;
  scale: (key: string) => { min: number | null; max: number | null };
};

type OverlayProps = {
  layer?: "over" | "under"; // default: "over"
  class?: string;
  style?: JSX.CSSProperties;
  children: JSX.Element | ((pos: UplotPositions) => JSX.Element);
};

type HLineProps = {
  y: number;
  scale?: string; // default: "y"
  stroke?: string; // default: "currentColor"
  width?: number; // default: 1
  dashed?: boolean; // default: false
  layer?: "over" | "under"; // default: "over"
  class?: string;
  style?: JSX.CSSProperties;
  children?: JSX.Element;
};

type VLineProps = Omit<HLineProps, "y" | "scale"> & { x: number };

type BandProps = {
  x1?: number; // x range; leave out both for the full width
  x2?: number;
  y1?: number; // y range; leave out both for the full height
  y2?: number;
  scale?: string; // y scale of y1/y2, default: "y"
  fill?: string; // default: "rgba(128, 128, 128, 0.15)"
  layer?: "over" | "under"; // default: "under"
  class?: string;
  style?: JSX.CSSProperties;
  children?: JSX.Element;
};

type MarkerProps = {
  x: number;
  y: number;
  scale?: string; // default: "y"
  layer?: "over" | "under"; // default: "over"
  class?: string;
  style?: JSX.CSSProperties;
  children: JSX.Element;
};

type LegendOverlayProps = {
  placement?: "top-left" | "top-right"; // default: "top-left"
  pxOffset?: number; // default: 8
  id?: string; // default: `${chartId}-legend`
  class?: string;
  style?: JSX.CSSProperties;
  zIndex?: number; // default: 10
  children: JSX.Element;
};

type LoadingOverlayProps = {
  updating?: JSX.Element; // shown during refetches; default: children; null shows nothing
  delay?: number; // ms a wait must last before anything shows, default: 0
  // shown when an input fails; passing it keeps the chart instead of throwing to <Errored>
  error?: (error: Accessor<unknown>, retry: () => void) => JSX.Element;
  class?: string;
  style?: JSX.CSSProperties;
  children?: JSX.Element; // shown on the first load (and refetches, without `updating`)
};

type TooltipOverlayProps = {
  placement?: "top-left" | "top-right" | "bottom-left" | "bottom-right"; // default: "top-left"
  fixed?: boolean; // fixed positioning, for charts in dialogs/modals (default: false)
  onPositionCalculated?: (
    position: { left: number; top: number },
    placement: TooltipCursorPlacement,
  ) => { left: number; top: number };
  id?: string; // default: `${chartId}-tooltip`
  class?: string;
  style?: JSX.CSSProperties;
  zIndex?: number; // default: 20
  children: JSX.Element | ((cursor: Accessor<CursorData>) => JSX.Element);
};
```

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

// Tooltip Plugin (deprecated: use <TooltipOverlay>)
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

// Legend Plugin (deprecated: use <LegendOverlay>)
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

### Chart with Tooltip, Legend and Focus

```tsx
import { For } from "solid-js";
import { LegendOverlay, SolidUplot, TooltipOverlay, useUplot } from "@dschz/solid-uplot";
import { focusSeries } from "@dschz/solid-uplot/plugins";
import { getColorString, getSeriesData } from "@dschz/solid-uplot/utils";

const MyTooltip = () => {
  const { u, data, cursor } = useUplot();
  const idx = () => cursor()!.idx; // always defined inside <TooltipOverlay>
  return (
    <div style={{ background: "white", padding: "8px", border: "1px solid #ccc" }}>
      <div>X: {data()[0][idx()]}</div>
      <For each={getSeriesData(u())}>
        {(series) => (
          <div style={{ color: getColorString(series.stroke) }}>
            {series.label}: {data()[series.seriesIdx]?.[idx()]?.toFixed(2)}
          </div>
        )}
      </For>
    </div>
  );
};

const MyLegend = () => {
  const { u, cursor } = useUplot();
  // Dim the legend while the cursor is over the chart
  const hovered = () => cursor()?.visible;

  return (
    <div
      style={{
        background: "white",
        border: "1px solid #ddd",
        padding: "8px",
        opacity: hovered() ? 0.6 : 1,
        transition: "opacity 200ms",
      }}
    >
      <For each={getSeriesData(u())}>
        {(series) => (
          <div style={{ display: "flex", "align-items": "center", gap: "6px" }}>
            <div
              style={{ width: "12px", height: "12px", background: getColorString(series.stroke) }}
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
      plugins={[focusSeries({ pxThreshold: 20 })]}
    >
      <TooltipOverlay placement="top-right">
        <MyTooltip />
      </TooltipOverlay>
      <LegendOverlay placement="top-left" pxOffset={12}>
        <MyLegend />
      </LegendOverlay>
    </SolidUplot>
  );
};
```

### Responsive Chart

```tsx
import { SolidUplot, TooltipOverlay } from "@dschz/solid-uplot";
import type uPlot from "uplot";

// MyTooltip is the tooltip component from "Chart with Tooltip, Legend and Focus" above.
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
      <SolidUplot autoResize={true} data={data} series={series}>
        <TooltipOverlay>
          <MyTooltip />
        </TooltipOverlay>
      </SolidUplot>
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
import { SolidUplot, TooltipOverlay, createPluginBus } from "@dschz/solid-uplot";
import { focusSeries } from "@dschz/solid-uplot/plugins";
import type { FocusSeriesPluginMessageBus } from "@dschz/solid-uplot/plugins";
import type uPlot from "uplot";

// MyTooltip is the tooltip component from "Chart with Tooltip, Legend and Focus" above.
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
  const plugins = [focusSeries()];
  const cursor = { sync: { key: "dashboard" } };

  return (
    <div>
      <SolidUplot data={cpuData} series={series} cursor={cursor} pluginBus={bus} plugins={plugins}>
        <TooltipOverlay>
          <MyTooltip />
        </TooltipOverlay>
      </SolidUplot>
      <SolidUplot
        data={memoryData}
        series={series}
        cursor={cursor}
        pluginBus={bus}
        plugins={plugins}
      >
        <TooltipOverlay>
          <MyTooltip />
        </TooltipOverlay>
      </SolidUplot>
    </div>
  );
};
```

## 🔄 Moving from `tooltip()` and `legend()` to components

`<TooltipOverlay>` and `<LegendOverlay>` replace the `tooltip()` and `legend()` plugins, which still work but are deprecated. The components take the same options as props and place the tooltip and legend identically. Like `<Overlay>` and `<LoadingOverlay>`, they are containers placed over the chart, and the content inside is yours, so names like `Tooltip` and `Legend` stay free for your own content components.

```tsx
// Before
<SolidUplot
  data={data}
  series={series}
  plugins={[tooltip(MyTooltip, { placement: "top-right" }), legend(MyLegend, { pxOffset: 12 })]}
/>;

// After
<SolidUplot data={data} series={series}>
  <TooltipOverlay placement="top-right">
    <MyTooltip />
  </TooltipOverlay>
  <LegendOverlay pxOffset={12}>
    <MyLegend />
  </LegendOverlay>
</SolidUplot>;
```

The content components no longer receive props from a plugin; they read the chart with `useUplot()`:

| Plugin content prop             | In a component                                                            |
| ------------------------------- | ------------------------------------------------------------------------- |
| `props.u`                       | `const { u } = useUplot()`, then `u()`                                    |
| `props.u.data[i][idx]`          | `data()[i][idx]`, which also re-runs on data updates (`u.data` did not)   |
| `props.cursor` (tooltip)        | `const { cursor } = useUplot()`, then `cursor()!.idx`, `cursor()!.xValue` |
| `props.seriesData`              | `getSeriesData(u())` from `@dschz/solid-uplot/utils`                      |
| `props.bus` (legend)            | `const { bus } = useUplot()`                                              |
| `props.focusedSeries` (tooltip) | `bus.data.focusSeries`                                                    |

Showing or hiding them no longer recreates the chart: wrap them in `<Show>` instead of changing `plugins`.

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
