---
"@dschz/solid-uplot": major
---

Solid 2.0. This release requires `solid-js` ^2.0.0 and `@solidjs/web` ^2.0.0 (both peer dependencies); 0.6.x stays the Solid 1 line.

**Breaking**

- Peer dependencies: `solid-js` ^2.0.0 and `@solidjs/web` ^2.0.0 (new). `uplot` is unchanged.
- The plugin bus is a Solid 2 store: `bus.setData` is the draft setter (`bus.setData((s) => { s.myPlugin = { value: 1 }; })`); path setters like `bus.setData("myPlugin", "value", 1)` no longer exist. `SolidUplotPluginBus["setData"]` is typed `StoreSetter` instead of `SetStoreFunction`.
- Bus message types (`CursorPluginMessage`, `FocusSeriesPluginMessage`) are no longer `readonly`, since draft setters mutate them.
- An explicit `undefined` prop now overrides the component's default (Solid 2 `merge`); before, it fell back to the default.
- Element ids derive from the chart's `id` (generated when not given), so several charts on a page no longer share ids: the wrapper is `${id}-root` (was `solid-uplot-root`), the tooltip `${id}-tooltip` (was `solid-uplot-tooltip-root`) and the legend `${id}-legend` (was `solid-uplot-legend-root`). Pass the tooltip/legend `id` option to keep a fixed id; select the wrapper by its `solid-uplot` class.

**Packaging**

- The package ships a `solid` export condition pointing at JSX-preserved source, so your Solid compiler builds the library for your environment; other resolvers get the compiled build. Built with Vite instead of tsup.
