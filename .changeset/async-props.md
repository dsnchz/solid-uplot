---
"@dschz/solid-uplot": minor
---

Async props. `data`, chart options (`series`, `axes`, `scales`, ...), `width` and `height` accept pending async values (`data={asyncMemo()}`) with no `<Loading>` boundary. The chart is created right away and draws data when it lands; a refetch keeps the previous data until the new data arrives. Async options delay chart creation until they have loaded.
