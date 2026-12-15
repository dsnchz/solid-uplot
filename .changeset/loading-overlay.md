---
"@dschz/solid-uplot": minor
---

Loading state for async charts:

- `<LoadingOverlay>`: covers the chart while its async inputs are pending. It watches the chart's own `data`, `width`/`height` and options, so there is nothing to pass. It shows its children on the first load and `updating` during a refetch (over the previous data; default: the children, `null` for nothing). It sits over the plotting area once the chart exists, and over the chart's reserved box while options are still loading. `delay` (ms, default 0) skips waits shorter than that; the clock is not restarted by a second input becoming pending. With plain props it renders nothing and starts no timer.
- `useUplot().status()`: `"loading"`, `"updating"` or `"ready"`, for custom UI. Never waits. Exported type `ChartStatus`.

Fixed:

- Options re-derived to equal values no longer recreate the chart. Series built from the same response as the data (`series={toSeries(res())}`) are a new array on every refetch, so every data refetch destroyed and rebuilt the chart and reset its zoom. Options now compare by content (arrays and plain objects), with functions and other objects by reference.
- Async `width`/`height` reserve the default size while they load (the chart is drawn at that size meanwhile), so the page no longer shifts when the chart appears.
