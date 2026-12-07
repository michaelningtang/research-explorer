import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { ExplorerApp } from "./ExplorerApp.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ExplorerApp />
  </StrictMode>,
);
