import { Overlay, SolidUplot } from "@dschz/solid-uplot";
import { type Component, createSignal } from "solid-js";
import type uPlot from "uplot";

declare global {
  interface Window {
    __overlayChart?: uPlot;
  }
}

const data: uPlot.AlignedData = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  [20, 35, 30, 55, 40, 50, 65, 45, 70, 60, 80],
];

// The marker is pinned to the data point at x = 5 (y = 50).
const MARK_X = 5;
const MARK_Y = 50;

/**
 * E2E fixture for <Overlay>: a marker pinned to a data point drawn as a big red dot.
 * NOT linked in the sidebar - access via /test-overlay only.
 */
export const OverlayPage: Component = () => {
  const [width, setWidth] = createSignal(600);
  const [clicks, setClicks] = createSignal(0);

  return (
    <div style={{ padding: "40px" }}>
      <button type="button" data-testid="widen" onClick={() => setWidth(900)}>
        Widen
      </button>
      <SolidUplot
        id="overlay-chart"
        data={data}
        width={width()}
        height={300}
        scales={{ x: { time: false, range: (_u, min, max) => [min, max] } }}
        series={[
          {},
          {
            label: "A",
            stroke: "rgb(0, 0, 255)",
            points: { show: true, size: 14, fill: "rgb(255, 0, 0)", stroke: "rgb(255, 0, 0)" },
          },
        ]}
        onCreate={(u) => (window.__overlayChart = u)}
      >
        <Overlay>
          {(pos) => (
            <div
              data-testid="marker"
              style={{
                position: "absolute",
                left: `${pos.x(MARK_X) - 2}px`,
                top: `${pos.y(MARK_Y) - 2}px`,
                width: "4px",
                height: "4px",
                outline: "1px solid black",
              }}
            />
          )}
        </Overlay>
        {/* Clickable overlay content: only pointer-events, no event handling for uPlot. */}
        <Overlay>
          <button
            type="button"
            data-testid="overlay-button"
            style={{ position: "absolute", left: "20px", top: "20px", "pointer-events": "auto" }}
            onClick={() => setClicks((n) => n + 1)}
          >
            clicked {clicks()}
          </button>
        </Overlay>
      </SolidUplot>
    </div>
  );
};
