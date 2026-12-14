import { createPluginBus, SolidUplot, type SolidUplotPlugin } from "@dschz/solid-uplot";
import {
  focusSeries,
  type FocusSeriesPluginMessageBus,
  tooltip,
  type TooltipProps,
} from "@dschz/solid-uplot/plugins";
import { render } from "@solidjs/web";
import { type Component, createSignal, For } from "solid-js";
import type uPlot from "uplot";

import { FOCUS_PX, HEIGHT, type MountFn, sharedOptions, UNFOCUSED_ALPHA, WIDTH } from "./charts.ts";

/** A small but realistic tooltip: the hovered index and the first few series values. */
const Tip: Component<TooltipProps> = (props) => (
  <div
    style={{
      background: "white",
      border: "1px solid #ccc",
      padding: "4px",
      font: "12px sans-serif",
    }}
  >
    <div>#{props.cursor.idx}</div>
    <For each={props.seriesData.slice(0, 5)}>
      {(s) => (
        <div>
          {s.label}: {props.u.data[s.seriesIdx]?.[props.cursor.idx]?.toFixed(1)}
        </div>
      )}
    </For>
  </div>
);

export const mountSolid: MountFn = (container, s, data, onPaint) => {
  const bus = createPluginBus<FocusSeriesPluginMessageBus>();
  const [chartData, setChartData] = createSignal<uPlot.AlignedData>(data);
  const charts: uPlot[] = [];

  const plugins: SolidUplotPlugin<FocusSeriesPluginMessageBus>[] = [
    { hooks: { draw: onPaint } },
    ...(s.plugins === "none"
      ? []
      : [focusSeries({ pxThreshold: FOCUS_PX, unfocusedAlpha: UNFOCUSED_ALPHA })]),
    ...(s.plugins === "focus+tooltip" ? [tooltip(Tip)] : []),
  ];

  const dispose = render(
    () => (
      <For each={Array.from({ length: s.charts })}>
        {() => (
          <SolidUplot
            {...sharedOptions(s)}
            width={WIDTH}
            height={HEIGHT}
            data={chartData()}
            pluginBus={bus}
            plugins={plugins}
            onCreate={(u) => charts.push(u)}
          />
        )}
      </For>
    ),
    container,
  );

  return {
    overs: () => charts.map((u) => u.over),
    setData: (next) => setChartData(() => next),
    destroy: () => {
      dispose();
      container.replaceChildren();
    },
  };
};
