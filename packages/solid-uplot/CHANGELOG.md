# @dschz/solid-uplot

## 1.4.1

### Patch Changes

- Docs: the README links the live playground at https://dsnchz.github.io/solid-uplot/, deployed from `main`.

## 1.4.0

### Minor Changes

- 32c0f04: Fewer chart recreations:

  - **Fix:** a prop written with a call (`plugins={[focusSeries()]}`, `pluginBus={createPluginBus()}`, `axes={makeAxes()}`) was re-evaluated whenever any other option changed, for example on an async refetch of `series`. Its new result rebuilt the chart even when nothing had changed, and an inline `pluginBus` lost its state. Each prop is now read and compared on its own.
  - **Fix:** an inline `pluginBus` gave the plugins and `useUplot().bus` two different buses. They now share one.
  - **In place:** a series' `show` change calls `u.setSeries(i, { show })` instead of building a new chart. Only series whose `show` prop changed are touched.
  - **In place:** changing `onCursorMove` takes effect from the next move, with no new chart.

- 4883281: `useUplot().selection()`: uPlot's drag-select rectangle as reactive state (#11).

  - **Built-in tracking:** like the cursor, every chart tracks its selection and publishes it on the bus as `bus.data.selection.state[chartId]`. It holds `{ dragging, x: { min, max }, y?, left, top, width, height }`, and components outside the chart can read it.
  - **Zoom or select:** by default a drag zooms, and the selection exists only while you drag. With `cursor={{ drag: { setScale: false } }}`, a drag selects instead and the app decides what it does.
  - **Data first:** the data range is the source of truth. A resize or zoom redraws the rectangle over the same values.
  - **Clearing:** it clears on double-click and with `useUplot().clearSelection()`.
  - **Cost:** hovering without a drag costs nothing.
  - **New types:** `SelectionData`, `SelectionRange`, `SelectionPluginMessage`, `SelectionPluginMessageBus`.

## 1.3.1

### Patch Changes

- cf83a4d: Docs: the README's tooltip examples read the cursor with `const { cursor } = useUplot()` instead of taking it as a prop from a function child. The function child is still documented as the alternative whose cursor is typed as always defined.

## 1.3.0

### Minor Changes

- 31e03d4: Rename `<Tooltip>` and `<Legend>` to `<TooltipOverlay>` and `<LegendOverlay>` (and their props types to `TooltipOverlayProps` and `LegendOverlayProps`), to match `<Overlay>` and `<LoadingOverlay>`. Every component that places content over the chart is now an `*Overlay`, the deprecated `tooltip()` and `legend()` plugins no longer differ from the components by case alone, and `Tooltip` and `Legend` are free for your own content components:

  ```tsx
  <TooltipOverlay>{(cursor) => <Tooltip idx={cursor().idx} />}</TooltipOverlay>
  ```

  The old names (`Tooltip`, `Legend`, `TooltipComponentProps`, `LegendComponentProps`) are still exported as deprecated aliases of the same components and types, so existing code keeps working. They will be removed in 2.0.

- 31e03d4: Add `useUplot().cursor()`: this chart's cursor (`idx`, `xValue`, `position`), or `undefined` while the pointer is not over a data point. It is a shorthand for `bus.data.cursor.state[u().root.id]`, so any chart child can follow the cursor without the bus lookup. Inside `<TooltipOverlay>` it is always defined, so tooltip content can read it directly instead of taking the cursor as a prop:

  ```tsx
  const Tooltip = () => {
    const { cursor, data } = useUplot();
    return <div>{data()[1][cursor()!.idx]}</div>;
  };

  <TooltipOverlay>
    <Tooltip />
  </TooltipOverlay>;
  ```

## 1.2.1

### Patch Changes

- 711acff: Docs: the README showcases `<LoadingOverlay>`: a Features entry, an async example in the Quick Start (loading, refetch and error states with retry), and the playground's Async Data page in the demo list.

## 1.2.0

### Minor Changes

