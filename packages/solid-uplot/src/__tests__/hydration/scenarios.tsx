import { type Component, createMemo, Loading } from "solid-js";
import type uPlot from "uplot";

import { Overlay, useUplot } from "../../chart.tsx";
import { createPluginBus } from "../../createPluginBus.ts";
import { LoadingOverlay } from "../../LoadingOverlay.tsx";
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
  /**
   * Text that reads the chart, so it renders only on the client once the chart exists: never in
   * the server's markup. Rendered under `[data-client-only]` (or inside the chart).
   */
  readonly clientOnlyText?: readonly string[];
  /** Runs on the client after the client-only text has appeared (e.g. lands pending data). */
  readonly afterHydrate?: () => void;
};

/** A child that reads the chart: on the server, and until the chart exists, it waits. */
const ChartId: Component = () => {
  const { u } = useUplot();
  return <span data-client-only="">chart {u().root.id}</span>;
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
  () => {
    const charts: uPlot[] = [];
    return {
      name: "children that read the chart",
      charts,
      childText: "Latency",
      clientOnlyText: ["chart latency", "marker at"],
      App: () => (
        <SolidUplot
          id="latency"
          width={400}
          height={200}
          data={DATA}
          series={SERIES}
          plugins={[tooltip(() => <span>tip</span>)]}
          onCreate={(u) => charts.push(u)}
        >
          <h2>Latency</h2>
          <Overlay>{(pos) => <span>marker at {pos.x(3)}</span>}</Overlay>
          <Loading>
            <ChartId />
          </Loading>
        </SolidUplot>
      ),
    };
  },
  () => {
    const charts: uPlot[] = [];
    // Never lands on the server; the client lands it after hydration (afterHydrate).
    const data = Promise.withResolvers<uPlot.AlignedData>();
    return {
      name: "a loading overlay (with error handling) while the data loads",
      charts,
      childText: "Throughput",
      clientOnlyText: ["loading data"],
      afterHydrate: () => data.resolve(DATA),
      App: () => {
        const value = createMemo(() => data.promise);
        return (
          <SolidUplot
            id="throughput"
            width={400}
            height={200}
            data={value()}
            series={SERIES}
            plugins={[tooltip(() => <span>tip</span>)]}
            onCreate={(u) => charts.push(u)}
          >
            <h2>Throughput</h2>
            <LoadingOverlay error={() => <span>failed</span>}>
              <span>loading data</span>
            </LoadingOverlay>
          </SolidUplot>
        );
      },
    };
  },
];
