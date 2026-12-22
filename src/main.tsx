import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import "@digdir/designsystemet-css";
// The custom theme, generated from designsystemet.config.json.
import "./theme/customtheme.css";
import "./style.css";

createRoot(document.getElementById("app")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
