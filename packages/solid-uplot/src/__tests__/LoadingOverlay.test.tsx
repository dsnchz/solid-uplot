import { captureArtifact } from "@solidjs/diagnostics";
import { cleanup, render, waitFor } from "@solidjs/testing-library";
import type { JSX } from "@solidjs/web";
import { createEffect, createMemo, createSignal, Errored, flush, Show } from "solid-js";
import type uPlot from "uplot";
import { afterEach, describe, expect, test, vi } from "vitest";

import { type ChartStatus, useUplot } from "../chart.tsx";
import { LoadingOverlay } from "../LoadingOverlay.tsx";
import { focusSeries } from "../plugins/focusSeries.ts";
import { SolidUplot } from "../SolidUplot.tsx";

const SERIES: uPlot.Series[] = [{}, { label: "A" }];
const D1: uPlot.AlignedData = [
  [1, 2, 3],
  [10, 20, 30],
];
const D2: uPlot.AlignedData = [
  [1, 2, 3, 4],
  [5, 6, 7, 8],
];

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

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

/** A refetchable async value: `request()` re-runs whenever `refetch()` is called. */
const createRefetchable = <T,>() => {
  const source = createControlledSource<T>();
  const [version, setVersion] = createSignal(1);
  const memo = () =>
    createMemo(() => {
      version();
      return source.request();
    });
  const refetch = () => {
    setVersion((v) => v + 1);
    flush();
  };
  return { source, memo, refetch };
};

/** Records every value of `status()` a chart child sees. */
const StatusLog = (props: { readonly log: ChartStatus[] }) => {
  const { status } = useUplot();
  createEffect(status, (value) => {
    props.log.push(value);
  });
  return null;
};