- 8c984a6: Loading state for async charts:

  - `<LoadingOverlay>`: covers the chart while its async inputs are pending. It watches the chart's own `data`, `width`/`height` and options, so there is nothing to pass. It shows its children on the first load and `updating` during a refetch (over the previous data; default: the children, `null` for nothing). It sits over the plotting area once the chart exists, and over the chart's reserved box while options are still loading. `delay` (ms, default 0) skips waits shorter than that; the clock is not restarted by a second input becoming pending. With plain props it renders nothing and starts no timer.
  - `<LoadingOverlay error={(err, retry) => ...}>`: passing `error` makes the chart handle its inputs' failures instead of throwing them to `<Errored>`, which replaces the chart. The chart keeps its last good data (or its empty plot or reserved box after a failed first load) and the error shows over it at once. `retry()` re-runs only the failed inputs; while it runs, or after an input changes, the error gives way to the loading or updating content. The error content takes the pointer; the rest of the chart stays hoverable. Without `error`, failures go to `<Errored>` as before.
  - `useUplot().status()`: `"loading"`, `"updating"`, `"error"` or `"ready"`, for custom UI. Never waits. Exported type `ChartStatus`.
  - `class`, `style`, `id` and `childrenPlacement` accept pending async values like every other prop. The wrapper renders with its defaults until they land, instead of suspending the chart to the nearest `<Loading>`.

  Fixed:

  - Options re-derived to equal values no longer recreate the chart. Series built from the same response as the data (`series={toSeries(res())}`) are a new array on every refetch, so every data refetch destroyed and rebuilt the chart (losing its zoom even with `resetScales={false}`). Options now compare by content (arrays and plain objects), with functions and other objects by reference.
  - A real options change keeps the x zoom: the rebuilt chart opens on the window the previous one showed. Not when the x scale's own options changed, or when new data arrives in the same update while `resetScales` is on (as a data update resets the zoom).
  - Docs: clickable overlay content needs only `pointer-events: auto`. The advice to also stop `mousedown` propagation was unnecessary: uPlot starts a drag-to-zoom only from presses on the plotting area itself, never on content over it (now covered by an e2e test).
  - Async `width`/`height` reserve the default size while they load (the chart is drawn at that size meanwhile), so the page no longer shifts when the chart appears.

## 1.1.0

### Minor Changes

