import { type JSX, render } from "@solidjs/web";
import { type Component, merge, omit, runWithOwner } from "solid-js";
import type uPlot from "uplot";

import type { SolidUplotPluginBus, UplotPluginFactory } from "../createPluginBus.ts";
import { legendContainerStyle, type LegendPlacement } from "../legendStyle.ts";
import { getSeriesData, type SeriesDatum } from "../utils/getSeriesData.ts";
import type { FocusSeriesPluginMessageBus } from "./focusSeries.ts";

export type { LegendPlacement };

/**
 * Props passed to the custom legend SolidJS component.
 *
 * The legend plugin automatically provides these props to your custom component, ensuring it always
 * receives the latest series data from the chart via the plugin bus system. This creates a reactive
 * data flow where series data changes immediately trigger legend updates with fresh data information.
 *
 * @deprecated For the deprecated `legend()` plugin. Use the `<LegendOverlay>` child component from `@dschz/solid-uplot` instead: `<LegendOverlay {...options}><MyLegend /></LegendOverlay>`, with the content reading the chart through `useUplot()`. Showing or hiding it leaves the chart alone, while changing `plugins` recreates it.
 */
export type LegendProps = {
  readonly u: uPlot;
  readonly seriesData: SeriesDatum[];
  readonly bus: SolidUplotPluginBus<FocusSeriesPluginMessageBus>;
};

type LegendRootProps = {
  /**
   * HTML id attribute for the legend root
   * @default `${chartId}-legend`, from the chart's `id`
   */
  readonly id?: string;
  /**
   * CSS class name for the legend root
   */
  readonly class?: string;
  /**
   * Inline styles for the legend root
   */
  readonly style?: JSX.CSSProperties;
  /**
   * The z-index of the legend root
   * @default 10
   */
  readonly zIndex?: number;
};

type LegendConfigOptions = {
  /**
   * Legend placement within the chart area
   * @default "top-left"
   */
  readonly placement?: LegendPlacement;
  /**
   * Pixel offset from the chart edges
   * @default 8
   */
  readonly pxOffset?: number;
};

/**
 * @deprecated For the deprecated `legend()` plugin; `<LegendOverlay>` takes the same options as props.
 */
export type LegendPluginOptions = LegendRootProps & LegendConfigOptions;

/**
 * Creates a simple, opinionated legend plugin that displays custom legend content
 * overlaid on the chart's drawing area.
 *
 * **Design Philosophy:**
 * - Opinionated positioning: only top-left or top-right corners
 * - Size-constrained: legend cannot exceed chart drawing area dimensions
 * - Layout-agnostic: user controls internal layout and styling
 * - Non-interfering: designed to work harmoniously with chart interactions
 *
 * **Features:**
 * - Positioned within u.over element (chart drawing area)
 * - Automatic size constraints to prevent overflow
 * - Scroll handling for overflowing content
 * - Plugin bus integration for reactive updates
 *
 * @deprecated Use the `<LegendOverlay>` child component from `@dschz/solid-uplot` instead: `<LegendOverlay {...options}><MyLegend /></LegendOverlay>`, with the content reading the chart through `useUplot()`. Showing or hiding it leaves the chart alone, while changing `plugins` recreates it.
 *
 * @param Component - SolidJS component to render as the legend content
 * @param options - Configuration options for legend behavior and styling
 * @returns A plugin factory function that creates the legend plugin instance
 */
export const legend = (
  Component: Component<LegendProps>,
  options: LegendPluginOptions = {},
): UplotPluginFactory<FocusSeriesPluginMessageBus> => {
  return ({ bus, owner }) => {
    let legendRoot!: HTMLDivElement;
    let dispose!: () => void;

    return {
      hooks: {
        ready: (u: uPlot) => {
          const seriesData = getSeriesData(u);

          const LegendRoot = () => {
            const _options = merge(
              {
                placement: "top-left" as LegendPlacement,
                pxOffset: 8,
                id: `${u.root.id}-legend`,
                zIndex: 10,
              },
              options,
            );

            const containerProps = omit(_options, "placement", "pxOffset");

            const containerStyle = () =>
              legendContainerStyle(
                _options.placement,
                _options.pxOffset,
                containerProps.zIndex,
                containerProps.style,
              );

            return (
              <div
                ref={legendRoot}
                id={containerProps.id}
                class={containerProps.class}
                role="group"
                aria-label="Chart legend"
                style={containerStyle()}
              >
                <Component u={u} seriesData={seriesData} bus={bus} />
              </div>
            );
          };

          // Mount under the chart component's owner so app context reaches the legend.
          dispose = runWithOwner(owner ?? null, () => render(() => <LegendRoot />, u.over));
        },
        destroy: () => {
          dispose();
          legendRoot?.remove();
        },
      },
    };
  };
};
