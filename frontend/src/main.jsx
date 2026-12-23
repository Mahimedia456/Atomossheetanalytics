import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import App from "./App";
import "./index.css";
import { AuthProvider } from "./context/AuthContext";
import { ModuleControlsProvider } from "./context/ModuleControlsContext";
import { ChartSettingsProvider } from "./context/ChartSettingsContext";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ModuleControlsProvider>
          <ChartSettingsProvider>
            <App />
          </ChartSettingsProvider>
        </ModuleControlsProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
// ATOMOS_OWNER_MODULE_CONTROLS_V1
