import { Check, Copy } from "lucide-react";
import { useState } from "react";

export function PublicIdCopy({
  publicId,
  compact = false,
}: {
  publicId: string;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(publicId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button
      type="button"
      className={`public-id-copy ${compact ? "public-id-copy--compact" : ""}`}
      onClick={() => void copy()}
      aria-label={copied ? "ID copiado" : `Copiar ID público ${publicId}`}
      title={copied ? "ID copiado" : "Copiar ID público"}
    >
      <span>{compact ? `ID ${publicId}` : publicId}</span>
      {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
    </button>
  );
}
