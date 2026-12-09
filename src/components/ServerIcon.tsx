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
  return (
    <span className={`server-icon server-icon--${size} ${className}`.trim()}>
      <Avatar
        path={iconDataUrl}
        name={name}
        seed={seed}
        size="md"
        shape="rounded"
        className="server-icon__avatar"
      />
    </span>
  );
}
