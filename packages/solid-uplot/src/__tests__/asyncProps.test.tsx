import { captureArtifact } from "@solidjs/diagnostics";
import { cleanup, render, waitFor } from "@solidjs/testing-library";
import type { JSX } from "@solidjs/web";
import {
  createContext,
  createMemo,
  createSignal,
  Errored,
  flush,
  Loading,
  Show,
  useContext,
} from "solid-js";
import type uPlot from "uplot";
import { afterEach, describe, expect, type MockInstance, test, vi } from "vitest";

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
