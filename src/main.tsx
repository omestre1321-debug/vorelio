import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles/tokens.css";
import "./styles/global.css";
import "./styles/workspace.css";
import "./styles/components.css";
import "./styles/forms.css";
import "./styles/landing.css";
import "./styles/auth.css";
import "./styles/chat-polish.css";
import "./styles/voice-room.css";
import "./styles/social.css";
const root = document.getElementById("root");
if (!root) throw new Error("Elemento #root não encontrado.");
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
