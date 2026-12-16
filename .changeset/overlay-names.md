---
"@dschz/solid-uplot": minor
---

Rename `<Tooltip>` and `<Legend>` to `<TooltipOverlay>` and `<LegendOverlay>` (and their props types to `TooltipOverlayProps` and `LegendOverlayProps`), to match `<Overlay>` and `<LoadingOverlay>`. Every component that places content over the chart is now an `*Overlay`, the deprecated `tooltip()` and `legend()` plugins no longer differ from the components by case alone, and `Tooltip` and `Legend` are free for your own content components:

```tsx
<TooltipOverlay>{(cursor) => <Tooltip idx={cursor().idx} />}</TooltipOverlay>
```

The old names (`Tooltip`, `Legend`, `TooltipComponentProps`, `LegendComponentProps`) are still exported as deprecated aliases of the same components and types, so existing code keeps working. They will be removed in 2.0.
