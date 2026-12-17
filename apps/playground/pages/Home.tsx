import { type Component, createSignal, For } from "solid-js";

import { Hero } from "../components/hero/Hero";
import { withBase } from "../paths";

const INSTALL = "npm install solid-js uplot @dschz/solid-uplot";

const tour = [
  {
    href: "/overlays",
    title: "Overlays",
    text: "Lines, bands, markers and any JSX, placed by data value.",
  },
  {
    href: "/selection",
    title: "Selection",
    text: "Drag-select as reactive state, read inside or outside the chart.",
  },
  {
    href: "/streaming",
    title: "Streaming",
    text: "Live data with tooltips that follow every update.",
  },
  {
    href: "/multi-plot",
    title: "Multi Plot",
    text: "Charts that share a cursor through one plugin bus.",
  },
  {
    href: "/async-data",
    title: "Async Data",
    text: "Pending data straight in, with loading and error states.",
  },
  {
    href: "/resize",
    title: "Sizing",
    text: "Fixed, autoResize and Solid Primitives sizing, side by side.",
  },
];

export const Home: Component = () => {
  const [copied, setCopied] = createSignal(false);
  const copy = async () => {
    await navigator.clipboard.writeText(INSTALL);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div class="mx-auto max-w-6xl px-4 py-8 sm:px-8">
      <header class="mb-6">
        <h1 class="text-4xl font-bold tracking-tight text-gray-900">solid-uplot</h1>
        <p class="mt-2 max-w-3xl text-lg text-gray-600">
          uPlot's speed, with chart UI written as Solid components. Everything below is plain JSX on
          one uPlot canvas: no hook code, no DOM bookkeeping, and the charts are never rebuilt while
          you play with them.
        </p>
        <div class="mt-4 flex flex-wrap items-center gap-3">
          <a
            href="https://github.com/dsnchz/solid-uplot/blob/main/apps/playground/components/hero/Hero.tsx"
            target="_blank"
            rel="noopener noreferrer"
            class="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700"
          >
            See this chart's code
          </a>
          <a
            href="https://github.com/dsnchz/solid-uplot"
            target="_blank"
            rel="noopener noreferrer"
            class="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            GitHub
          </a>
          <button
            type="button"
            class="group inline-flex items-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-xs text-gray-700 hover:bg-gray-50"
            title="Copy"
            onClick={copy}
          >
            <span class="text-gray-400">$</span>
            {INSTALL}
            <span class="font-sans text-gray-400 group-hover:text-gray-700">
              {copied() ? "Copied" : "Copy"}
            </span>
          </button>
        </div>
      </header>

      <Hero />

      <h2 class="mt-12 mb-4 text-lg font-semibold text-gray-900">Explore</h2>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <For each={tour}>
          {(item) => (
            <a
              href={withBase(item.href)}
              class="rounded-xl border border-gray-200 bg-white p-4 transition hover:border-blue-300 hover:shadow-sm"
            >
              <div class="font-medium text-gray-900">{item.title} →</div>
              <div class="mt-1 text-sm text-gray-600">{item.text}</div>
            </a>
          )}
        </For>
      </div>
    </div>
  );
};
