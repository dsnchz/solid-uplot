import { createRouter } from "@solidjs/router";
import type { Component } from "solid-js";

import { Home } from "./pages/Home";
import { Layout } from "./pages/Layout";
import { Resize } from "./pages/Resize";
import { Tooltip } from "./pages/Tooltip";

const Router = createRouter({
  routes: [
    { path: "/", component: Home },
    { path: "/test-resize", component: Resize },
    { path: "/test-tooltip", component: Tooltip },
    { path: "/test-layout", component: Layout },
  ],
});

export const App: Component = () => {
  return <Router>{(props) => props.children}</Router>;
};
