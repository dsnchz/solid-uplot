import { type JSX, render } from "@solidjs/web";
import { type Component, createSignal, merge, omit, runWithOwner, Show } from "solid-js";
import type uPlot from "uplot";

import type { UplotPluginFactory } from "../createPluginBus.ts";
import {
  createElementSize,
  type TooltipCursorPlacement,
  tooltipPosition,
} from "../tooltipPosition.ts";
import type { CursorData } from "../utils/getCursorData.ts";
import { getSeriesData, type SeriesDatum } from "../utils/getSeriesData.ts";
import type { FocusSeriesPluginMessageBus } from "./focusSeries.ts";
import type { FocusSeriesPluginMessage } from "./focusSeries.ts";

export type { TooltipCursorPlacement };

/**
 * Props passed to the custom tooltip SolidJS component.
 *
 * The tooltip plugin automatically provides these props to your custom component,
 * ensuring it always receives the latest cursor data from the cursor plugin via
 * the plugin bus system. This creates a reactive data flow where cursor movements
 * immediately trigger tooltip updates with fresh position and data information.
 *
 * @deprecated For the deprecated `tooltip()` plugin. Use the `<TooltipOverlay>` child component from `@dschz/solid-uplot` instead: `<TooltipOverlay {...options}>{(cursor) => <MyTooltip idx={cursor().idx} />}</TooltipOverlay>`, with the content reading the chart through `useUplot()`. Showing or hiding it leaves the chart alone, while changing `plugins` recreates it.
 */
export type TooltipProps = {
  /** The uPlot instance for accessing chart configuration and data */
  readonly u: uPlot;
  /**
   * Current cursor data including position and data index, automatically updated
   * by the cursor plugin and passed via the plugin bus system
   */
  readonly cursor: CursorData;
  /** Array of series metadata for all series in the chart */
  readonly seriesData: SeriesDatum[];
  /**
   * Optional focus series data from the focusSeries plugin.
   *
   * This is automatically updated by the focusSeries plugin and passed via the plugin bus system.
   * You can use this to determine if a series is focused and apply different styling for content
   * in your tooltip component.
   */
  readonly focusedSeries?: FocusSeriesPluginMessage;
};

/**
 * Container styling and accessibility props for the tooltip wrapper.
 */
type TooltipRootProps = {
  /**
   * HTML id attribute for the tooltip root
   *
   * @default `${chartId}-tooltip`, from the chart's `id`
   */
  readonly id?: string;
  /**
   * CSS class name for the tooltip root
   *
   * @default undefined
   */
  readonly class?: string;
  /**
   * Inline styles for the tooltip root
   *
   * @default {}
   */
  readonly style?: JSX.CSSProperties;
  /**
   * The z-index of the tooltip root
   * @default 20
   */
  readonly zIndex?: number;
};

/**
 * Configuration options for tooltip behavior.
 */
type TooltipConfigOptions = {
  /**
   * Preferred corner of the tooltip (relative to the cursor)
   * @default "top-left"
   */
  readonly placement?: TooltipCursorPlacement;
  /**
   * Use fixed positioning for the tooltip. Set to true when the chart is in a
   * fixed positioning context (like a dialog or modal) to prevent tooltip clipping.
   * @default false
   */
  readonly fixed?: boolean;
  /**
   * Optional callback to process or modify the calculated tooltip position.
   * Receives the calculated position and placement preference, and should return a position object with the same structure.
   * Use this to implement custom positioning logic or constraints.
   *
   * @param position - The calculated position with left and top coordinates
   * @param placement - The placement preference that was used for calculation
   * @returns Modified position object with left and top coordinates
   *
   * @example
   * ```ts
   * onPositionCalculated: (position, placement) => ({
   *   left: Math.max(0, position.left), // Prevent negative positioning
   *   top: placement.includes('top') ? position.top - 5 : position.top + 10
   * })
   * ```
   */
  readonly onPositionCalculated?: (
    position: { left: number; top: number },
    placement: TooltipCursorPlacement,
  ) => {
    left: number;
    top: number;
  };
};

/**
 * Combined options for the tooltip plugin including container props and behavior config.
 *
 * @deprecated For the deprecated `tooltip()` plugin; `<TooltipOverlay>` takes the same options as props.
 */
export type TooltipPluginOptions = TooltipRootProps & TooltipConfigOptions;

