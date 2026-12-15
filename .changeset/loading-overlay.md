---
"@dschz/solid-uplot": minor
---

Loading state for async charts:

- `<LoadingOverlay>`: covers the chart while its async inputs are pending. It watches the chart's own `data`, `width`/`height` and options, so there is nothing to pass. It shows its children on the first load and `updating` during a refetch (over the previous data; default: the children, `null` for nothing). It sits over the plotting area once the chart exists, and over the chart's reserved box while options are still loading. `delay` (ms, default 0) skips waits shorter than that; the clock is not restarted by a second input becoming pending. With plain props it renders nothing and starts no timer.
- `<LoadingOverlay error={(err, retry) => ...}>`: passing `error` makes the chart handle its inputs' failures instead of throwing them to `<Errored>`, which replaces the chart. The chart keeps its last good data (or its empty plot or reserved box after a failed first load) and the error shows over it at once. `retry()` re-runs only the failed inputs; while it runs, or after an input changes, the error gives way to the loading or updating content. The error content takes the pointer; the rest of the chart stays hoverable. Without `error`, failures go to `<Errored>` as before.
- `useUplot().status()`: `"loading"`, `"updating"`, `"error"` or `"ready"`, for custom UI. Never waits. Exported type `ChartStatus`.
- `class`, `style`, `id` and `childrenPlacement` accept pending async values like every other prop. The wrapper renders with its defaults until they land, instead of suspending the chart to the nearest `<Loading>`.

Fixed:

- Options re-derived to equal values no longer recreate the chart. Series built from the same response as the data (`series={toSeries(res())}`) are a new array on every refetch, so every data refetch destroyed and rebuilt the chart (losing its zoom even with `resetScales={false}`). Options now compare by content (arrays and plain objects), with functions and other objects by reference.
- A real options change keeps the x zoom: the rebuilt chart opens on the window the previous one showed. Not when the x scale's own options changed, or when new data arrives in the same update while `resetScales` is on (as a data update resets the zoom).
- Docs: clickable overlay content needs only `pointer-events: auto`. The advice to also stop `mousedown` propagation was unnecessary: uPlot starts a drag-to-zoom only from presses on the plotting area itself, never on content over it (now covered by an e2e test).
- Async `width`/`height` reserve the default size while they load (the chart is drawn at that size meanwhile), so the page no longer shifts when the chart appears.