- 85529b8: Declarative chart UI as JSX children of `<SolidUplot>`:

  - `useUplot()`: `const { u, data, pos, bus } = useUplot()`. `u()` is the current uPlot instance, `data()` its data (reactive on every `setData`, in-place updates included), `pos` reactive data-to-pixel positions, `bus` the plugin bus. Reads of `u()`, `data()` and `pos` wait for the chart (Solid 2's async model); `<SolidUplot>` wraps its children in `<Loading>`.
  - `<Overlay>`: Solid UI on the plotting area, above the series or `layer="under"` behind them. Children are a function of `pos` or plain JSX.
  - `<HLine>`, `<VLine>`, `<Band>`, `<Marker>`: lines, shaded ranges and point markers placed by data value. They follow zoom and resize.
  - `<Legend>` and `<Tooltip>`: the legend and tooltip as child components, placed exactly like the plugins'. Showing or hiding them leaves the chart alone, while changing `plugins` recreates it.

  Deprecated: the `legend()` and `tooltip()` plugins (and their `LegendProps`, `LegendPluginOptions`, `TooltipProps`, `TooltipPluginOptions` types), in favor of `<Legend>` and `<Tooltip>`. They keep working.

  Fixed: a tooltip (plugin or component) appearing under a pointer held still was placed as if it had no size (over the cursor, and not flipped at the viewport edge) until the next move. Its size is now measured with a ResizeObserver, which also removes two layout reads from every cursor move.

## 1.0.2

### Patch Changes

- 65f6024: Cursor tracking updates the bus in place. Hovering a chart no longer logs Solid's dev warning `IMMUTABLE_UPDATE_IN_STORE` for `cursor.state.<id>.position`. That warning was a false positive (nothing re-ran), but it showed up in consumers' consoles.
- cca528d: `focusSeries` repaints only when the focused series change, like uPlot's own `cursor.focus`. It used to redraw the whole chart on every mouse move, even when focus was unchanged or empty.

  Charts sharing a plugin bus now follow every focus change on the hovered chart. Before, they kept the first focus of each hover and missed later changes.

- c499295: Layout changes after a chart is created:

  - The `legend` plugin's size limits now follow the plot area. They were measured once, so after a resize (`width`/`height` props, `autoResize`, or an external resizer passing new sizes) the legend kept the first size's limits.
  - When content above a chart (such as `childrenPlacement="top"` children) changes height during a hover, the cursor, tooltip and focus no longer land off by that shift. The chart now has uPlot re-measure the plot's position when its own box changes size.

- a1dcac5: Docs: `ref`, `class` and `style` are documented as applying to the outer wrapper `div.solid-uplot` (id `${id}-root`), not the chart container, in the type docs and the README. The README examples now declare the data and series they use. `focusSeries`'s `shouldRedrawOnBusUpdate` documents that its bus reads are tracked.
- 913da19: The `uplot` peer range is now `~1.6.32` (1.6.32 or a later 1.6.x), capped below 1.7.0. uPlot 1.7 is planned as a large release that reworks the legend DOM and the `.u-over` element, which the plugins depend on. Support for it will come in a release tested against it.

## 1.0.1

### Patch Changes

- 3a272d9: A rejected async prop (`data`, chart options such as `series`, `width` / `height`) now throws to the nearest `<Errored>` boundary, as any rejected async read does in Solid. Before, the error was only logged and the chart kept its previous (or empty) data. Without an `<Errored>` boundary, Solid halts the app as it does for any unhandled error, so wrap charts that take async props in `<Errored>`.

## 1.0.0

### Major Changes

- 2741a1f: Solid 2.0. This release requires `solid-js` ^2.0.0 and `@solidjs/web` ^2.0.0 (both peer dependencies); 0.6.x stays the Solid 1 line.

  **Breaking**

  - Peer dependencies: `solid-js` ^2.0.0 and `@solidjs/web` ^2.0.0 (new). `uplot` is unchanged.
  - The plugin bus is a Solid 2 store: `bus.setData` is the draft setter (`bus.setData((s) => { s.myPlugin = { value: 1 }; })`); path setters like `bus.setData("myPlugin", "value", 1)` no longer exist. `SolidUplotPluginBus["setData"]` is typed `StoreSetter` instead of `SetStoreFunction`.
  - Bus message types (`CursorPluginMessage`, `FocusSeriesPluginMessage`) are no longer `readonly`, since draft setters mutate them.
  - An explicit `undefined` prop now overrides the component's default (Solid 2 `merge`); before, it fell back to the default.
  - Element ids derive from the chart's `id` (generated when not given), so several charts on a page no longer share ids: the wrapper is `${id}-root` (was `solid-uplot-root`), the tooltip `${id}-tooltip` (was `solid-uplot-tooltip-root`) and the legend `${id}-legend` (was `solid-uplot-legend-root`). Pass the tooltip/legend `id` option to keep a fixed id; select the wrapper by its `solid-uplot` class.

  **Packaging**

  - The package ships a `solid` export condition pointing at JSX-preserved source, so your Solid compiler builds the library for your environment; other resolvers get the compiled build. Built with Vite instead of tsup.

### Minor Changes

- 2741a1f: Async props. `data`, chart options (`series`, `axes`, `scales`, ...), `width` and `height` accept pending async values (`data={asyncMemo()}`) with no `<Loading>` boundary. The chart is created right away and draws data when it lands; a refetch keeps the previous data until the new data arrives. Async options delay chart creation until they have loaded.
- 1f890f7: Server rendering. With the `solid` export condition (Vite + `@solidjs/vite-plugin` with `ssr: true`), `<SolidUplot>` renders on the server and hydrates: the server sends the wrapper, your children and an empty chart container, and the chart is created in the browser after hydration. When `autoResize` is off, the container reserves the chart's `width` × `height`, so the page does not shift when the chart mounts.

## 0.6.3

### Patch Changes

- 97bc3ab: JSR now publishes the compiled build, typed through `@ts-self-types`, instead of TypeScript source. JSR does not compile Solid's JSX, so earlier JSR versions installed into Node, Bun and Vite projects as raw `.tsx` with unresolvable `npm:` imports. The npm package is unchanged.

## 0.6.2

### Patch Changes

- 0894535: The `solid-js` peer dependency is now `^1.6.0` (was `>=1.6.0`). The 0.6.x line imports `solid-js/web` and `solid-js/store`, which Solid 2.0 no longer exports, so a Solid 2 app installing 0.6.x got no peer warning and then a build error. Solid 2 support comes in 1.0.

## 0.6.1

### Patch Changes

- 8ebad95: `VoidStruct` is no longer exported from `@dschz/solid-uplot`. It was only the generic constraint `Record<string, unknown>` and was exported by mistake in 0.6.0; write `Record<string, unknown>` if you constrained your own generics with it. The README's package-structure section now explains built-in cursor tracking under `@dschz/solid-uplot/plugins`.

## 0.6.0

### Minor Changes

- 9eea245: Cursor tracking is built in, and every chart has a plugin bus.

  Cursor position is the core primitive every chart plugin reads, so `SolidUplot` now installs cursor tracking on every chart, ahead of all other plugins, instead of relying on consumers to add a `cursor()` plugin (and add it first).

  **Breaking**

  - `cursor()` is removed from `@dschz/solid-uplot/plugins`. Delete it from your `plugins` arrays.
  - `CursorPluginMessage` and `CursorPluginMessageBus` moved from `@dschz/solid-uplot/plugins` to `@dschz/solid-uplot`.
  - `UplotPluginFactoryContext["bus"]` is no longer optional, and `FocusSeriesPluginOptions` is no longer generic.

  **New**

  - `pluginBus` is optional: a chart without one uses its own bus, so `plugins={[tooltip(Tip)]}` works with nothing else. Pass a bus to share it between charts or with outside components.
  - Every bus carries the cursor state: `SolidUplotPluginBus<T>` is typed `T & CursorPluginMessageBus`, and `createPluginBus` seeds `cursor: { state: {} }`, so `bus.data.cursor` is always defined and bus types never need to list `CursorPluginMessageBus`.

  **Fixed**

  - A chart joining or re-joining a shared bus no longer resets the other charts' cursor state (before, every chart creation reset it, hiding the other charts' tooltips until their cursor moved again).

