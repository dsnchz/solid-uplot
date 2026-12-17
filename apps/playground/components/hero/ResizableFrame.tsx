import { createElementSize } from "@solid-primitives/resize-observer";
import type { JSX } from "@solidjs/web";
import { createSignal, type ParentComponent } from "solid-js";

import { createDrag } from "./createDrag";

const MIN_WIDTH = 320;
const MIN_HEIGHT = 340;
const MAX_HEIGHT = 760;
const DEFAULT_HEIGHT = 460;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/**
 * A box the visitor resizes by dragging its corner grip (or with the arrow keys once it has focus).
 * It starts at the full available width; @solid-primitives/resize-observer measures that width so a
 * drag never grows the box past it, even after the window shrinks.
 */
export const ResizableFrame: ParentComponent<{ readonly class?: string }> = (props) => {
  let bounds!: HTMLDivElement;
  let frame!: HTMLDivElement;
  const available = createElementSize(() => bounds);

  // null: the full available width
  const [width, setWidth] = createSignal<number | null>(null);
  const [height, setHeight] = createSignal(DEFAULT_HEIGHT);

  const maxWidth = () => available.width ?? Number.POSITIVE_INFINITY;
  const resizeTo = (w: number, h: number) => {
    const nextWidth = clamp(Math.round(w), MIN_WIDTH, maxWidth());
    const nextHeight = clamp(Math.round(h), MIN_HEIGHT, MAX_HEIGHT);
    setWidth(nextWidth >= maxWidth() ? null : nextWidth);
    setHeight(nextHeight);
  };

  let origin = { x: 0, y: 0, width: 0, height: 0 };
  const drag = createDrag((event) =>
    resizeTo(origin.width + event.clientX - origin.x, origin.height + event.clientY - origin.y),
  );

  const onPointerDown = (event: PointerEvent) => {
    origin = {
      x: event.clientX,
      y: event.clientY,
      width: frame.offsetWidth,
      height: frame.offsetHeight,
    };
    drag.start(event);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.shiftKey ? 50 : 10;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    resizeTo(frame.offsetWidth + move[0], frame.offsetHeight + move[1]);
  };

  const style = (): JSX.CSSProperties => ({
    width: width() == null ? "100%" : `${width()}px`,
    "max-width": "100%",
    height: `${height()}px`,
  });

  return (
    <div ref={bounds} class="w-full">
      <div
        ref={frame}
        class={[
          "relative rounded-xl border bg-white shadow-sm transition-colors",
          drag.active() ? "border-blue-400 ring-4 ring-blue-100" : "border-gray-200",
          props.class,
        ]}
        style={style()}
      >
        {props.children}
        <button
          type="button"
          aria-label="Resize the chart (arrow keys work too)"
          title="Drag to resize, double-click to reset"
          class={[
            "absolute -right-3 -bottom-3 z-20 flex h-7 w-7 cursor-nwse-resize items-center justify-center rounded-full border bg-white shadow-md outline-none focus-visible:ring-4 focus-visible:ring-blue-200",
            drag.active()
              ? "border-blue-500 text-blue-600"
              : "border-gray-300 text-gray-500 hover:border-blue-400 hover:text-blue-600",
          ]}
          style={{ "touch-action": "none" }}
          onPointerDown={onPointerDown}
          onKeyDown={onKeyDown}
          onDblClick={() => {
            setWidth(null);
            setHeight(DEFAULT_HEIGHT);
          }}
        >
          <svg
            viewBox="0 0 12 12"
            class="h-3.5 w-3.5"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
          >
            <path d="M11 4 4 11M11 8 8 11" />
          </svg>
        </button>
      </div>
    </div>
  );
};
