import { useEffect, useState } from "react";
import type { Presence } from "../types/models";

export type AvatarSize = "sm" | "compact" | "md" | "lg" | "xl";
export type AvatarShape = "circle" | "rounded";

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
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [lowResolution, setLowResolution] = useState(false);
  const [naturalSide, setNaturalSide] = useState(0);
  useEffect(() => {
    setLoaded(false);
    setFailed(false);
    setLowResolution(false);
    setNaturalSide(0);
  }, [path]);

  const showImage = Boolean(path) && !failed;
  const displayPixels: Record<AvatarSize, number> = {
    sm: 24,
    compact: 32,
    md: 40,
    lg: 80,
    xl: 128,
  };
  const ratio =
    typeof window === "undefined"
      ? 1
      : Math.max(1, window.devicePixelRatio || 1);
  const naturalCssSide = naturalSide
    ? naturalSide / ratio
    : displayPixels[size];
  const imageCssSide = Math.min(displayPixels[size], naturalCssSide);
  const imageStyle =
    lowResolution && loaded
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
            src={path ?? undefined}
            alt=""
            loading="lazy"
            decoding="async"
            onLoad={(event) => {
              const image = event.currentTarget;
              const shortestSide = Math.min(
                image.naturalWidth,
                image.naturalHeight,
              );
              setNaturalSide(shortestSide);
              setLowResolution(
                shortestSide < 256 ||
                  shortestSide < displayPixels[size] * ratio,
              );
              setLoaded(true);
            }}
            onError={() => {
              logAvatarFailure(name, path);
              setFailed(true);
              setLoaded(false);
            }}
            className={
              loaded ? "avatar-image avatar-image--ready" : "avatar-image"
            }
            style={imageStyle}
          />
          {lowResolution && (
            <span className="avatar-resolution-dot" aria-hidden="true" />
          )}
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
