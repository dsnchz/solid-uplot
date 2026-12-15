import { type JSX, Portal } from "@solidjs/web";
import {
  type Accessor,
  createEffect,
  createMemo,
  createSignal,
  Loading,
  onCleanup,
  onSettled,
  Show,
  untrack,
  useContext,
} from "solid-js";

import { ChartInternalsContext, useUplot } from "./chart.tsx";

export type LoadingOverlayProps = {
  /**
   * Content while a refetch is in flight (the chart keeps showing the previous values). Omit it
   * to show `children` then too; pass `null` to show nothing during refetches.
   */
  readonly updating?: JSX.Element;
  /**
   * Milliseconds a pending period must last before anything shows, so a fast fetch doesn't
   * flash. The clock starts when the chart leaves "ready" and stops when it is ready again; it
   * isn't restarted by a second input becoming pending meanwhile. @default 0
   */
  readonly delay?: number;
  /** Class for the overlay element. */
  readonly class?: string;
  /** Styles for the overlay element, merged over its defaults (covering, content centred). */
  readonly style?: JSX.CSSProperties;
  /**
   * Content when an input is rejected, given the error and a `retry` that re-runs the failed
   * inputs. Passing it makes the chart handle its inputs' errors: it keeps its last good values
   * (or its reserved box, when the first load failed) and this shows over them, at once (no
   * `delay`), until a retry or an input change brings a new value. Without it, a rejection goes
   * to the nearest `<Errored>`, which replaces the chart. The error content takes the pointer (a
   * retry button just works); the rest of the chart stays hoverable.
   */
  readonly error?: (error: Accessor<unknown>, retry: () => void) => JSX.Element;
  /** Content while the chart's inputs load for the first time, and during refetches by default. */
  readonly children?: JSX.Element;
};

/**
 * Covers the chart while its async inputs are pending. Use inside `<SolidUplot>`.
 *
 * It follows the chart's own inputs, so there is nothing to pass: `data`, `width`/`height` and
 * the options (`series`, `axes`, ...) are watched together (`useUplot().status()`). While the
 * chart exists it covers the plotting area, so the axes stay visible; while options are still
 * loading there is no chart yet, and it covers the chart's reserved box.
 *
 * It renders only while something is pending: with plain (non-async) inputs it renders nothing
 * and costs nothing. In the browser only; on the server it renders nothing.
 *
 * ```tsx
 * const data = createMemo(() => fetchSeries(range()));
 *
 * <SolidUplot series={series} data={data()}>
 *   <LoadingOverlay updating={<UpdatingBadge />} delay={200}>
 *     <Spinner />
 *   </LoadingOverlay>
 * </SolidUplot>
 * ```
 */
export const LoadingOverlay = (props: LoadingOverlayProps): JSX.Element => {
  const { status } = useUplot();
  const internals = useContext(ChartInternalsContext);
  // `updating` given at all (even as null) replaces the children during refetches.
  const hasUpdating = "updating" in props;
  // `error` given: this chart shows its rejected inputs here instead of throwing them.
  if ("error" in props) {
    let release: (() => void) | undefined;
    onSettled(() => {
      release = internals.handleErrors();
    });
    onCleanup(() => release?.());
  }

  const failed = () => status() === "error";
  // A memo, not a plain accessor: an effect re-runs on any change to what it read, and a
  // loading -> updating change must not restart the clock below (a memo notifies only when its
  // value changes).
  const pending = createMemo(() => status() === "loading" || status() === "updating");
  // Whether the current pending period has outlasted `delay`. Restarted only when the chart
  // enters or leaves "ready".
  const [delayPassed, setDelayPassed] = createSignal(false);
  createEffect(pending, (isPending) => {
    const delay = untrack(() => props.delay ?? 0);
    if (!isPending || delay <= 0) {
      setDelayPassed(false);
      return;
    }
    const timer = setTimeout(() => setDelayPassed(true), delay);
    return () => {
      clearTimeout(timer);
      setDelayPassed(false);
    };
  });

  const shown = () => failed() || (pending() && ((props.delay ?? 0) <= 0 || delayPassed()));
  const showUpdating = () => hasUpdating && status() === "updating";
  // The plotting area once the chart exists. Before that, the chart's reserved box only while the
  // options load (no chart can exist yet); otherwise the chart is about to be created, and
  // showing in the box first would cover the axes for a frame. The box is a plain ref, not
  // reactive, and doesn't exist yet when this renders (children come before it): `mounted` is
  // the signal that it does.
  const target = () => {
    // A chart only exists in the browser after mount; checked first, so plain options never make
    // this re-run on the mount itself.
    const instance = internals.instance();
    if (instance) return instance.over;
    return internals.optionsLoading() && internals.mounted() ? internals.container() : undefined;
  };

  return (
    <Show when={shown() && target()} keyed>
      {(mount) => (
        <Portal mount={mount}>
          <div
            class={props.class}
            role="status"
            data-loading-overlay={status()}
            style={{
              position: "absolute",
              inset: "0",
              display: "flex",
              "align-items": "center",
              "justify-content": "center",
              overflow: "hidden",
              "pointer-events": "none",
              ...props.style,
            }}
          >
            {/* Its own boundary: content reading u(), data() or pos before the chart exists
                waits here instead of holding back the chart's other children. */}
            <Loading>
              <Show
                when={failed()}
                fallback={
                  <Show when={showUpdating()} fallback={props.children}>
                    {props.updating}
                  </Show>
                }
              >
                {/* The error's own box takes the pointer (a retry button just works); the rest of
                    the chart stays hoverable. uPlot starts a drag-to-zoom only from presses on the
                    plotting area itself, never from content over it. */}
                <div style={{ "pointer-events": "auto" }}>
                  {untrack(() => props.error?.(internals.error, internals.retry))}
                </div>
              </Show>
            </Loading>
          </div>
        </Portal>
      )}
    </Show>
  );
};
