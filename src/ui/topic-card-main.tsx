import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { TopicCardApp } from "./TopicCardApp.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <TopicCardApp />
  </StrictMode>,
);
