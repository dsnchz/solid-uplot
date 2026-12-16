import { Marker, SolidUplot, TooltipOverlay, useUplot } from "@dschz/solid-uplot";
import { type Component, For } from "solid-js";
import type uPlot from "uplot";

declare global {
  interface Window {
    __eventsChart?: uPlot;
  }
}

const data: uPlot.AlignedData = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  [20, 35, 30, 55, 40, 50, 65, 45, 70, 60, 80],
];

type ChartEvent = {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly label: string;
};

// "deploy" sits on a sample; "alert" sits between samples 6 and 7, so matching it to the cursor
// by x value (`event.x === cursor.xValue`) would never find it.
const events: ChartEvent[] = [
  { id: "deploy", x: 3, y: 55, label: "Deploy v2.3" },
  { id: "alert", x: 6.5, y: 55, label: "Alert fired" },
];

/** True while this chart's crosshair is within 6px of `x`, from the cursor on the bus. */
const useNearCursor = () => {
  const { u, pos, bus } = useUplot();
  return (x: number) => {
    const cursor = bus.data.cursor.state[u().root.id];
    return cursor != null && Math.abs(pos.x(x) - cursor.position.left) <= 6;
  };
};

const EventDot = (props: { event: ChartEvent }) => {
  const near = useNearCursor();
  const active = () => near(props.event.x);
  return (
    <span
      data-testid={`dot-${props.event.id}`}
      data-active={active() ? "true" : "false"}
      style={{
        display: "block",
        width: "10px",
        height: "10px",
        "border-radius": "50%",
        background: active() ? "rgb(220, 38, 38)" : "rgb(156, 163, 175)",
      }}
    />
  );
};

const EventsHere = () => {
  const near = useNearCursor();
  return (
    <For each={events.filter((e) => near(e.x))}>
      {(event) => <div data-testid="tooltip-event">{event.label}</div>}
    </For>
  );
};

/**
 * E2E fixture: event markers and a tooltip that both read the cursor from the bus. A marker
 * lights up when the crosshair reaches it, and the tooltip lists the events under the crosshair.
 * NOT linked in the sidebar - access via /test-events only.
 */
export const EventsPage: Component = () => (
  <div style={{ padding: "40px" }}>
    <SolidUplot
      id="events-chart"
      data={data}
      width={600}
      height={300}
      scales={{ x: { time: false, range: (_u, min, max) => [min, max] } }}
      series={[{}, { label: "A", stroke: "rgb(0, 0, 255)" }]}
      onCreate={(u) => (window.__eventsChart = u)}
    >
      <For each={events}>
        {(event) => (
          <Marker x={event.x} y={event.y}>
            <EventDot event={event} />
          </Marker>
        )}
      </For>
      <TooltipOverlay>
        <div
          style={{
            background: "white",
            border: "1px solid #ccc",
            padding: "4px",
          }}
        >
          <strong>Events</strong>
          <EventsHere />
        </div>
      </TooltipOverlay>
    </SolidUplot>
  </div>
);
