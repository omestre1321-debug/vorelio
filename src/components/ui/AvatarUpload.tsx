import { useRef, useState } from "react";
import { Camera, ImagePlus } from "lucide-react";
import type { ChangeEvent } from "react";

interface Props {
  id: string;
  name: string;
  value: string | null;
  onUpload: (file: File) => Promise<string>;
  helper?: string;
  shape?: "circle" | "rounded";
  size?: "md" | "lg";
  disabled?: boolean;
  "aria-describedby"?: string;
}

export function AvatarUpload({
  id,
  name,
  value,
  onUpload,
  helper,
  shape = "circle",
  size = "lg",
  disabled = false,
  "aria-describedby": ariaDescribedBy,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState(value);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    setError("");
    const objectUrl = URL.createObjectURL(file);
    setPreview(objectUrl);
    setBusy(true);
    try {
      const optimized = await onUpload(file);
      setPreview(optimized);
    } catch (issue) {
      setPreview(value);
      setError(
        issue instanceof Error
          ? issue.message
          : "Não foi possível preparar a imagem.",
      );
    } finally {
      URL.revokeObjectURL(objectUrl);
      setBusy(false);
    }
  }

  return (
    <div
      className={`avatar-upload avatar-upload--${shape} avatar-upload--${size}`}
    >
      <button
        className="avatar-upload__preview"
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={disabled || busy}
        aria-label="Escolher foto de perfil"
      >
        {preview ? (
          <img src={preview} alt={`Prévia do avatar de ${name || "perfil"}`} />
        ) : (
          <span className="avatar-upload__initials">
            {name.trim().slice(0, 1).toLocaleUpperCase("pt-BR") || (
              <ImagePlus size={24} />
            )}
          </span>
        )}
        <span className="avatar-upload__camera" aria-hidden="true">
          <Camera size={16} />
        </span>
      </button>
      <div className="avatar-upload__details">
        <button
          className="avatar-upload__change"
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={disabled || busy}
        >
          {busy ? "Otimizando…" : preview ? "Alterar foto" : "Adicionar foto"}
        </button>
        {helper && <small>{helper}</small>}
        {error && (
          <small className="avatar-upload__error" role="alert">
            {error}
          </small>
        )}
      </div>
      <input
        ref={inputRef}
        id={id}
        className="visually-hidden"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={(event) => void handleChange(event)}
        disabled={disabled || busy}
        tabIndex={-1}
        aria-label="Selecionar imagem"
        aria-describedby={ariaDescribedBy}
      />
    </div>
  );
}
