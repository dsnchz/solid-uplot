import { captureArtifact } from "@solidjs/diagnostics";
import { cleanup, render, waitFor } from "@solidjs/testing-library";
import type { JSX } from "@solidjs/web";
import {
  createContext,
  createMemo,
  createSignal,
  Errored,
  flush,
  isPending,
  Loading,
  Show,
  useContext,
} from "solid-js";
import type uPlot from "uplot";
import { afterEach, describe, expect, type MockInstance, test, vi } from "vitest";

import { Overlay } from "../chart.tsx";
import { createPluginBus } from "../createPluginBus.ts";
import { legend } from "../plugins/legend.tsx";
import { tooltip } from "../plugins/tooltip.tsx";
import { SolidUplot } from "../SolidUplot.tsx";

const SERIES: uPlot.Series[] = [{}, { label: "Series 1", stroke: "red" }];
const D1: uPlot.AlignedData = [
  [1, 2, 3],
  [10, 20, 30],
];
const D2: uPlot.AlignedData = [
  [1, 2, 3, 4],
  [5, 6, 7, 8],
];

/** An async source whose answers the test resolves by hand, one per request. */
const createControlledSource = <T,>() => {
  const requests: PromiseWithResolvers<T>[] = [];
  return {
    request: () => {
      const next = Promise.withResolvers<T>();
      requests.push(next);
      return next.promise;
    },
    resolve: (index: number, value: T) => requests[index]!.resolve(value),
    reject: (index: number, error: Error) => requests[index]!.reject(error),
    requested: () => requests.length,
  };
};

const ErrorBoundary = (props: { readonly children: JSX.Element }) => (
  <Errored fallback={(error) => <p>failed: {String(error())}</p>}>{props.children}</Errored>
);

type UpdateSpies = {
  readonly setData: MockInstance<uPlot["setData"]>;
  readonly setSize: MockInstance<uPlot["setSize"]>;
};

/** Wraps a fresh instance's update methods so tests can count what reaches uPlot. */
const spyOnUpdates = (u: uPlot): UpdateSpies => ({
  setData: vi.spyOn(u, "setData"),
  setSize: vi.spyOn(u, "setSize"),
});

