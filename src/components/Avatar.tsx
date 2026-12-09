import { useState } from "react";
import type { Presence } from "../types/models";

export type AvatarSize = "sm" | "compact" | "md" | "lg" | "xl";
export type AvatarShape = "circle" | "rounded";

type AvatarImageState = {
  path: string;
  failed: boolean;
  naturalSide: number;
};

function initials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toLocaleUpperCase("pt-BR") || "V"
  );
}

function colorIndex(name: string) {
  let hash = 0;
  for (const character of name)
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return hash % 6;
}

function avatarSourceSummary(path: string | null | undefined) {
  if (!path) return "(sem foto; iniciais)";
  if (path.startsWith("data:")) return `${path.slice(0, path.indexOf(",") > 0 ? path.indexOf(",") : 48)}… (${Math.round(path.length / 1024)} KB data URL)`;
  try {
    const url = new URL(path, window.location.href);
    return `${url.origin}${url.pathname}`;
  } catch {
    return path.slice(0, 160);
  }
}

function logAvatarFailure(name: string, path: string | null | undefined) {
  let debug = import.meta.env.DEV;
  try { debug ||= localStorage.getItem("vorelio-avatar-debug") === "1"; } catch { /* storage can be unavailable */ }
  if (debug) console.warn("[Vorelio] avatar load/decode failed", {
    name,
    source: avatarSourceSummary(path),
    reason: path?.startsWith("data:") ? "invalid or undecodable inline image data" : "network/HTTP/CORS image error (img events do not expose the HTTP status)",
  });
}

export function Avatar({
  path,
  name,
  seed,
  size = "md",
  shape = "circle",
  presence,
  showPresence = false,
  className = "",
}: {
  path: string | null | undefined;
  name: string;
  seed?: string;
  size?: AvatarSize;
  shape?: AvatarShape;
  presence?: Presence | "offline";
  showPresence?: boolean;
  className?: string;
}) {
  const [imageState, setImageState] = useState<AvatarImageState | null>(null);
  const displayPixels: Record<AvatarSize, number> = {
    sm: 24,
    compact: 32,
    md: 40,
    lg: 80,
    xl: 128,
  };
  const sourceState = path && imageState?.path === path ? imageState : null;
  const failed = sourceState?.failed ?? false;
  const showImage = Boolean(path) && !failed;
  const loaded = Boolean(sourceState && !sourceState.failed);
  const naturalSide = loaded ? sourceState?.naturalSide ?? 0 : 0;
  const ratio = typeof window === "undefined" ? 1 : Math.max(1, window.devicePixelRatio || 1);
  const lowResolution = Boolean(
    loaded && naturalSide &&
      (naturalSide < 256 || naturalSide < displayPixels[size] * ratio),
  );
  const naturalCssSide = naturalSide ? naturalSide / ratio : displayPixels[size];
  const imageCssSide = Math.min(displayPixels[size], naturalCssSide);
  const imageStyle = lowResolution
    ? {
        width: imageCssSide,
        height: imageCssSide,
        top: "50%",
        left: "50%",
        right: "auto",
        bottom: "auto",
        transform: "translate(-50%, -50%)",
      }
    : undefined;
  return (
    <span
      className={`avatar avatar-${size} avatar--${shape} avatar-hue-${colorIndex(seed || name)} ${className}`.trim()}
      role="img"
      aria-label={name}
      title={lowResolution ? `${name} · foto antiga em baixa resolução` : name}
    >
      {showImage ? (
        <>
          {!loaded && <span className="avatar-skeleton" aria-hidden="true" />}
          <img
            key={path}
            src={path ?? undefined}
            alt=""
            loading="lazy"
            decoding="async"
            onLoad={(event) => {
              if (!path) return;
              const shortestSide = Math.min(
                event.currentTarget.naturalWidth,
                event.currentTarget.naturalHeight,
              );
              setImageState({ path, failed: false, naturalSide: shortestSide });
            }}
            onError={() => {
              logAvatarFailure(name, path);
              if (path) setImageState({ path, failed: true, naturalSide: 0 });
            }}
            className={loaded ? "avatar-image avatar-image--ready" : "avatar-image"}
            style={imageStyle}
          />
        </>
      ) : (
        <span className="avatar-initials">{initials(name)}</span>
      )}
      {showPresence && (
        <i
          className={`presence presence-${presence ?? "offline"}`}
          aria-hidden="true"
        />
      )}
    </span>
  );
}
