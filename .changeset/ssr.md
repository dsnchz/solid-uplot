---
"@dschz/solid-uplot": minor
---

Server rendering. With the `solid` export condition (Vite + `@solidjs/vite-plugin` with `ssr: true`), `<SolidUplot>` renders on the server and hydrates: the server sends the wrapper, your children and an empty chart container, and the chart is created in the browser after hydration. When `autoResize` is off, the container reserves the chart's `width` × `height`, so the page does not shift when the chart mounts.