describe("async props", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  test("creates the chart before async data lands, then applies it", async () => {
    const source = createControlledSource<uPlot.AlignedData>();
    let chart: uPlot | undefined;

    const { artifact } = await captureArtifact(async () => {
      const Page = () => {
        const data = createMemo(() => source.request());
        return <SolidUplot series={SERIES} data={data()} onCreate={(u) => (chart = u)} />;
      };
      render(() => <Page />);

      await waitFor(() => expect(chart).toBeDefined());
      expect(chart!.data.flat()).toHaveLength(0);

      source.resolve(0, D1);
      await waitFor(() => expect(chart!.data).toEqual(D1));
    });

    expect(artifact).toHaveNoDiagnostics();
  });

  test("keeps the previous data while a refetch is in flight", async () => {
    const source = createControlledSource<uPlot.AlignedData>();
    const [version, setVersion] = createSignal(1);
    const onCreate = vi.fn();
    let chart: uPlot | undefined;

    const Page = () => {
      const data = createMemo(() => {
        version();
        return source.request();
      });
      return (
        <SolidUplot
          series={SERIES}
          data={data()}
          onCreate={(u) => {
            chart = u;
            onCreate();
          }}
        />
      );
    };
    render(() => <Page />);

    source.resolve(0, D1);
    await waitFor(() => expect(chart?.data).toEqual(D1));
    const updates = spyOnUpdates(chart!);

    setVersion(2);
    flush();
    await Promise.resolve();
    expect(chart!.data).toEqual(D1);
    expect(updates.setData).not.toHaveBeenCalled();

    source.resolve(1, D2);
    await waitFor(() => expect(chart!.data).toEqual(D2));
    expect(updates.setData).toHaveBeenCalledTimes(1);
    expect(onCreate).toHaveBeenCalledTimes(1);
  });

  test("never suspends to a surrounding Loading boundary", async () => {
    const source = createControlledSource<uPlot.AlignedData>();
    let chart: uPlot | undefined;

    const Page = () => {
      const data = createMemo(() => source.request());
      return <SolidUplot series={SERIES} data={data()} onCreate={(u) => (chart = u)} />;
    };
    const { container } = render(() => (
      <Loading fallback={<p>loading</p>}>
        <Page />
      </Loading>
    ));

    await waitFor(() => expect(chart).toBeDefined());
    expect(container).not.toHaveTextContent("loading");

    source.resolve(0, D1);
    await waitFor(() => expect(chart!.data).toEqual(D1));
  });

  test("keeps one chart and no Loading fallback while a refetch is in flight", async () => {
    const source = createControlledSource<uPlot.AlignedData>();
    const [version, setVersion] = createSignal(1);
    const onCreate = vi.fn();
    let chart: uPlot | undefined;

    const Page = () => {
      const data = createMemo(() => {
        version();
        return source.request();
      });
      return (
        <SolidUplot
          series={SERIES}
          data={data()}
          onCreate={(u) => {
            chart = u;
            onCreate();
          }}
        />
      );
    };
    const { container } = render(() => (
      <Loading fallback={<p>loading</p>}>
        <Page />
      </Loading>
    ));

    source.resolve(0, D1);
    await waitFor(() => expect(chart?.data).toEqual(D1));

    setVersion(2);
    flush();
    await Promise.resolve();
    expect(container).not.toHaveTextContent("loading");
    expect(chart!.data).toEqual(D1);

    source.resolve(1, D2);
    await waitFor(() => expect(chart!.data).toEqual(D2));
    expect(onCreate).toHaveBeenCalledTimes(1);
  });

  test("a Loading boundary around a Show on the data shows its fallback until the data lands", async () => {
    const source = createControlledSource<uPlot.AlignedData>();
    const onCreate = vi.fn();

    const Page = () => {
      const data = createMemo(() => source.request());
      return (
        <Loading fallback={<p>loading</p>}>
          <Show when={data()}>
            {(d) => <SolidUplot series={SERIES} data={d()} onCreate={onCreate} />}
          </Show>
        </Loading>
      );
    };
    const { container } = render(() => <Page />);

    await waitFor(() => expect(container).toHaveTextContent("loading"));
    expect(onCreate).not.toHaveBeenCalled();

    source.resolve(0, D1);
    await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(1));
    expect(container).not.toHaveTextContent("loading");
    // Created with the data: no empty first draw.
    expect((onCreate.mock.calls[0]![0] as uPlot).data).toEqual(D1);
  });

  // The README's loading-overlay recipe: the chart stays mounted with its axes, and the overlay
  // covers only the plotting area (uPlot's u.over), only while data is pending.
  test("a loading overlay sits on the plotting area while data is pending, and only then", async () => {
    const source = createControlledSource<uPlot.AlignedData>();
    const [version, setVersion] = createSignal(1);
    let chart: uPlot | undefined;
    const status = () => document.querySelector('[data-testid="status"]');
    /** Elements in u.over that aren't uPlot's own (uPlot's are classed `u-*`). */
    const added = () =>
      Array.from(chart!.over.children).filter((el) => !el.className.startsWith("u-"));

    const { artifact } = await captureArtifact(async () => {
      const Page = () => {
        const data = createMemo(() => {
          version();
          return source.request();
        });
        return (
          <SolidUplot series={SERIES} data={data()} onCreate={(u) => (chart = u)}>
            <Loading
              fallback={
                <Overlay>
                  <p data-testid="status">loading</p>
                </Overlay>
              }
            >
              <Show when={isPending(data)}>
                <Overlay>
                  <p data-testid="status">updating</p>
                </Overlay>
              </Show>
            </Loading>
          </SolidUplot>
        );
      };
      render(() => <Page />);

      // First load: the chart is up and empty, and the fallback covers its plotting area.
      await waitFor(() => expect(status()?.textContent).toBe("loading"));
      expect(chart!.data.flat()).toHaveLength(0);
      expect(chart!.over.contains(status())).toBe(true);

      source.resolve(0, D1);
      await waitFor(() => expect(chart!.data).toEqual(D1));
      await waitFor(() => expect(status()).toBeNull());
      expect(added()).toHaveLength(0);

      // Refetch: the badge covers the plotting area over the previous data.
      setVersion(2);
      flush();
      await waitFor(() => expect(status()?.textContent).toBe("updating"));
      expect(chart!.over.contains(status())).toBe(true);
      expect(chart!.data).toEqual(D1);

      source.resolve(1, D2);
      await waitFor(() => expect(chart!.data).toEqual(D2));
      await waitFor(() => expect(status()).toBeNull());
      expect(added()).toHaveLength(0);
    });

    // FALLBACK_FLASH (info): fallbacks shown for under 150ms, because this test resolves its
    // fetches at once. It also counts <Overlay>'s own empty boundary while the chart is created.
    expect(artifact).toHaveNoDiagnostics({ allow: ["FALLBACK_FLASH"] });
  });

  // Presentational props are async-safe too: defaults while pending, never a suspended chart.
  test.each([
    ["class", "fancy", (root: HTMLElement) => root.classList.contains("fancy")],
    [
      "style",
      { color: "rgb(255, 0, 0)" },
      (root: HTMLElement) => root.style.color === "rgb(255, 0, 0)",
    ],
    [
      "childrenPlacement",
      "bottom",
      (root: HTMLElement) => root.style.flexDirection === "column-reverse",
    ],
  ] as const)(
    "a pending %s neither suspends nor delays the chart",
    async (prop, value, applied) => {
      const source = createControlledSource<unknown>();
      let chart: uPlot | undefined;
      const Page = () => {
        const pending = createMemo(() => source.request());
        const props = Object.defineProperty({}, prop, { get: () => pending(), enumerable: true });
        return <SolidUplot series={SERIES} data={D1} onCreate={(u) => (chart = u)} {...props} />;
      };
      const { container } = render(() => (
        <Loading fallback={<p>outer fallback</p>}>
          <Page />
        </Loading>
      ));
      await waitFor(() => expect(chart).toBeDefined());
      expect(container).not.toHaveTextContent("outer fallback");
      const root = () => container.querySelector<HTMLElement>(".solid-uplot")!;
      expect(applied(root())).toBe(false);

      source.resolve(0, value);
      await waitFor(() => expect(applied(root())).toBe(true));
    },
  );

  // `id` is also a uPlot option (the chart's root id): like the other options, the chart waits
  // for it. The wrapper doesn't: it renders at once with a generated id.
  test("a pending id doesn't suspend; the chart is created with it once it lands", async () => {
    const source = createControlledSource<string>();
    let chart: uPlot | undefined;
    const Page = () => {
      const id = createMemo(() => source.request());
      return <SolidUplot id={id()} series={SERIES} data={D1} onCreate={(u) => (chart = u)} />;
    };
    const { container } = render(() => (
      <Loading fallback={<p>outer fallback</p>}>
        <Page />
      </Loading>
    ));
    await waitFor(() => expect(container.querySelector(".solid-uplot")).not.toBeNull());
    expect(container).not.toHaveTextContent("outer fallback");
    expect(chart).toBeUndefined();

    source.resolve(0, "late");
    await waitFor(() => expect(chart?.root.id).toBe("late"));
    await waitFor(() => expect(container.querySelector(".solid-uplot")!.id).toBe("late-root"));
  });

  // The value is read inside the props (a getter), as `data={data()}` is, never in `Page`.
  // With autoResize, only the size effect reads `width`; without it, the reserved size does too.
  test.each([
    ["data", (v: () => unknown) => <SolidUplot series={SERIES} data={v() as uPlot.AlignedData} />],
    ["series", (v: () => unknown) => <SolidUplot series={v() as uPlot.Series[]} data={D1} />],
    ["width", (v: () => unknown) => <SolidUplot series={SERIES} data={D1} width={v() as number} />],
    [
      "width with autoResize",
      (v: () => unknown) => (
        <SolidUplot series={SERIES} data={D1} autoResize width={v() as number} />
      ),
    ],
  ])("a rejected async %s reaches the nearest Errored boundary", async (_, renderChart) => {
    // jsdom has no ResizeObserver, which autoResize uses.
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    const source = createControlledSource<unknown>();

    const Page = () => {
      const value = createMemo(() => source.request());
      return renderChart(value);
    };
    const { container } = render(() => (
      <ErrorBoundary>
        <Page />
      </ErrorBoundary>
    ));

    source.reject(0, new Error("fetch failed"));
    await waitFor(() => expect(container).toHaveTextContent("failed: Error: fetch failed"));
    expect(container.querySelector(".solid-uplot")).toBeNull();
  });

  test("a rejected refetch reaches the nearest Errored boundary; reset retries it", async () => {
    const source = createControlledSource<uPlot.AlignedData>();
    const [version, setVersion] = createSignal(1);
    let chart: uPlot | undefined;

    const Page = () => {
      const data = createMemo(() => {
        version();
        return source.request();
      });
      return <SolidUplot series={SERIES} data={data()} onCreate={(u) => (chart = u)} />;
    };
    const { container, getByRole } = render(() => (
      <Errored fallback={(_, reset) => <button onClick={reset}>retry</button>}>
        <Page />
      </Errored>
    ));

    source.resolve(0, D1);
    await waitFor(() => expect(chart?.data).toEqual(D1));

    setVersion(2);
    flush();
    source.reject(1, new Error("refetch failed"));
    await waitFor(() => expect(getByRole("button")).toHaveTextContent("retry"));
    expect(container.querySelector(".solid-uplot")).toBeNull();

    getByRole("button").click();
    await waitFor(() => expect(source.requested()).toBe(3));
    source.resolve(2, D2);
    await waitFor(() => expect(chart?.data).toEqual(D2));
    expect(container.querySelector(".solid-uplot")).not.toBeNull();
  });

  test("waits for async chart options before creating the chart", async () => {
    const source = createControlledSource<uPlot.Series[]>();
    const onCreate = vi.fn();

    const { artifact } = await captureArtifact(async () => {
      const Page = () => {
        const series = createMemo(() => source.request());
        return <SolidUplot series={series()} data={D1} onCreate={onCreate} />;
      };
      render(() => <Page />);

      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(onCreate).not.toHaveBeenCalled();

      source.resolve(0, SERIES);
      await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(1));
    });

    const created: uPlot = onCreate.mock.calls[0]![0];
    expect(created.series).toHaveLength(2);
    expect(created.data).toEqual(D1);
    expect(artifact).toHaveNoDiagnostics();
  });
});

