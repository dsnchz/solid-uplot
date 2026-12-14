---
"@dschz/solid-uplot": patch
---

Layout changes after a chart is created:

- The `legend` plugin's size limits now follow the plot area. They were measured once, so after a resize (`width`/`height` props, `autoResize`, or an external resizer passing new sizes) the legend kept the first size's limits.
- When content above a chart (such as `childrenPlacement="top"` children) changes height during a hover, the cursor, tooltip and focus no longer land off by that shift. The chart now has uPlot re-measure the plot's position when its own box changes size.
