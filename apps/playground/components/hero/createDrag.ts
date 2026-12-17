import { createEventListener } from "@solid-primitives/event-listener";
import { createSignal } from "solid-js";

/**
 * A pointer drag: `start` it from a `pointerdown`, then `onMove` runs for every move until the
 * pointer is released. The window listeners exist only while a drag is in progress: the target is an
 * accessor, and @solid-primitives/event-listener attaches and removes them as it changes.
 */
export const createDrag = (onMove: (event: PointerEvent) => void) => {
  const [active, setActive] = createSignal(false);
  const target = () => (active() ? window : undefined);

  createEventListener(target, "pointermove", onMove);
  createEventListener(target, ["pointerup", "pointercancel"], () => setActive(false));

  return {
    active,
    start: (event: PointerEvent) => {
      if (event.button !== 0) return;
      // No text selection, and no uPlot drag-select underneath.
      event.preventDefault();
      event.stopPropagation();
      setActive(true);
    },
  };
};
