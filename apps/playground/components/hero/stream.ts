import type uPlot from "uplot";

/**
 * A simulated latency feed for the hero chart: one sample per minute, two series (p50 and p95), with
 * deploys and incidents that recur on a fixed cycle. Every value is a pure function of the sample's
 * index, so the chart looks the same on every visit while it streams.
 */

/** Seconds between samples. */
export const STEP = 60;
/** Samples on screen: six hours. */
export const WINDOW = 360;
/** Where the stream starts: a full window that already holds an incident and its deploys. */
export const FIRST_HEAD = WINDOW + 40;

const CYCLE = 240;
const INCIDENT_START = 152;
const INCIDENT_LENGTH = 30;

export type Deploy = {
  readonly id: string;
  readonly time: number;
  readonly title: string;
  readonly kind: "web" | "api" | "rollback";
};

export type Incident = {
  readonly id: string;
  readonly start: number;
  readonly end: number;
  readonly title: string;
};

export type StreamWindow = {
  readonly data: uPlot.AlignedData;
  readonly deploys: readonly Deploy[];
  readonly incidents: readonly Incident[];
};

/** Deterministic noise in [-0.5, 0.5). */
const noise = (i: number) => {
  const n = Math.sin(i * 12.9898) * 43758.5453;
  return n - Math.floor(n) - 0.5;
};

const incidentAt = (i: number) => {
  const phase = (i % CYCLE) - INCIDENT_START;
  return phase >= 0 && phase <= INCIDENT_LENGTH ? Math.sin((phase / INCIDENT_LENGTH) * Math.PI) : 0;
};

const p50At = (i: number) =>
  Math.round(
    80 + 18 * Math.sin(i / 23) + 7 * Math.sin(i / 5.3) + 8 * noise(i) + 70 * incidentAt(i),
  );

const p95At = (i: number) =>
  Math.round(1.8 * p50At(i) + 20 * Math.sin(i / 11) + 14 * noise(i + 7919) + 190 * incidentAt(i));

const deploysOfCycle = (
  cycle: number,
): { offset: number; title: string; kind: Deploy["kind"] }[] => [
  { offset: 40, title: `web v5.${cycle}.0`, kind: "web" },
  { offset: INCIDENT_START - 2, title: `api v2.${cycle}.0 (cache change)`, kind: "api" },
  {
    offset: INCIDENT_START + INCIDENT_LENGTH + 3,
    title: `api v2.${cycle}.1 (rollback)`,
    kind: "rollback",
  },
];

/**
 * The window ending just before sample `head`. `anchor` is the time (in seconds) of sample 0, so
 * the newest sample can read as "now".
 */
export const windowAt = (head: number, anchor: number): StreamWindow => {
  const first = head - WINDOW;
  const time = (i: number) => anchor + i * STEP;
  const xs: number[] = [];
  const p50: number[] = [];
  const p95: number[] = [];
  for (let i = first; i < head; i++) {
    xs.push(time(i));
    p50.push(p50At(i));
    p95.push(p95At(i));
  }

  const deploys: Deploy[] = [];
  const incidents: Incident[] = [];
  for (let cycle = Math.floor(first / CYCLE); cycle <= Math.floor(head / CYCLE); cycle++) {
    const base = cycle * CYCLE;
    for (const deploy of deploysOfCycle(cycle)) {
      const i = base + deploy.offset;
      if (i >= first && i < head) {
        deploys.push({
          id: `${cycle}-${deploy.offset}`,
          time: time(i),
          title: deploy.title,
          kind: deploy.kind,
        });
      }
    }
    const start = base + INCIDENT_START;
    const end = start + INCIDENT_LENGTH;
    if (end > first && start < head) {
      incidents.push({
        id: `incident-${cycle}`,
        start: time(Math.max(start, first)),
        end: time(Math.min(end, head - 1)),
        title: "Cache stampede",
      });
    }
  }

  return { data: [xs, p50, p95], deploys, incidents };
};
