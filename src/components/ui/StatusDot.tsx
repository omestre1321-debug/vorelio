import type { LivePresence } from "../../types/models";

export function StatusDot({
  presence,
  className = "",
}: {
  presence: LivePresence | undefined;
  className?: string;
}) {
  const state = presence ?? "offline";
  const label = state === "online" ? "Online" : state === "idle" ? "Ausente" : state === "dnd" ? "Não perturbe" : state === "invisible" ? "Invisível" : "Offline";
  return <span className={`status-dot status-dot--${state} ${className}`.trim()} role="img" aria-label={label} title={label} />;
}
