import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { registerServiceWorker } from "./pwa.ts";
import { AuthProvider, restorePlace } from "./user/auth.tsx";
import "@digdir/designsystemet-css";
// The custom theme, generated from designsystemet.config.json.
import "./theme/customtheme.css";
import "./style.css";

registerServiceWorker();
// Back to the tab the user logged in from, before the app reads the hash.
restorePlace();

createRoot(document.getElementById("app")!).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>,
);
