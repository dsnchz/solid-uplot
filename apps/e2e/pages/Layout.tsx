import { createPluginBus, SolidUplot } from "@dschz/solid-uplot";
import { legend, type LegendProps } from "@dschz/solid-uplot/plugins";
import { type Component, createSignal } from "solid-js";

const data = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [10, 20, 15, 25, 30, 28, 35, 40, 38, 45],
];

const series = [{}, { label: "Series A", stroke: "#3b82f6", width: 2 }];

/** Far wider than any chart on this page, so the legend's max-width always applies. */
const WideLegend: Component<LegendProps> = () => (
  <div style={{ width: "2000px", height: "1000px", background: "#eef" }}>wide legend</div>
);

const shiftBus = createPluginBus();

/**
 * E2E fixtures for layout that changes after the chart is created.
 * NOT linked in the sidebar - access via /test-layout only.
 */
export const Layout: Component = () => {
  const [wide, setWide] = createSignal(false);
  // Grows only once the cursor passes index 5: the layout shifts during a move inside the
  // chart, after uPlot measured the plot's position on entry.
  const pastMiddle = () => (shiftBus.data.cursor.state["shift-chart"]?.idx ?? 0) >= 5;

  return (
    <div style={{ padding: "40px" }}>
      <section data-testid="legend-section">
        <h2>Legend size after a chart resize</h2>
        <button type="button" data-testid="toggle-width" onClick={() => setWide((w) => !w)}>
          Toggle width
        </button>
        <SolidUplot
          id="legend-chart"
          data={data}
          series={series}
          width={wide() ? 800 : 400}
          height={250}
          scales={{ x: { time: false } }}
          plugins={[legend(WideLegend, { id: "test-legend", pxOffset: 8 })]}
        />
      </section>

      <section data-testid="shift-section" style={{ "margin-top": "40px" }}>
        <h2>Content above the chart grows during a hover</h2>
        <SolidUplot
          id="shift-chart"
          data={data}
          series={series}
          width={600}
          height={300}
          scales={{ x: { time: false }, y: { range: [0, 100] } }}
          pluginBus={shiftBus}
        >
          <div
            data-testid="hover-banner"
            style={{
              height: pastMiddle() ? "80px" : "0px",
              overflow: "hidden",
              background: "#fde",
            }}
          >
            Past the middle
          </div>
        </SolidUplot>
      </section>
    </div>
  );
};
