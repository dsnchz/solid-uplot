---
"@dschz/solid-uplot": minor
---

Add `useUplot().cursor()`: this chart's cursor (`idx`, `xValue`, `position`), or `undefined` while the pointer is not over a data point. It is a shorthand for `bus.data.cursor.state[u().root.id]`, so any chart child can follow the cursor without the bus lookup. Inside `<TooltipOverlay>` it is always defined, so tooltip content can read it directly instead of taking the cursor as a prop:

```tsx
const Tooltip = () => {
  const { cursor, data } = useUplot();
  return <div>{data()[1][cursor()!.idx]}</div>;
};

<TooltipOverlay>
  <Tooltip />
</TooltipOverlay>;
```