describe("chart updates", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  test("does not re-send the data and size a chart was created with", async () => {
    let updates: UpdateSpies | undefined;
    const [width, setWidth] = createSignal(400);

    render(() => (
      <SolidUplot
        series={SERIES}
        data={D1}
        width={width()}
        height={300}
        onCreate={(u) => (updates = spyOnUpdates(u))}
      />
    ));

    await waitFor(() => expect(updates).toBeDefined());
    flush();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(updates!.setData).not.toHaveBeenCalled();
    expect(updates!.setSize).not.toHaveBeenCalled();

    setWidth(500);
    flush();
    expect(updates!.setSize).toHaveBeenCalledExactlyOnceWith({ width: 500, height: 300 });
  });

  // A real options change builds a new chart; the x zoom carries over to it.
  describe("zoom across a rebuild", () => {
    const XS: uPlot.AlignedData = [
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    ];
    const XS2: uPlot.AlignedData = [
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
    ];
    const xRange = (u: uPlot) => [u.scales["x"]!.min, u.scales["x"]!.max];
    const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

    const renderZoomable = (
      initial: {
        readonly label: string;
        readonly data: uPlot.AlignedData;
        readonly xScale: uPlot.Scale;
      },
      resetScales?: boolean,
    ) => {
      const [state, setState] = createSignal(initial);
      const created: uPlot[] = [];
      render(() => (
        <SolidUplot
          series={[{}, { label: state().label }]}
          data={state().data}
          scales={{ x: state().xScale }}
          resetScales={resetScales}
          onCreate={(u) => created.push(u)}
        />
      ));
      return { created, setState };
    };

    test("a real options change keeps the x zoom", async () => {
      const { created, setState } = renderZoomable({
        label: "A",
        data: XS,
        xScale: { time: false },
      });
      await waitFor(() => expect(created).toHaveLength(1));
      created[0]!.setScale("x", { min: 2, max: 5 });
      await settle();

      setState((s) => ({ ...s, label: "B" }));
      await waitFor(() => expect(created).toHaveLength(2));
      await settle();
      expect(created[1]!.series[1]!.label).toBe("B");
      expect(xRange(created[1]!)).toEqual([2, 5]);
    });

    test("after a data update, a later options change keeps the zoom made since", async () => {
      const { created, setState } = renderZoomable({
        label: "A",
        data: XS,
        xScale: { time: false },
      });
      await waitFor(() => expect(created).toHaveLength(1));
      setState((s) => ({ ...s, data: XS2 })); // a data update: same chart, scales reset
      await waitFor(() => expect(xRange(created[0]!)).toEqual([0, 12]));
      created[0]!.setScale("x", { min: 3, max: 6 });
      await settle();

      setState((s) => ({ ...s, label: "B" }));
      await waitFor(() => expect(created).toHaveLength(2));
      await settle();
      expect(xRange(created[1]!)).toEqual([3, 6]);
    });

    test("not zoomed: the new chart ranges itself", async () => {
      const { created, setState } = renderZoomable({
        label: "A",
        data: XS,
        xScale: { time: false },
      });
      await waitFor(() => expect(created).toHaveLength(1));
      await settle();

      setState((s) => ({ ...s, label: "B" }));
      await waitFor(() => expect(created).toHaveLength(2));
      await settle();
      expect(xRange(created[1]!)).toEqual([0, 10]);
    });

    test("new data in the same update resets it, as a data update does", async () => {
      const { created, setState } = renderZoomable({
        label: "A",
        data: XS,
        xScale: { time: false },
      });
      await waitFor(() => expect(created).toHaveLength(1));
      created[0]!.setScale("x", { min: 2, max: 5 });
      await settle();

      setState((s) => ({ ...s, label: "B", data: XS2 }));
      await waitFor(() => expect(created).toHaveLength(2));
      await settle();
      expect(xRange(created[1]!)).toEqual([0, 12]);
    });

    test("with resetScales={false}, it is kept even with new data", async () => {
      const { created, setState } = renderZoomable(
        { label: "A", data: XS, xScale: { time: false } },
        false,
      );
      await waitFor(() => expect(created).toHaveLength(1));
      created[0]!.setScale("x", { min: 2, max: 5 });
      await settle();

      setState((s) => ({ ...s, label: "B", data: XS2 }));
      await waitFor(() => expect(created).toHaveLength(2));
      await settle();
      expect(xRange(created[1]!)).toEqual([2, 5]);
    });

    test("a change to the x scale's own options isn't overridden by the old zoom", async () => {
      const { created, setState } = renderZoomable({
        label: "A",
        data: XS,
        xScale: { time: false },
      });
      await waitFor(() => expect(created).toHaveLength(1));
      created[0]!.setScale("x", { min: 2, max: 5 });
      await settle();

      // A range function that pads the data's extent by 1: the new chart ranges x its own way.
      const padded: uPlot.Range.Function = (_u, min, max) => [min - 1, max + 1];
      setState((s) => ({ ...s, xScale: { time: false, range: padded } }));
      await waitFor(() => expect(created).toHaveLength(2));
      await settle();
      expect(xRange(created[1]!)).toEqual([-1, 11]);
    });
  });

  // Series derived from the same response as the data: every refetch builds a new array.
  describe("options derived from a response", () => {
    type Response = { readonly labels: string[]; readonly data: uPlot.AlignedData };
    const format = (_u: uPlot, v: number) => `${v} ms`;

    const renderFromResponse = (toSeries: (res: Response) => uPlot.Series[]) => {
      const source = createControlledSource<Response>();
      const [version, setVersion] = createSignal(1);
      const created: uPlot[] = [];
      const Page = () => {
        const res = createMemo(() => {
          version();
          return source.request();
        });
        return (
          <SolidUplot
            series={toSeries(res())}
            data={res().data}
            onCreate={(u) => created.push(u)}
          />
        );
      };
      render(() => <Page />);
      const refetch = () => {
        setVersion((v) => v + 1);
        flush();
      };
      return { source, created, refetch };
    };

    test("a refetch with equal options keeps the chart and updates its data", async () => {
      const { source, created, refetch } = renderFromResponse((res) => [
        {},
        ...res.labels.map((label) => ({ label, value: format })),
      ]);
      source.resolve(0, { labels: ["A"], data: D1 });
      await waitFor(() => expect(created).toHaveLength(1));

      refetch();
      source.resolve(1, { labels: ["A"], data: D2 });
      await waitFor(() => expect(created[0]!.data).toEqual(D2));
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(created).toHaveLength(1);
    });

    test("a refetch with changed options recreates the chart", async () => {
      const { source, created, refetch } = renderFromResponse((res) => [
        {},
        ...res.labels.map((label) => ({ label })),
      ]);
      source.resolve(0, { labels: ["A"], data: D1 });
      await waitFor(() => expect(created).toHaveLength(1));

      refetch();
      source.resolve(1, { labels: ["B"], data: D2 });
      await waitFor(() => expect(created).toHaveLength(2));
      expect(created[1]!.series[1]!.label).toBe("B");
      expect(created[1]!.data).toEqual(D2);
    });

    test("functions are compared by reference: a new one is a change", async () => {
      const { source, created, refetch } = renderFromResponse((res) => [
        {},
        ...res.labels.map((label) => ({ label, value: (_u: uPlot, v: number) => `${v}` })),
      ]);
      source.resolve(0, { labels: ["A"], data: D1 });
      await waitFor(() => expect(created).toHaveLength(1));

      refetch();
      source.resolve(1, { labels: ["A"], data: D2 });
      await waitFor(() => expect(created).toHaveLength(2));
    });
  });
});

