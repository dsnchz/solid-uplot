---
"@dschz/solid-uplot": patch
---

Cursor tracking updates the bus in place. Hovering a chart no longer logs Solid's dev warning `IMMUTABLE_UPDATE_IN_STORE` for `cursor.state.<id>.position`. That warning was a false positive (nothing re-ran), but it showed up in consumers' consoles.
