---
"@dschz/solid-uplot": patch
---

`focusSeries` repaints only when the focused series change, like uPlot's own `cursor.focus`. It used to redraw the whole chart on every mouse move, even when focus was unchanged or empty.

Charts sharing a plugin bus now follow every focus change on the hovered chart. Before, they kept the first focus of each hover and missed later changes.
