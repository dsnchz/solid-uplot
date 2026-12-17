import { type CursorData, getCursorData, getSeriesData, type SeriesDatum } from "./utils/index.ts";

export type OnCursorMoveParams = {
  /** The uPlot instance */
  readonly u: uPlot;
  /** The cursor data */
  readonly cursor: CursorData;
  /** Array of series data extracted from the chart configuration */
  readonly seriesData: SeriesDatum[];
};

/**
 * Internal plugin factory for cursor move detection. Takes the callback as a getter, read on each
 * move, so the callback can change without a new chart; with none, a move costs one call.
 * @internal
 */
export const createCursorMovePlugin = (
  onCursorMove: () => ((params: OnCursorMoveParams) => void) | undefined,
): uPlot.Plugin => {
  return {
    hooks: {
      setCursor: (u: uPlot) => {
        const callback = onCursorMove();
        if (!callback) return;
        const cursor = getCursorData(u);
        if (!cursor) return;
        callback({ u, cursor, seriesData: getSeriesData(u) });
      },
    },
  };
};
