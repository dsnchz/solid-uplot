import { Overlay, SolidUplot, useUplot } from "@dschz/solid-uplot";
import { type Component, Show } from "solid-js";
import type uPlot from "uplot";

declare global {
  interface Window {
    __selectionChart?: uPlot;
  }
}

const data: uPlot.AlignedData = [
  Array.from({ length: 101 }, (_, i) => i),
  Array.from({ length: 101 }, (_, i) => 50 + 30 * Math.sin(i / 8)),
];

/** The README's Selection example, as documented: a summary with a "Zoom in" button. */
const SelectionSummary = () => {
  const { u, data, selection, clearSelection } = useUplot();
  const count = () => {
    const current = selection();
    if (!current) return 0;
    return data()[0].filter((x) => x >= current.x.min && x <= current.x.max).length;
  };
  const zoomIn = () => {
    const current = selection();
    if (!current) return;
    u().setScale("x", { min: current.x.min, max: current.x.max });
    clearSelection();
  };
  return (
    <Show when={selection()}>
      {(current) => (
        <div
          data-testid="selection-summary"
          style={{
            position: "absolute",
            left: `${current().left + current().width}px`,
            "pointer-events": "auto",
          }}
        >
          {count()} points
          <Show when={!current().dragging}>
            <button onClick={zoomIn}>Zoom in</button>
          </Show>
        </div>
      )}
    </Show>
  );
};

export const SelectionPage: Component = () => (
  <SolidUplot
    id="selection-chart"
    data={data}
    series={[{}, { label: "A", stroke: "#2563eb" }]}
    scales={{ x: { time: false } }}
    cursor={{ drag: { x: true, y: false, setScale: false } }}
    width={600}
    height={300}
    onCreate={(u) => (window.__selectionChart = u)}
  >
    <Overlay>
      <SelectionSummary />
    </Overlay>
  </SolidUplot>
);
