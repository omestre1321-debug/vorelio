import { useState } from "react";
import { Avatar } from "./Avatar";

export type ServerIconSize = "sm" | "md" | "lg" | "xl";

export function ServerIcon({
  iconDataUrl,
  name,
  seed,
  size = "md",
  className = "",
}: {
  iconDataUrl: string | null | undefined;
  name: string;
  seed?: string;
  size?: ServerIconSize;
  className?: string;
}) {
  const [failedPath, setFailedPath] = useState<string | null>(null);
  const showImage = Boolean(iconDataUrl) && failedPath !== iconDataUrl;
  return (
    <span
      className={`server-icon server-icon--${size} ${className}`.trim()}
      role="img"
      aria-label={name}
    >
      {showImage ? (
        <img
          key={iconDataUrl}
          className="server-icon__image"
          src={iconDataUrl ?? undefined}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setFailedPath(iconDataUrl ?? null)}
        />
      ) : (
        <Avatar
          path={null}
          name={name}
          seed={seed}
          size="md"
          shape="rounded"
          className="server-icon__avatar"
        />
      )}
    </span>
  );
}
