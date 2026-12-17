import { createRouter } from "@solidjs/router";
import type { Component } from "solid-js";

import { EventsPage } from "./pages/EventsPage";
import { Home } from "./pages/Home";
import { Layout } from "./pages/Layout";
import { OverlayPage } from "./pages/OverlayPage";
import { Resize } from "./pages/Resize";
import { SelectionPage } from "./pages/SelectionPage";
import { Tooltip } from "./pages/Tooltip";

const Router = createRouter({
  routes: [
    { path: "/", component: Home },
    { path: "/test-resize", component: Resize },
    { path: "/test-tooltip", component: Tooltip },
    { path: "/test-layout", component: Layout },
    { path: "/test-overlay", component: OverlayPage },
    { path: "/test-events", component: EventsPage },
    { path: "/test-selection", component: SelectionPage },
  ],
});

export const App: Component = () => {
  return <Router>{(props) => props.children}</Router>;
};