const overlay = () => document.querySelector<HTMLElement>("[data-loading-overlay]");
const text = () => overlay()?.textContent ?? null;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("useUplot().status()", () => {
  test("is 'ready' from the start for a chart with static props", async () => {
    const log: ChartStatus[] = [];
    let chart: uPlot | undefined;
    render(() => (
      <SolidUplot series={SERIES} data={D1} onCreate={(u) => (chart = u)}>
        <StatusLog log={log} />
      </SolidUplot>
    ));
    await waitFor(() => expect(chart).toBeDefined());
    await wait(10);
    expect(log).toEqual(["ready"]);
  });

  test("async data: loading, ready, then updating during a refetch, then ready", async () => {
    const { source, memo, refetch } = createRefetchable<uPlot.AlignedData>();
    const log: ChartStatus[] = [];
    let chart: uPlot | undefined;
    const Page = () => {
      const data = memo();
      return (
        <SolidUplot series={SERIES} data={data()} onCreate={(u) => (chart = u)}>
          <StatusLog log={log} />
        </SolidUplot>
      );
    };
    render(() => <Page />);
    await waitFor(() => expect(chart).toBeDefined());
    expect(log).toEqual(["loading"]);

    source.resolve(0, D1);
    await waitFor(() => expect(log).toEqual(["loading", "ready"]));

    refetch();
    await waitFor(() => expect(log).toEqual(["loading", "ready", "updating"]));
    expect(chart!.data).toEqual(D1); // the previous data stays meanwhile

    source.resolve(1, D2);
    await waitFor(() => expect(log).toEqual(["loading", "ready", "updating", "ready"]));
    expect(chart!.data).toEqual(D2);
  });

  test("async options: loading before the chart exists; a refetch is updating", async () => {
    const { source, memo, refetch } = createRefetchable<uPlot.Series[]>();
    const log: ChartStatus[] = [];
    const created: uPlot[] = [];
    const Page = () => {
      const series = memo();
      return (
        <SolidUplot series={series()} data={D1} onCreate={(u) => created.push(u)}>
          <StatusLog log={log} />
        </SolidUplot>
      );
    };
    render(() => <Page />);
    await wait(20);
    expect(created).toHaveLength(0);
    expect(log).toEqual(["loading"]);

    source.resolve(0, SERIES);
    await waitFor(() => expect(created).toHaveLength(1));
    await waitFor(() => expect(log).toEqual(["loading", "ready"]));

    refetch();
    await waitFor(() => expect(log).toEqual(["loading", "ready", "updating"]));
    expect(created).toHaveLength(1); // the old chart stays meanwhile

    source.resolve(1, [{}, { label: "B" }]);
    await waitFor(() => expect(log).toEqual(["loading", "ready", "updating", "ready"]));
    expect(created).toHaveLength(2);
  });

  test("async width: loading until it lands, and the default size is reserved meanwhile", async () => {
    const source = createControlledSource<number>();
    const log: ChartStatus[] = [];
    let chart: uPlot | undefined;
    const Page = () => {
      const width = createMemo(() => source.request());
      return (
        <SolidUplot
          series={SERIES}
          data={D1}
          width={width()}
          height={200}
          onCreate={(u) => (chart = u)}
        >
          <StatusLog log={log} />
        </SolidUplot>
      );
    };
    const { container } = render(() => <Page />);
    await waitFor(() => expect(chart).toBeDefined());
    expect(log).toEqual(["loading"]);
    const box = container.querySelector<HTMLElement>(".solid-uplot-chart")!;
    expect(box.style.minWidth).toBe("600px");
    expect(box.style.minHeight).toBe("300px");

    source.resolve(0, 480);
    await waitFor(() => expect(log).toEqual(["loading", "ready"]));
    expect(box.style.minWidth).toBe("480px");
    expect(box.style.minHeight).toBe("200px");
  });

  test("streamed data is never 'updating' between items", async () => {
    const items: PromiseWithResolvers<uPlot.AlignedData>[] = [];
    async function* stream() {
      for (let i = 0; i < 3; i++) {
        const next = Promise.withResolvers<uPlot.AlignedData>();
        items.push(next);
        yield await next.promise;
      }
    }
    const log: ChartStatus[] = [];
    let chart: uPlot | undefined;
    const Page = () => {
      const data = createMemo(() => stream());
      return (
        <SolidUplot series={SERIES} data={data()} onCreate={(u) => (chart = u)}>
          <StatusLog log={log} />
        </SolidUplot>
      );
    };
    render(() => <Page />);
    await waitFor(() => expect(items).toHaveLength(1));
    items[0]!.resolve(D1);
    await waitFor(() => expect(chart?.data).toEqual(D1));
    await waitFor(() => expect(items).toHaveLength(2));
    items[1]!.resolve(D2);
    await waitFor(() => expect(chart!.data).toEqual(D2));
    await wait(10);
    expect(log).toEqual(["loading", "ready"]);
  });
});

