import { createRouter } from "@solidjs/router";
import type { Component } from "solid-js";

import { AsyncDataPage } from "./pages/AsyncData";
import { ChildrenPlacementPlayground } from "./pages/ChildrenPlacement";
import { DashboardLayoutPage } from "./pages/DashboardLayout";
import { ErrorPage } from "./pages/Error";
import { Examples } from "./pages/Examples";
import { Home } from "./pages/Home";
import { LegendShowcasePage } from "./pages/LegendShowcase";
import { MultiPlotPage } from "./pages/MultiPlot";
import { OverlaysPage } from "./pages/Overlays";
import { PluginsPage } from "./pages/Plugins";
import { Resize } from "./pages/Resize";
import { SelectionPage } from "./pages/Selection";
import { Streaming } from "./pages/Streaming";
import { TooltipDialogPage } from "./pages/TooltipDialog";
import { Sidebar } from "./Sidebar";

const Router = createRouter({
  // "/solid-uplot" on GitHub Pages, "" in dev
  base: import.meta.env.BASE_URL.replace(/\/$/, ""),
  routes: [
    { path: "/", component: Home },
    { path: "/examples", component: Examples },
    { path: "/plugins", component: PluginsPage },
    { path: "/tooltip-dialog", component: TooltipDialogPage },
    { path: "/legend-showcase", component: LegendShowcasePage },
    { path: "/streaming", component: Streaming },
    { path: "/multi-plot", component: MultiPlotPage },
    { path: "/overlays", component: OverlaysPage },
    { path: "/selection", component: SelectionPage },
    { path: "/async-data", component: AsyncDataPage },
    { path: "/children-placement", component: ChildrenPlacementPlayground },
    { path: "/resize", component: Resize },
    { path: "/dashboard-layout", component: DashboardLayoutPage },
    { path: "*", component: ErrorPage },
  ],
});

export const App: Component = () => {
  return (
    <Router>
      {(props) => (
        <div class="flex h-screen bg-gray-50">
          <Sidebar />
          <main class="flex-1 overflow-auto">{props.children}</main>
        </div>
      )}
    </Router>
  );
};
