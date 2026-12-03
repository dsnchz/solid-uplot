import type { Component } from "solid-js";
import type uPlot from "uplot";

import { createPluginBus } from "../../createPluginBus.ts";
import { focusSeries } from "../../plugins/focusSeries.ts";
import { legend } from "../../plugins/legend.tsx";
import { tooltip } from "../../plugins/tooltip.tsx";
import { SolidUplot } from "../../SolidUplot.tsx";

const DATA: uPlot.AlignedData = [
  [1, 2, 3, 4, 5],
  [10, 20, 30, 40, 50],
];
const SERIES: uPlot.Series[] = [{}, { label: "Series 1", stroke: "red" }];

export type Scenario = {
  readonly name: string;
  readonly App: Component;
  /** Every chart the scenario created on the client, in creation order. */
  readonly charts: uPlot[];
  /** Text of the children the server rendered beside the chart. */
  readonly childText: string;
};

/** Each call returns a fresh scenario, so the server and client halves never share state. */
export const scenarios: readonly (() => Scenario)[] = [
  () => {
    const charts: uPlot[] = [];
    return {
      name: "explicit id, children on top, plugins",
      charts,
      childText: "Revenue",
      App: () => (
        <SolidUplot
          id="sales"
          width={400}
          height={200}
          data={DATA}
          series={SERIES}
          pluginBus={createPluginBus()}
          plugins={[
            focusSeries(),
            tooltip(() => <span>tip</span>),
            legend(() => <span>legend</span>),
          ]}
          onCreate={(u) => charts.push(u)}
        >
          <h2>Revenue</h2>
        </SolidUplot>
      ),
    };
  },
  () => {
    const charts: uPlot[] = [];
    return {
      name: "generated id, children at the bottom",
      charts,
      childText: "Footnote",
      App: () => (
        <SolidUplot
          width={300}
          height={150}
          data={DATA}
          series={SERIES}
          childrenPlacement="bottom"
          plugins={[tooltip(() => <span>tip</span>)]}
          onCreate={(u) => charts.push(u)}
        >
          <p>Footnote</p>
        </SolidUplot>
      ),
    };
  },
];
