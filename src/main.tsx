import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { registerServiceWorker } from "./pwa.ts";
import "@digdir/designsystemet-css";
// The custom theme, generated from designsystemet.config.json.
import "./theme/customtheme.css";
import "./style.css";

registerServiceWorker();

createRoot(document.getElementById("app")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
