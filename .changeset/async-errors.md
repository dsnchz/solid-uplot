---
"@dschz/solid-uplot": patch
---

A rejected async prop (`data`, chart options such as `series`, `width` / `height`) now throws to the nearest `<Errored>` boundary, as any rejected async read does in Solid. Before, the error was only logged and the chart kept its previous (or empty) data. Without an `<Errored>` boundary, Solid halts the app as it does for any unhandled error, so wrap charts that take async props in `<Errored>`.