- 59489c2: Components passed to `tooltip()` and `legend()` now render under the `<SolidUplot>` component's owner, so `useContext` sees the app's providers (it returned `undefined` before). Plugin factories receive that owner as `ctx.owner`, for custom plugins that mount Solid UI: `runWithOwner(owner ?? null, () => render(() => <Ui />, u.over))`.
- 17dd6a3: Public types and JSR entry points.

  - `@dschz/solid-uplot` now exports `SolidUplotProps`, `SolidUplotOptions`, `SolidUplotPlugin`, `ChildrenPlacement`, `OnCreateMeta`, `OnCursorMoveParams` and `VoidStruct`. `SolidUplotPluginBus` is now a named type (`{ data, setData }`) instead of `ReturnType<typeof createPluginBus>`; the shape is unchanged.
  - `@dschz/solid-uplot/plugins` adds `FocusSeriesPluginOptions`, `SeriesFocusTarget`, `TooltipPluginOptions`, `TooltipCursorPlacement`, `LegendPluginOptions` and `LegendPlacement`.
  - `@dschz/solid-uplot/utils` adds `GetSeriesDataOptions`; `getCursorData` declares its return type (`CursorData | undefined`).
  - JSR: the `./plugins` and `./utils` entry points are now published. Before, JSR exposed only the root entry.

### Patch Changes

- a2017c1: A newly created chart no longer gets `setData` and `setSize` calls repeating the data and size it was just created with, which saves a redundant redraw on every (re)creation.

## 0.5.2

### Patch Changes

- Remove pointer-events from legend root; Update playground examples

## 0.5.1

### Patch Changes

- Fix quality checks and update README

## 0.5.0

### Breaking Changes

#### DOM Structure: Two-div layout

The component now renders a **two-div structure** instead of a single div. A new inner
`<div class="solid-uplot-chart">` wraps the uPlot canvas, separating it from the
outer layout container.

**Before (v0.4.0):**

```html
<div id="solid-uplot-root" class="solid-uplot" ref="{ref}">
  <!-- children (legends, toolbars, etc.) -->
  <!-- uPlot canvas injected here, in the same container -->
</div>
```

