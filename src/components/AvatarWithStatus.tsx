import type { CSSProperties, ComponentProps } from "react";
import type { LivePresence } from "../types/models";
import { Avatar } from "./Avatar";
import { StatusDot } from "./ui/StatusDot";

type AvatarProps = Omit<ComponentProps<typeof Avatar>, "presence" | "showPresence">;

export function AvatarWithStatus({
  presence,
  ringColor = "var(--surface-1)",
  ...avatarProps
}: AvatarProps & { presence: LivePresence | undefined; ringColor?: string }) {
  return (
    <span className="avatar-with-status" style={{ "--status-dot-ring": ringColor } as CSSProperties}>
      <Avatar {...avatarProps} />
      <StatusDot presence={presence} />
    </span>
  );
}
