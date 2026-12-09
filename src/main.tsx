import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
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
import "./styles/help.css";
import "./styles/invites.css";
const root = document.getElementById("root");
if (!root) throw new Error("Elemento #root não encontrado.");
createRoot(root).render(
  <StrictMode>
    <ErrorBoundary global title="O Vorelio encontrou um erro inesperado" description="Recarregue o site para tentar novamente." actionLabel="Recarregar site">
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