describe("plugin components", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  const Theme = createContext<string | null>(null);

  test("legend and tooltip components see the app's context", async () => {
    const bus = createPluginBus();
    let chart: uPlot | undefined;

    const Legend = () => <span data-testid="legend-theme">{useContext(Theme)}</span>;
    const Tip = () => <span data-testid="tooltip-theme">{useContext(Theme)}</span>;

    const { artifact } = await captureArtifact(async () => {
      const { unmount } = render(() => (
        <Theme value="dark">
          <SolidUplot
            id="themed"
            series={SERIES}
            data={D1}
            plugins={[legend(Legend), tooltip(Tip)]}
            pluginBus={bus}
            onCreate={(u) => (chart = u)}
          />
        </Theme>
      ));

      await waitFor(() =>
        expect(document.querySelector('[data-testid="legend-theme"]')).not.toBeNull(),
      );
      expect(document.querySelector('[data-testid="legend-theme"]')).toHaveTextContent("dark");

      chart!.setCursor({ left: 10, top: 10 });
      flush();
      await waitFor(() =>
        expect(document.querySelector('[data-testid="tooltip-theme"]')).toHaveTextContent("dark"),
      );

      unmount();
      await Promise.resolve();
    });

    expect(document.querySelector('[data-testid="legend-theme"]')).toBeNull();
    expect(artifact).toHaveNoDiagnostics();
  });
});
