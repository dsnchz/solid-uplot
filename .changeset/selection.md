---
"@dschz/solid-uplot": minor
---

`useUplot().selection()`: uPlot's drag-select rectangle as reactive state (#11).

- **Built-in tracking:** like the cursor, every chart tracks its selection and publishes it on the bus as `bus.data.selection.state[chartId]`. It holds `{ dragging, x: { min, max }, y?, left, top, width, height }`, and components outside the chart can read it.
- **Zoom or select:** by default a drag zooms, and the selection exists only while you drag. With `cursor={{ drag: { setScale: false } }}`, a drag selects instead and the app decides what it does.
- **Data first:** the data range is the source of truth. A resize or zoom redraws the rectangle over the same values.
- **Clearing:** it clears on double-click and with `useUplot().clearSelection()`.
- **Cost:** hovering without a drag costs nothing.
- **New types:** `SelectionData`, `SelectionRange`, `SelectionPluginMessage`, `SelectionPluginMessageBus`.
