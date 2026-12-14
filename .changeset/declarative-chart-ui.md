---
"@dschz/solid-uplot": minor
---

Declarative chart UI as JSX children of `<SolidUplot>`:

- `useUplot()`: `const { u, data, pos, bus } = useUplot()`. `u()` is the current uPlot instance, `data()` its data (reactive on every `setData`, in-place updates included), `pos` reactive data-to-pixel positions, `bus` the plugin bus. Reads of `u()`, `data()` and `pos` wait for the chart (Solid 2's async model); `<SolidUplot>` wraps its children in `<Loading>`.
- `<Overlay>`: Solid UI on the plotting area, above the series or `layer="under"` behind them. Children are a function of `pos` or plain JSX.
- `<HLine>`, `<VLine>`, `<Band>`, `<Marker>`: lines, shaded ranges and point markers placed by data value. They follow zoom and resize.
- `<Legend>` and `<Tooltip>`: the legend and tooltip as child components, placed exactly like the plugins'. Showing or hiding them leaves the chart alone, while changing `plugins` recreates it.

Deprecated: the `legend()` and `tooltip()` plugins (and their `LegendProps`, `LegendPluginOptions`, `TooltipProps`, `TooltipPluginOptions` types), in favor of `<Legend>` and `<Tooltip>`. They keep working.

Fixed: a tooltip (plugin or component) appearing under a pointer held still was placed as if it had no size (over the cursor, and not flipped at the viewport edge) until the next move. Its size is now measured with a ResizeObserver, which also removes two layout reads from every cursor move.