/**
 * Creates a tooltip plugin that displays custom content when hovering over charts.
 *
 * This plugin renders a custom SolidJS component as a tooltip that follows the cursor
 * and displays contextual information about the data point being hovered.
 *
 * **Features:**
 * - Custom SolidJS component rendering
 * - Automatic positioning with edge detection and flipping
 * - Scroll-aware positioning that works with page scrolling
 * - Configurable placement preferences
 * - Position callback for custom positioning logic or overrides
 * - Accessible tooltip with proper ARIA attributes
 * - Automatic cleanup and memory management
 *
 * **Requirements:**
 * - Nothing extra: it reads the chart's built-in cursor state.
 *
 * **Usage:**
 * ```typescript
 * import { tooltip, type TooltipProps } from '@dschz/solid-uplot/plugins';
 * import type { Component } from 'solid-js';
 *
 * // Custom tooltip component MUST accept TooltipProps
 * const MyTooltip: Component<TooltipProps> = (props) => {
 *   const xDate = () => new Date(props.cursor.xValue * 1000).toLocaleDateString();
 *
 *   return (
 *     <div style={{
 *       background: "white", border: "1px solid #ccc", padding: "8px",
 *       "border-radius": "4px", "box-shadow": "0 2px 4px rgba(0,0,0,0.1)"
 *     }}>
 *       <div style={{ "font-weight": "bold", "margin-bottom": "8px" }}>
 *         {xDate()}
 *       </div>
 *       <For each={props.seriesData}>
 *         {(series) => {
 *           // Fetch data value using series index and cursor position
 *           const value = () => props.u.data[series.seriesIdx]?.[props.cursor.idx];
 *
 *           return (
 *             <Show when={series.visible}>
 *               <div style={{ display: "flex", "align-items": "center", "margin-bottom": "4px" }}>
 *                 <div style={{
 *                   width: "10px", height: "10px", "border-radius": "50%",
 *                   "background-color": series.stroke, "margin-right": "6px"
 *                 }} />
 *                 <span style={{ color: series.stroke }}>
 *                   {series.label}: {value()?.toFixed(2)}
 *                 </span>
 *               </div>
 *             </Show>
 *           );
 *         }}
 *       </For>
 *     </div>
 *   );
 * };
 *
 * <SolidUplot
 *   // ... other props
 *   plugins={[tooltip(MyTooltip, { placement: "top-right" })]}
 * />
 * ```
 *
 * **Custom Tooltip Component Requirements:**
 * - Must accept `TooltipProps` as props type (exported from '@dschz/solid-uplot/plugins')
 * - Must be a valid SolidJS Component
 * - Receives: `u` (uPlot instance), `cursor` (position/data), `seriesData` (series metadata)
 * - Use `props.u.data[series.seriesIdx][props.cursor.idx]` to fetch data values
 *
 * @deprecated Use the `<TooltipOverlay>` child component from `@dschz/solid-uplot` instead: `<TooltipOverlay {...options}>{(cursor) => <MyTooltip idx={cursor().idx} />}</TooltipOverlay>`, with the content reading the chart through `useUplot()`. Showing or hiding it leaves the chart alone, while changing `plugins` recreates it.
 *
 * @param Component - SolidJS component to render as the tooltip content
 * @param options - Configuration options for tooltip behavior and styling
 * @returns A plugin factory function that creates the tooltip plugin instance
 */
export const tooltip = (
  Component: Component<TooltipProps>,
  options: TooltipPluginOptions = {},
): UplotPluginFactory<FocusSeriesPluginMessageBus> => {
  return ({ bus, owner }) => {
    let tooltipRoot!: HTMLDivElement;
    let dispose!: () => void;

    // `u.data` is not reactive. Bumped on every chart data update and read through the `u`
    // prop, so a hovered tooltip re-reads the values under an unchanged cursor index.
    const [dataRevision, setDataRevision] = createSignal(0);
    const chart = (u: uPlot) => {
      dataRevision();
      return u;
    };

    return {
      hooks: {
        ready: (u: uPlot) => {
          const seriesData = getSeriesData(u);

          const TooltipRoot = () => {
            const _options = merge(
              {
                placement: "top-left" as TooltipCursorPlacement,
                fixed: false,
                id: `${u.root.id}-tooltip`,
                style: {},
                zIndex: 20,
              },
              options,
            );

            const chartCursorData = () => bus.data.cursor.state[u.root.id];

            const containerProps = omit(_options, "placement", "fixed", "onPositionCalculated");

            return (
              <Show when={chartCursorData()}>
                {(cursor) => {
                  const [size, measure] = createElementSize();
                  const position = () =>
                    tooltipPosition(
                      u,
                      cursor(),
                      size(),
                      _options.placement,
                      _options.fixed,
                      _options.onPositionCalculated,
                    );

                  return (
                    <div
                      ref={(el) => {
                        tooltipRoot = el;
                        measure(el);
                      }}
                      id={containerProps.id}
                      class={containerProps.class}
                      role="tooltip"
                      aria-label="Chart tooltip"
                      style={{
                        position: _options.fixed ? "fixed" : "absolute",
                        "z-index": containerProps.zIndex,
                        "pointer-events": "none",
                        left: `${position().left}px`,
                        top: `${position().top}px`,
                        ...containerProps.style,
                      }}
                    >
                      <Component
                        u={chart(u)}
                        seriesData={seriesData}
                        cursor={cursor()}
                        focusedSeries={bus.data.focusSeries}
                      />
                    </div>
                  );
                }}
              </Show>
            );
          };

          // Mount under the chart component's owner so app context reaches the tooltip.
          dispose = runWithOwner(owner ?? null, () => render(() => <TooltipRoot />, u.root));
        },
        setData: () => {
          setDataRevision((revision) => revision + 1);
        },
        destroy: () => {
          dispose();
          tooltipRoot?.remove();
        },
      },
    };
  };
};