**After (v0.5.0):**

```html
<div id="solid-uplot-root" class="solid-uplot" ref="{ref}">
  <!-- children (legends, toolbars, etc.) -->
  <div class="solid-uplot-chart">
    <!-- uPlot canvas injected here, in the inner container -->
  </div>
</div>
```

The `ref` prop continues to point to the component's root element. The inner
`solid-uplot-chart` div is an implementation detail and should not be targeted
directly.

**Migration notes:**

- CSS selectors targeting `.solid-uplot` still match the outer container.
  The new `.solid-uplot-chart` class is available for targeting the chart
  wrapper specifically, but is considered internal.
- If you were relying on the root div having `position: relative`, note
  that this style now lives on the inner chart div. The root div's
  positioning is unset (controlled by your layout).

#### `autoResize` behavioral change

When `autoResize` is enabled, the `width` and `height` props are now **ignored**.
The chart fills whatever space its container provides via flex layout instead of
using the prop values as initial dimensions.

The parent container **must** provide explicit dimensions (e.g., fixed height,
flex/grid layout). If it does not, the chart renders at 0px height and logs a
development-mode warning, rather than growing infinitely.

| Scenario                         | v0.4.0                     | v0.5.0                         |
| -------------------------------- | -------------------------- | ------------------------------ |
| Constrained parent (has height)  | Works correctly            | Works correctly                |
| Flex/grid parent with height     | Works correctly            | Works correctly                |
| Unconstrained parent (no height) | **Infinite height growth** | 0px chart height + dev warning |

### Bug Fixes

#### Infinite height growth with `autoResize`

Fixed a feedback loop where enabling `autoResize` in a container without explicit
height constraints caused the chart to grow infinitely. The root cause was the
single-div layout: the ResizeObserver reported the container size, uPlot resized
its canvas to match, the canvas content pushed the container taller, and the cycle
repeated.

The fix introduces the two-div structure described above. The inner chart div uses
`flex: 1 1 0` with `min-height: 0` and `min-width: 0`, ensuring its size is
dictated by the parent layout rather than by the canvas content. This breaks the
feedback loop entirely.

#### Tooltip positioning in offset containers

Fixed tooltip placement when the chart is not at the document origin (e.g., has
margins, padding, or is nested in a layout). Previously, absolute-positioned
tooltips calculated coordinates in document-absolute space using `window.scrollX/Y`,
but were rendered inside a `position: relative` ancestor — causing a double-offset
that displaced the tooltip from the cursor.

Tooltips now compute container-relative coordinates by subtracting the root
element's viewport position (`rootRect.left`/`rootRect.top`). Overflow detection
was updated to use a `rootOffset` parameter instead of the previous `isFixed`
boolean, correctly converting back to viewport coordinates for edge flipping.

#### `focusSeries` implicit return fix

Fixed a missing return value in the series focus target matching logic. The final
`"index" in t` branch now correctly returns the comparison result instead of
falling through as `undefined`.

### Internal

- **Monorepo migration**: The project was restructured from a flat single-package
  repository into a Bun workspaces monorepo (`packages/solid-uplot`,
  `apps/playground`, `apps/e2e`, `packages/tsconfig`). Published import paths
  are unchanged.
- **E2E test suite**: Added Playwright-based end-to-end tests covering resize
  behavior (fixed, auto, manual), infinite growth regression, and tooltip
  positioning (absolute and fixed/dialog modes).
- **Dev-mode warning**: When `autoResize` observes a 0px container height, a
  one-time console warning guides developers to provide explicit container
  dimensions.
- **Playground refinements**: Updated the Resize and Children Placement pages to
  reflect the new `autoResize` semantics — removed outdated warnings about
  `autoResize` with children, added a Dashboard Layout page demonstrating the
  recommended flex-based resize pattern, and standardized the demo styling.

## 0.4.0

### Minor Changes

- Adds onPositionCalculated callback option to tooltip plugin

## 0.3.0

### Minor Changes

- **Chart data types**: The `data` prop now accepts `number[][]` format in addition to `uPlot.AlignedData`, reducing friction when passing
  common array-of-arrays data structures