describe("<LoadingOverlay>", () => {
  test("first load: its children cover the plotting area until the data lands", async () => {
    const source = createControlledSource<uPlot.AlignedData>();
    let chart: uPlot | undefined;
    const { artifact } = await captureArtifact(async () => {
      const Page = () => {
        const data = createMemo(() => source.request());
        return (
          <SolidUplot series={SERIES} data={data()} onCreate={(u) => (chart = u)}>
            <LoadingOverlay>
              <span>loading</span>
            </LoadingOverlay>
          </SolidUplot>
        );
      };
      render(() => <Page />);

      await waitFor(() => expect(text()).toBe("loading"));
      expect(overlay()!.parentElement).toBe(chart!.over); // the plotting area, not the axes
      expect(overlay()!.dataset["loadingOverlay"]).toBe("loading");
      expect(chart!.data.flat()).toHaveLength(0); // the chart is up, empty

      source.resolve(0, D1);
      await waitFor(() => expect(overlay()).toBeNull());
      expect(chart!.data).toEqual(D1);
    });
    // FALLBACK_FLASH (info): this test resolves its fetch at once.
    expect(artifact).toHaveNoDiagnostics({ allow: ["FALLBACK_FLASH"] });
  });

  test("before the chart exists it covers the reserved box, then moves to the plotting area", async () => {
    const series = createControlledSource<uPlot.Series[]>();
    const data = createControlledSource<uPlot.AlignedData>();
    const created: uPlot[] = [];
    const Page = () => {
      const seriesValue = createMemo(() => series.request());
      const dataValue = createMemo(() => data.request());
      return (
        <SolidUplot series={seriesValue()} data={dataValue()} onCreate={(u) => created.push(u)}>
          <LoadingOverlay>
            <span>loading</span>
          </LoadingOverlay>
        </SolidUplot>
      );
    };
    const { container } = render(() => <Page />);

    await waitFor(() => expect(text()).toBe("loading"));
    expect(created).toHaveLength(0);
    expect(overlay()!.parentElement).toBe(container.querySelector(".solid-uplot-chart"));
    expect(overlay()!.style.inset).toBe("0px");

    series.resolve(0, SERIES); // the chart can be created; the data is still loading
    await waitFor(() => expect(created).toHaveLength(1));
    await waitFor(() => expect(overlay()?.parentElement).toBe(created[0]!.over));
    expect(text()).toBe("loading");

    data.resolve(0, D1);
    await waitFor(() => expect(overlay()).toBeNull());
  });

  test("a refetch shows `updating` instead of the children, over the previous data", async () => {
    const { source, memo, refetch } = createRefetchable<uPlot.AlignedData>();
    let chart: uPlot | undefined;
    const Page = () => {
      const data = memo();
      return (
        <SolidUplot series={SERIES} data={data()} onCreate={(u) => (chart = u)}>
          <LoadingOverlay updating={<span>updating</span>}>
            <span>loading</span>
          </LoadingOverlay>
        </SolidUplot>
      );
    };
    render(() => <Page />);
    await waitFor(() => expect(text()).toBe("loading"));
    source.resolve(0, D1);
    await waitFor(() => expect(overlay()).toBeNull());

    refetch();
    await waitFor(() => expect(text()).toBe("updating"));
    expect(overlay()!.parentElement).toBe(chart!.over);
    expect(overlay()!.dataset["loadingOverlay"]).toBe("updating");
    expect(chart!.data).toEqual(D1);

    source.resolve(1, D2);
    await waitFor(() => expect(overlay()).toBeNull());
    expect(chart!.data).toEqual(D2);
  });

  test("without `updating`, a refetch shows the children", async () => {
    const { source, memo, refetch } = createRefetchable<uPlot.AlignedData>();
    const Page = () => {
      const data = memo();
      return (
        <SolidUplot series={SERIES} data={data()}>
          <LoadingOverlay>
            <span>busy</span>
          </LoadingOverlay>
        </SolidUplot>
      );
    };
    render(() => <Page />);
    await waitFor(() => expect(text()).toBe("busy"));
    source.resolve(0, D1);
    await waitFor(() => expect(overlay()).toBeNull());

    refetch();
    await waitFor(() => expect(text()).toBe("busy"));
    expect(overlay()!.dataset["loadingOverlay"]).toBe("updating");
  });

  test("`updating={null}` shows nothing during a refetch", async () => {
    const { source, memo, refetch } = createRefetchable<uPlot.AlignedData>();
    let chart: uPlot | undefined;
    const log: ChartStatus[] = [];
    const Page = () => {
      const data = memo();
      return (
        <SolidUplot series={SERIES} data={data()} onCreate={(u) => (chart = u)}>
          <StatusLog log={log} />
          <LoadingOverlay updating={null}>
            <span>loading</span>
          </LoadingOverlay>
        </SolidUplot>
      );
    };
    render(() => <Page />);
    await waitFor(() => expect(text()).toBe("loading"));
    source.resolve(0, D1);
    await waitFor(() => expect(overlay()).toBeNull());

    refetch();
    await waitFor(() => expect(log.at(-1)).toBe("updating"));
    expect(chart!.root.textContent).not.toContain("loading");
    expect(text() ?? "").toBe("");
  });

  test("its content reads the chart with useUplot()", async () => {
    const { source, memo, refetch } = createRefetchable<uPlot.AlignedData>();
    const Points = () => {
      const { status, data } = useUplot();
      return (
        <span>
          {status()} {data()[0].length} points
        </span>
      );
    };
    const Status = () => {
      const { status } = useUplot();
      return <span>{status()}</span>;
    };
    const Page = () => {
      const data = memo();
      return (
        <SolidUplot series={SERIES} data={data()}>
          <LoadingOverlay updating={<Points />}>
            <Status />
          </LoadingOverlay>
        </SolidUplot>
      );
    };
    render(() => <Page />);
    await waitFor(() => expect(text()).toBe("loading"));
    source.resolve(0, D1);
    await waitFor(() => expect(overlay()).toBeNull());

    refetch();
    await waitFor(() => expect(text()).toBe("updating 3 points"));
  });

  test("content waiting for a chart that doesn't exist yet holds back nothing else", async () => {
    const series = createControlledSource<uPlot.Series[]>();
    const NeedsChart = () => {
      const { u } = useUplot();
      return <span>{u().series.length} series</span>;
    };
    const Page = () => {
      const value = createMemo(() => series.request());
      return (
        <SolidUplot series={value()} data={D1}>
          <h2>Latency</h2>
          <LoadingOverlay>
            <NeedsChart />
          </LoadingOverlay>
        </SolidUplot>
      );
    };
    const { container } = render(() => <Page />);
    await waitFor(() => expect(overlay()).not.toBeNull());
    expect(container.querySelector("h2")?.textContent).toBe("Latency");
    expect(text()).toBe(""); // waiting inside the overlay

    series.resolve(0, SERIES);
    await waitFor(() => expect(overlay()).toBeNull());
  });

  test("while its content waits for the chart, sibling children keep updating", async () => {
    const series = createControlledSource<uPlot.Series[]>();
    const [count, setCount] = createSignal(1);
    const NeedsChart = () => {
      const { u } = useUplot();
      return <span>{u().series.length} series</span>;
    };
    const Page = () => {
      const value = createMemo(() => series.request());
      return (
        <SolidUplot series={value()} data={D1}>
          <p data-testid="count">{count()}</p>
          <LoadingOverlay>
            <NeedsChart />
          </LoadingOverlay>
        </SolidUplot>
      );
    };
    const { getByTestId } = render(() => <Page />);
    await waitFor(() => expect(overlay()).not.toBeNull());

    setCount(2);
    flush();
    await wait(10);
    expect(getByTestId("count").textContent).toBe("2");
  });

  describe("delay", () => {
    /** Counts overlays ever added to the page. */
    const countShown = () => {
      let shown = 0;
      const observer = new MutationObserver((records) => {
        for (const record of records) {
          for (const node of record.addedNodes) {
            if (node instanceof HTMLElement && node.matches("[data-loading-overlay]")) shown++;
          }
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
      return { shown: () => shown, stop: () => observer.disconnect() };
    };

    const renderWithDelay = (delay: number, overlayContent?: () => JSX.Element) => {
      const { source, memo, refetch } = createRefetchable<uPlot.AlignedData>();
      let chart: uPlot | undefined;
      const Page = () => {
        const data = memo();
        return (
          <SolidUplot series={SERIES} data={data()} onCreate={(u) => (chart = u)}>
            <LoadingOverlay delay={delay}>
              {overlayContent?.() ?? <span>loading</span>}
            </LoadingOverlay>
          </SolidUplot>
        );
      };
      render(() => <Page />);
      return { source, refetch, chart: () => chart };
    };

    test("a pending period shorter than the delay shows nothing", async () => {
      const counter = countShown();
      const { source, refetch, chart } = renderWithDelay(80);
      await waitFor(() => expect(chart()).toBeDefined());
      await wait(20);
      source.resolve(0, D1);
      await waitFor(() => expect(chart()!.data).toEqual(D1));

      refetch();
      await wait(20);
      source.resolve(1, D2);
      await waitFor(() => expect(chart()!.data).toEqual(D2));
      await wait(120);
      counter.stop();
      expect(counter.shown()).toBe(0);
    });

    test("a longer one shows it once the delay has passed, until the data lands", async () => {
      const { source, chart } = renderWithDelay(80);
      await waitFor(() => expect(chart()).toBeDefined());
      await wait(30);
      expect(overlay()).toBeNull();
      await wait(90);
      expect(text()).toBe("loading");
      source.resolve(0, D1);
      await waitFor(() => expect(overlay()).toBeNull());
    });

    test("overlapping waits are one pending period: the delay isn't restarted", async () => {
      const series = createControlledSource<uPlot.Series[]>();
      const data = createControlledSource<uPlot.AlignedData>();
      const created: uPlot[] = [];
      const Page = () => {
        const seriesValue = createMemo(() => series.request());
        const dataValue = createMemo(() => data.request());
        return (
          <SolidUplot series={seriesValue()} data={dataValue()} onCreate={(u) => created.push(u)}>
            <LoadingOverlay delay={100}>
              <span>loading</span>
            </LoadingOverlay>
          </SolidUplot>
        );
      };
      render(() => <Page />);
      await wait(60);
      series.resolve(0, SERIES); // the chart is created at ~60ms; the data is still pending
      await waitFor(() => expect(created).toHaveLength(1));
      await wait(70); // ~130ms in: past the delay from the start, not from the chart's creation
      expect(text()).toBe("loading");
      data.resolve(0, D1);
      await waitFor(() => expect(overlay()).toBeNull());
    });

    test("going from loading straight to updating doesn't restart the delay", async () => {
      const series = createRefetchable<uPlot.Series[]>();
      const data = createControlledSource<uPlot.AlignedData>();
      const created: uPlot[] = [];
      const Page = () => {
        const seriesValue = series.memo();
        const dataValue = createMemo(() => data.request());
        return (
          <SolidUplot series={seriesValue()} data={dataValue()} onCreate={(u) => created.push(u)}>
            <LoadingOverlay delay={150}>
              <span>busy</span>
            </LoadingOverlay>
          </SolidUplot>
        );
      };
      render(() => <Page />);
      series.source.resolve(0, SERIES);
      await waitFor(() => expect(created).toHaveLength(1));
      series.refetch(); // the options refetch while the data is still loading
      await wait(60);
      data.resolve(0, D1); // ~80ms in: loading -> updating (the options are still in flight)
      await waitFor(() => expect(created[0]!.data).toEqual(D1));
      await wait(110); // ~190ms in: past 150ms from the start, not from the change to updating
      expect(text()).toBe("busy");
      expect(overlay()!.dataset["loadingOverlay"]).toBe("updating");
      series.source.resolve(1, SERIES);
      await waitFor(() => expect(overlay()).toBeNull());
    });

    test("a chart with static props renders nothing and starts no timer", async () => {
      const timeouts = vi.spyOn(globalThis, "setTimeout");
      let chart: uPlot | undefined;
      render(() => (
        <SolidUplot series={SERIES} data={D1} onCreate={(u) => (chart = u)}>
          <LoadingOverlay delay={777}>
            <span>loading</span>
          </LoadingOverlay>
        </SolidUplot>
      ));
      await waitFor(() => expect(chart).toBeDefined());
      await new Promise((resolve) => queueMicrotask(() => resolve(undefined)));
      expect(overlay()).toBeNull();
      expect(timeouts.mock.calls.filter(([, ms]) => ms === 777)).toHaveLength(0);
    });
  });

  test("class and style, over its defaults", async () => {
    const source = createControlledSource<uPlot.AlignedData>();
    const Page = () => {
      const data = createMemo(() => source.request());
      return (
        <SolidUplot series={SERIES} data={data()}>
          <LoadingOverlay class="veil" style={{ background: "rgb(255, 255, 255)" }}>
            <span>loading</span>
          </LoadingOverlay>
        </SolidUplot>
      );
    };
    render(() => <Page />);
    await waitFor(() => expect(overlay()).not.toBeNull());
    const el = overlay()!;
    expect(el).toHaveClass("veil");
    expect(el).toHaveAttribute("role", "status");
    expect(el.style.position).toBe("absolute");
    expect(el.style.inset).toBe("0px");
    expect(el.style.pointerEvents).toBe("none");
    expect(el.style.display).toBe("flex"); // content centred by default
    expect(el.style.background).toBe("rgb(255, 255, 255)");
  });
});

describe("<LoadingOverlay error>", () => {
  /** Errors that reached an <Errored> around the chart (that replaced it). */
  const withBoundary = (escaped: string[], children: () => JSX.Element) => (
    <Errored
      fallback={(error) => {
        escaped.push(String(error()));
        return <p>replaced</p>;
      }}
    >
      {children()}
    </Errored>
  );

  const ErrorView = (props: { readonly error: () => unknown; readonly retry: () => void }) => (
    <button type="button" data-testid="retry" onClick={() => props.retry()}>
      failed: {String((props.error() as Error).message)}
    </button>
  );

  test("a failed refetch keeps the chart and its data; the error shows over it", async () => {
    const { source, memo, refetch } = createRefetchable<uPlot.AlignedData>();
    const escaped: string[] = [];
    const created: uPlot[] = [];
    const log: ChartStatus[] = [];
    const Page = () => {
      const data = memo();
      return (
        <SolidUplot series={SERIES} data={data()} onCreate={(u) => created.push(u)}>
          <StatusLog log={log} />
          <LoadingOverlay error={(error, retry) => <ErrorView error={error} retry={retry} />}>
            <span>loading</span>
          </LoadingOverlay>
        </SolidUplot>
      );
    };
    render(() => withBoundary(escaped, () => <Page />));
    source.resolve(0, D1);
    await waitFor(() => expect(created[0]?.data).toEqual(D1));

    refetch();
    source.reject(1, new Error("fetch failed"));
    await waitFor(() => expect(text()).toBe("failed: fetch failed"));
    expect(overlay()!.dataset["loadingOverlay"]).toBe("error");
    expect(overlay()!.parentElement).toBe(created[0]!.over); // over the kept chart
    expect(log.at(-1)).toBe("error");
    expect(created).toHaveLength(1);
    expect(created[0]!.data).toEqual(D1); // the last good data stays
    expect(escaped).toEqual([]);

    // The error content takes the pointer; the rest of the plotting area stays hoverable.
    expect(overlay()!.style.pointerEvents).toBe("none");
    expect(overlay()!.querySelector("button")!.parentElement!.style.pointerEvents).toBe("auto");
  });

  test("retry re-runs the failed fetch: `updating` meanwhile, then the new data", async () => {
    const { source, memo, refetch } = createRefetchable<uPlot.AlignedData>();
    const created: uPlot[] = [];
    const Page = () => {
      const data = memo();
      return (
        <SolidUplot series={SERIES} data={data()} onCreate={(u) => created.push(u)}>
          <LoadingOverlay
            updating={<span>updating</span>}
            error={(error, retry) => <ErrorView error={error} retry={retry} />}
          >
            <span>loading</span>
          </LoadingOverlay>
        </SolidUplot>
      );
    };
    const { getByTestId } = render(() => <Page />);
    source.resolve(0, D1);
    await waitFor(() => expect(created[0]?.data).toEqual(D1));
    refetch();
    source.reject(1, new Error("fetch failed"));
    await waitFor(() => expect(text()).toBe("failed: fetch failed"));

    getByTestId("retry").click();
    await waitFor(() => expect(source.requested()).toBe(3));
    await waitFor(() => expect(text()).toBe("updating"));
    source.resolve(2, D2);
    await waitFor(() => expect(overlay()).toBeNull());
    expect(created[0]!.data).toEqual(D2);
    expect(created).toHaveLength(1);
  });

  test("options from the failed response: a retry keeps the chart, not a rebuilt one", async () => {
    type Response = { readonly labels: string[]; readonly data: uPlot.AlignedData };
    const { source, memo, refetch } = createRefetchable<Response>();
    const created: uPlot[] = [];
    const Page = () => {
      const res = memo();
      return (
        <SolidUplot
          series={[{}, ...res().labels.map((label) => ({ label }))]}
          data={res().data}
          scales={{ x: { time: false } }}
          onCreate={(u) => created.push(u)}
        >
          <LoadingOverlay error={(error, retry) => <ErrorView error={error} retry={retry} />}>
            <span>loading</span>
          </LoadingOverlay>
        </SolidUplot>
      );
    };
    const { getByTestId } = render(() => <Page />);
    source.resolve(0, { labels: ["A"], data: D1 });
    await waitFor(() => expect(created[0]?.data).toEqual(D1));

    refetch();
    source.reject(1, new Error("fetch failed"));
    await waitFor(() => expect(text()).toBe("failed: fetch failed"));
    getByTestId("retry").click();
    await waitFor(() => expect(source.requested()).toBe(3));
    source.resolve(2, { labels: ["A"], data: D2 });
    await waitFor(() => expect(created[0]!.data).toEqual(D2));
    await waitFor(() => expect(overlay()).toBeNull());
    await wait(20);
    expect(created).toHaveLength(1);
  });

  test("a retry keeps the chart with inline plugins too: each prop holds its own value", async () => {
    type Response = { readonly labels: string[]; readonly data: uPlot.AlignedData };
    const { source, memo, refetch } = createRefetchable<Response>();
    const created: uPlot[] = [];
    const Page = () => {
      const res = memo();
      return (
        <SolidUplot
          series={[{}, ...res().labels.map((label) => ({ label }))]}
          data={res().data}
          plugins={[focusSeries()]}
          onCreate={(u) => created.push(u)}
        >
          <LoadingOverlay error={(error, retry) => <ErrorView error={error} retry={retry} />}>
            <span>loading</span>
          </LoadingOverlay>
        </SolidUplot>
      );
    };
    const { getByTestId } = render(() => <Page />);
    source.resolve(0, { labels: ["A"], data: D1 });
    await waitFor(() => expect(created[0]?.data).toEqual(D1));

    refetch();
    source.reject(1, new Error("fetch failed"));
    await waitFor(() => expect(text()).toBe("failed: fetch failed"));
    getByTestId("retry").click();
    await waitFor(() => expect(source.requested()).toBe(3));
    source.resolve(2, { labels: ["A"], data: D2 });
    await waitFor(() => expect(created[0]!.data).toEqual(D2));
    await waitFor(() => expect(overlay()).toBeNull());
    await wait(20);
    expect(created).toHaveLength(1);
  });

  test("an error handler mounted after async options loaded doesn't rebuild the chart", async () => {
    const series = createControlledSource<uPlot.Series[]>();
    const [withOverlay, setWithOverlay] = createSignal(false);
    const created: uPlot[] = [];
    const Page = () => {
      const value = createMemo(() => series.request());
      return (
        <SolidUplot series={value()} data={D1} onCreate={(u) => created.push(u)}>
          <Show when={withOverlay()}>
            <LoadingOverlay error={(error, retry) => <ErrorView error={error} retry={retry} />}>
              <span>loading</span>
            </LoadingOverlay>
          </Show>
        </SolidUplot>
      );
    };
    render(() => <Page />);
    series.resolve(0, SERIES);
    await waitFor(() => expect(created).toHaveLength(1));

    setWithOverlay(true);
    flush();
    await wait(30);
    expect(created).toHaveLength(1);
    expect(created[0]!.root.isConnected).toBe(true);
  });

  test("an input change after an error refetches; the error gives way meanwhile", async () => {
    const { source, memo, refetch } = createRefetchable<uPlot.AlignedData>();
    let chart: uPlot | undefined;
    const Page = () => {
      const data = memo();
      return (
        <SolidUplot series={SERIES} data={data()} onCreate={(u) => (chart = u)}>
          <LoadingOverlay
            updating={<span>updating</span>}
            error={(error, retry) => <ErrorView error={error} retry={retry} />}
          >
            <span>loading</span>
          </LoadingOverlay>
        </SolidUplot>
      );
    };
    render(() => <Page />);
    source.resolve(0, D1);
    await waitFor(() => expect(chart?.data).toEqual(D1));
    refetch();
    source.reject(1, new Error("fetch failed"));
    await waitFor(() => expect(text()).toBe("failed: fetch failed"));

    refetch();
    await waitFor(() => expect(text()).toBe("updating"));
    source.resolve(2, D2);
    await waitFor(() => expect(overlay()).toBeNull());
    expect(chart!.data).toEqual(D2);
  });

  test("a failed first load: the error covers the empty chart's plotting area", async () => {
    const source = createControlledSource<uPlot.AlignedData>();
    const escaped: string[] = [];
    let chart: uPlot | undefined;
    const Page = () => {
      const data = createMemo(() => source.request());
      return (
        <SolidUplot series={SERIES} data={data()} onCreate={(u) => (chart = u)}>
          <LoadingOverlay error={(error, retry) => <ErrorView error={error} retry={retry} />}>
            <span>loading</span>
          </LoadingOverlay>
        </SolidUplot>
      );
    };
    const { getByTestId } = render(() => withBoundary(escaped, () => <Page />));
    await waitFor(() => expect(text()).toBe("loading"));
    source.reject(0, new Error("fetch failed"));
    await waitFor(() => expect(text()).toBe("failed: fetch failed"));
    expect(overlay()!.parentElement).toBe(chart!.over);
    expect(escaped).toEqual([]);

    getByTestId("retry").click();
    await waitFor(() => expect(text()).toBe("loading")); // never loaded: loading, not updating
    source.resolve(1, D1);
    await waitFor(() => expect(overlay()).toBeNull());
    expect(chart!.data).toEqual(D1);
  });

  test("failed options on the first load: no chart; the error covers the reserved box", async () => {
    const series = createControlledSource<uPlot.Series[]>();
    const created: uPlot[] = [];
    const Page = () => {
      const value = createMemo(() => series.request());
      return (
        <SolidUplot series={value()} data={D1} onCreate={(u) => created.push(u)}>
          <LoadingOverlay error={(error, retry) => <ErrorView error={error} retry={retry} />}>
            <span>loading</span>
          </LoadingOverlay>
        </SolidUplot>
      );
    };
    const { container, getByTestId } = render(() => <Page />);
    await waitFor(() => expect(text()).toBe("loading"));
    series.reject(0, new Error("no series"));
    await waitFor(() => expect(text()).toBe("failed: no series"));
    expect(created).toHaveLength(0);
    expect(overlay()!.parentElement).toBe(container.querySelector(".solid-uplot-chart"));

    getByTestId("retry").click();
    await waitFor(() => expect(series.requested()).toBe(2));
    series.resolve(1, SERIES);
    await waitFor(() => expect(created).toHaveLength(1));
    await waitFor(() => expect(overlay()).toBeNull());
  });

  test("`delay` doesn't hold back an error", async () => {
    const { source, memo, refetch } = createRefetchable<uPlot.AlignedData>();
    let chart: uPlot | undefined;
    const Page = () => {
      const data = memo();
      return (
        <SolidUplot series={SERIES} data={data()} onCreate={(u) => (chart = u)}>
          <LoadingOverlay
            delay={1000}
            error={(error, retry) => <ErrorView error={error} retry={retry} />}
          >
            <span>loading</span>
          </LoadingOverlay>
        </SolidUplot>
      );
    };
    render(() => <Page />);
    source.resolve(0, D1);
    await waitFor(() => expect(chart?.data).toEqual(D1));
    refetch();
    source.reject(1, new Error("fetch failed"));
    await waitFor(() => expect(text()).toBe("failed: fetch failed"), { timeout: 300 });
  });

  test("without `error`, a failed fetch still goes to <Errored>, as in 1.0", async () => {
    const { source, memo, refetch } = createRefetchable<uPlot.AlignedData>();
    const escaped: string[] = [];
    let chart: uPlot | undefined;
    const Page = () => {
      const data = memo();
      return (
        <SolidUplot series={SERIES} data={data()} onCreate={(u) => (chart = u)}>
          <LoadingOverlay>
            <span>loading</span>
          </LoadingOverlay>
        </SolidUplot>
      );
    };
    const { container } = render(() => withBoundary(escaped, () => <Page />));
    source.resolve(0, D1);
    await waitFor(() => expect(chart?.data).toEqual(D1));
    refetch();
    source.reject(1, new Error("fetch failed"));
    await waitFor(() => expect(escaped).toEqual(["Error: fetch failed"]));
    expect(container.querySelector(".solid-uplot")).toBeNull();
  });
});
