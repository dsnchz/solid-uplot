import { useUplot } from "@dschz/solid-uplot";
import { getSeriesData } from "@dschz/solid-uplot/utils";
import { For, Show } from "solid-js";

/**
 * Content for `<TooltipOverlay>`: the cursor and the chart both come from useUplot(). `data()` re-runs on every data update, so values follow streaming data under a
 * still cursor.
 */
export const TooltipContent = () => {
  const { u, data, cursor } = useUplot();
  const point = () => cursor()!; // always defined inside <TooltipOverlay>

  return (
    <div
      style={{
        background: "white",
        border: "1px solid #ccc",
        padding: "6px 8px",
        "font-size": "12px",
        "border-radius": "4px",
        "box-shadow": "0 2px 4px rgba(0,0,0,0.1)",
      }}
    >
      <div
        style={{
          "margin-bottom": "8px",
          "font-weight": "bold",
          "border-bottom": "1px solid #eee",
          "padding-bottom": "4px",
        }}
      >
        Time {point().xValue}
      </div>
      <div>
        <For each={getSeriesData(u())}>
          {(s) => {
            const cursorValue = () => data()[s.seriesIdx]?.[point().idx];

            return (
              <Show when={s.visible}>
                <div
                  style={{
                    display: "flex",
                    "align-items": "center",
                    "margin-bottom": "4px",
                  }}
                >
                  <div
                    style={{
                      width: "10px",
                      height: "10px",
                      "border-radius": "50%",
                      "background-color": s.stroke as string,
                      "margin-right": "6px",
                    }}
                  />
                  <div>
                    <strong style={{ color: s.stroke as string }}>{s.label}</strong>:{" "}
                    {cursorValue()?.toFixed(2)}
                  </div>
                </div>
              </Show>
            );
          }}
        </For>
      </div>
    </div>
  );
};
