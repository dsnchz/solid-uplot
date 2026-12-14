---
"@dschz/solid-uplot": patch
---

Docs: `ref`, `class` and `style` are documented as applying to the outer wrapper `div.solid-uplot` (id `${id}-root`), not the chart container, in the type docs and the README. The README examples now declare the data and series they use. `focusSeries`'s `shouldRedrawOnBusUpdate` documents that its bus reads are tracked.
