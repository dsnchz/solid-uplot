import type { JSX } from "@solidjs/web";
import { createSignal, onSettled } from "solid-js";

type Size = {
  readonly width: number;
  readonly height: number;
};

type AutoSizerProps = {
  readonly children: (size: Size) => JSX.Element;
};

/**
 * Minimal local replacement for @dschz/solid-auto-sizer (which has no
 * Solid 2.0 build yet): fills its parent, measures itself with a
 * ResizeObserver, and hands the current size to a render-prop child.
 */
export const AutoSizer = (props: AutoSizerProps): JSX.Element => {
  let container!: HTMLDivElement;
  const [size, setSize] = createSignal<Size>();

  onSettled(() => {
    const measure = () => {
      const rect = container.getBoundingClientRect();
      setSize({ width: rect.width, height: rect.height });
    };

    const resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(container);
    measure();

    return () => resizeObserver.disconnect();
  });

  // The render prop receives plain values, so it must be re-invoked from a
  // tracked JSX expression on every size change (a <Show> function child only
  // re-evaluates when truthiness flips, not when the size value changes).
  const content = () => {
    const s = size();
    return s ? props.children(s) : null;
  };

  return (
    <div ref={(el) => (container = el)} style={{ width: "100%", height: "100%" }}>
      {content()}
    </div>
  );
};
