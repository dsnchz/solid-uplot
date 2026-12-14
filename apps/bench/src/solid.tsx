import { createPluginBus, Overlay, SolidUplot, type SolidUplotPlugin } from "@dschz/solid-uplot";
import {
  focusSeries,
  type FocusSeriesPluginMessageBus,
  legend,
  type LegendProps,
  tooltip,
  type TooltipProps,
} from "@dschz/solid-uplot/plugins";
import { render } from "@solidjs/web";
import { type Component, createSignal, For } from "solid-js";
import type uPlot from "uplot";

import {
  FOCUS_PX,
  HEIGHT,
  markerXs,
  type MountFn,
  sharedOptions,
  UNFOCUSED_ALPHA,
  WIDTH,
} from "./charts.ts";
import { hasFocus } from "./scenarios.ts";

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

/** Like uPlot's built-in legend: the x value and every series' value at the cursor. */
const LegendTable: Component<LegendProps> = (props) => {
  const idx = () => props.bus.data.cursor.state[props.u.root.id]?.idx;

  return (
    <table style={{ background: "white", font: "12px sans-serif" }}>
      <tbody>
        <tr>
          <th>x</th>
          <td>{props.u.data[0][idx() ?? -1] ?? "--"}</td>
        </tr>
        <For each={props.seriesData}>
          {(s) => (
            <tr>
              <th>{s.label}</th>
              <td>{props.u.data[s.seriesIdx]?.[idx() ?? -1]?.toFixed(2) ?? "--"}</td>
            </tr>
          )}
        </For>
      </tbody>
    </table>
  );
};

export const mountSolid: MountFn = (container, s, data, onPaint) => {
  const bus = createPluginBus<FocusSeriesPluginMessageBus>();
  const [chartData, setChartData] = createSignal<uPlot.AlignedData>(data);
  const charts: uPlot[] = [];

  const plugins: SolidUplotPlugin<FocusSeriesPluginMessageBus>[] = [
    { hooks: { draw: onPaint } },
    ...(hasFocus(s.plugins)
      ? [focusSeries({ pxThreshold: FOCUS_PX, unfocusedAlpha: UNFOCUSED_ALPHA })]
      : []),
    ...(s.plugins === "focus+tooltip" ? [tooltip(Tip)] : []),
    ...(s.plugins === "legend" ? [legend(LegendTable)] : []),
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
          >
            {s.overlays ? (
              <Overlay>
                {(pos) => (
                  <For each={markerXs(s.overlays!)}>
                    {(x) => (
                      <div
                        style={{
                          position: "absolute",
                          top: "0",
                          width: "1px",
                          height: "100%",
                          background: "#888",
                          left: `${pos.x(x)}px`,
                        }}
                      />
                    )}
                  </For>
                )}
              </Overlay>
            ) : undefined}
          </SolidUplot>
        )}
      </For>
    ),
    container,
  );

  return {
    overs: () => charts.map((u) => u.over),
    uplots: () => charts,
    setData: (next) => setChartData(() => next),
    destroy: () => {
      dispose();
      container.replaceChildren();
    },
  };
};
