---
"@dschz/solid-uplot": minor
---

Fewer chart recreations:

- **Fix:** a prop written with a call (`plugins={[focusSeries()]}`, `pluginBus={createPluginBus()}`, `axes={makeAxes()}`) was re-evaluated whenever any other option changed, for example on an async refetch of `series`. Its new result rebuilt the chart even when nothing had changed, and an inline `pluginBus` lost its state. Each prop is now read and compared on its own.
- **Fix:** an inline `pluginBus` gave the plugins and `useUplot().bus` two different buses. They now share one.
- **In place:** a series' `show` change calls `u.setSeries(i, { show })` instead of building a new chart. Only series whose `show` prop changed are touched.
- **In place:** changing `onCursorMove` takes effect from the next move, with no new chart.