- **Focus series plugin**: Added `shouldRedrawOnBusUpdate` callback option to provide fine-grained control over cross-chart focus
  synchronization (e.g., filtering by source chart, conditional coordination based on bus state)
- **Tooltip plugin**: Added `fixed` positioning option to prevent clipping when tooltips are rendered inside dialog elements or other
  overflow-constrained containers

## 0.2.0

### Minor Changes

- Adds default solid-uplot css class and onCursorMove callback

## 0.1.7

### Patch Changes

- Adds JSR score badge to readme

## 0.1.6

### Patch Changes

- updates readme badges

## 0.1.5

### Patch Changes

- updates readme content

## 0.1.4

### Patch Changes

- Fixes linting and formatting issue and updates readme content

## 0.1.3

### Patch Changes

- Export missing UplotPluginFactory type for custom plugin authoring

## 0.1.2

### Patch Changes

- Updates package keywords to improve discoverability

## 0.1.1

### Patch Changes

- Adds missing jsdoc comments to exported symbols/types

## 0.1.0

### Summary

This is the initial release of **@dschz/solid-uplot** - A comprehensive SolidJS wrapper for uPlot with an ehanced plugin system that features a plugin bus architecture.

### ✨ Core Features

- **SolidUplot Component**: Fully reactive SolidJS wrapper around uPlot with fine-grained control over chart lifecycle
- **Auto-resize Support**: Built-in responsive sizing with `autoResize` prop for automatic container adaptation
- **TypeScript Support**: Complete TypeScript definitions with full type safety throughout the API
- **Plugin Bus System**: Advanced inter-plugin communication system with reactive message passing

### 🔌 Plugin System

- **Type-safe Plugin Architecture**: Strongly typed plugin factory system with message bus integration
- **Plugin Bus**: Reactive store for plugin-to-plugin and external component communication
- **Extensible Design**: Open architecture for creating custom plugins that integrate seamlessly

### 🎨 Built-in Plugins

#### Cursor Plugin (`cursor`)

- Tracks cursor position and interaction state across charts
- Provides reactive cursor data through the plugin bus
- Foundation for other interactive plugins

#### Focus Series Plugin (`focusSeries`)

- Highlights series based on cursor proximity with configurable pixel threshold
- Automatic series alpha adjustment for visual emphasis
- Integrates with cursor plugin for seamless interaction

#### Tooltip Plugin (`tooltip`)

- Custom SolidJS component rendering for tooltips
- Automatic positioning with edge detection and overflow handling
- Scroll-aware positioning that works with page scrolling
- Configurable placement preferences (`top-left`, `top-right`, `bottom-left`, `bottom-right`)
- Accessible tooltip with proper ARIA attributes

#### Legend Plugin (`legend`)

- Custom SolidJS component rendering for legends
- Smart positioning (top-left, top-right) to avoid axis conflicts
- Size-constrained to prevent overflow of chart drawing area
- Configurable pixel offset from chart edges (`pxOffset`)
- Plugin bus integration for interactive features (tooltip-aware dimming)
- Non-interfering design that works harmoniously with chart interactions

### 🛠️ Utility Functions

- **getSeriesData**: Extract series metadata from uPlot instances
- **getCursorData**: Process cursor position and data index information
- **getColorString**: Convert series stroke/fill properties to color values
- **getNewCalendarDayIndices**: Calendar-specific data processing utilities

### 📁 Package Structure

Three main export paths for organized functionality:

- **`@dschz/solid-uplot`**: Core components and plugin system
- **`@dschz/solid-uplot/plugins`**: Built-in plugins and their TypeScript types
- **`@dschz/solid-uplot/utils`**: Utility functions for data processing

### 🎮 Interactive Playground

- Comprehensive playground application with live examples
- Interactive demos for all plugins and features
- Best practices and implementation patterns
- Plugin development guides and examples

### 📚 Documentation

- Complete README with usage examples and API reference
- TypeScript definitions for all components and plugins
- Plugin development guide with established patterns
- External component integration examples

### 🔧 Developer Experience

- Full TypeScript support with strict typing
- Reactive updates with SolidJS fine-grained reactivity
- Clean plugin architecture following established patterns
- Comprehensive test suite with 42 passing tests
- Modern build system with tsup and SolidJS presets
