import {
  createPluginBus,
  LegendOverlay,
  SolidUplot,
  TooltipOverlay,
  useUplot,
} from "@dschz/solid-uplot";
import { focusSeries, type FocusSeriesPluginMessageBus } from "@dschz/solid-uplot/plugins";
import { getSeriesData } from "@dschz/solid-uplot/utils";
import { type Component, For } from "solid-js";

const bus = createPluginBus<FocusSeriesPluginMessageBus>();

/** Tooltip content: the cursor and the chart both come from useUplot(). */
const CustomTooltip: Component = () => {
  const { u, data, cursor } = useUplot();
  const idx = () => cursor()!.idx; // always defined inside <TooltipOverlay>
  return (
    <div class="rounded-lg border border-gray-200 bg-white p-2 shadow-lg">
      <div class="mb-1 text-sm font-medium">X: {idx()}</div>
      <For each={getSeriesData(u())}>
        {(series) => {
          const value = () => data()[series.seriesIdx]?.[idx()];
          return (
            <div class="flex items-center gap-2">
              <div
                class="h-2 w-2 rounded-full"
                style={{ "background-color": series.stroke as string }}
              />
              <span class="text-sm">
                {series.label}: {value()}
              </span>
            </div>
          );
        }}
      </For>
    </div>
  );
};

/** Legend content: reads the chart's series with useUplot(). */
const CustomLegend: Component = () => {
  const { u } = useUplot();
  return (
    <div class="flex items-center gap-4 rounded-md bg-white/90 px-3 py-2 text-sm backdrop-blur-sm">
      <For each={getSeriesData(u())}>
        {(series) => (
          <div class="flex items-center gap-2">
            <div
              class="h-3 w-3 rounded-full"
              style={{ "background-color": series.stroke as string }}
            />
            <span class="font-medium text-gray-700">{series.label}</span>
          </div>
        )}
      </For>
    </div>
  );
};

export const PluginShowcase: Component = () => {
  return (
    <SolidUplot
      data={[
        [0, 1, 2, 3], // x values
        [10, 20, 30, 40], // y values for series 1
        [15, 25, 35, 45], // y values for series 2
      ]}
      width={500}
      height={300}
      scales={{
        x: {
          time: false,
        },
      }}
      series={[
        {},
        {
          label: "Series 1",
          stroke: "#1f77b4",
        },
        {
          label: "Series 2",
          stroke: "#ff7f0e",
        },
      ]}
      plugins={[focusSeries({ pxThreshold: 5 })]}
      pluginBus={bus}
    >
      <TooltipOverlay>
        <CustomTooltip />
      </TooltipOverlay>
      <LegendOverlay>
        <CustomLegend />
      </LegendOverlay>
    </SolidUplot>
  );
};
