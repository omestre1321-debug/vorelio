import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Camera, X } from "lucide-react";
import { Avatar } from "../Avatar";
import { Button } from "./Button";
import { Field } from "./Field";
import { Input } from "./Input";
import type { ImageCrop } from "../../services/media";

interface Props {
  id: string;
  name: string;
  seed?: string;
  value: string | null;
  onUpload: (file: File, crop: ImageCrop) => Promise<string>;
  shape?: "circle" | "rounded";
  size?: "md" | "lg";
  disabled?: boolean;
}
const DEFAULT_CROP: ImageCrop = { x: 0, y: 0, zoom: 1 };

export function AvatarUpload({
  id,
  name,
  seed,
  value,
  onUpload,
  shape = "circle",
  size = "lg",
  disabled = false,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [crop, setCrop] = useState<ImageCrop>(DEFAULT_CROP);
  const [cropPreview, setCropPreview] = useState<string | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [lowResolution, setLowResolution] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!value) {
      setLowResolution(false);
      return;
    }
    const image = new Image();
    image.onload = () =>
      setLowResolution(image.naturalWidth < 256 || image.naturalHeight < 256);
    image.onerror = () => setLowResolution(true);
    image.src = value;
    return () => {
      image.onload = null;
      image.onerror = null;
    };
  }, [value]);

  useEffect(() => {
    if (!selectedFile) {
      setCropPreview(null);
      return;
    }
    let current = true;
    setPreviewBusy(true);
    void import("../../services/media")
      .then(({ renderAvatarCropPreview }) =>
        renderAvatarCropPreview(selectedFile, crop),
      )
      .then((preview) => {
        if (current) setCropPreview(preview);
      })
      .catch((issue: unknown) => {
        if (current) {
          setCropPreview(null);
          setError(
            issue instanceof Error
              ? issue.message
              : "Não foi possível criar a prévia.",
          );
        }
      })
      .finally(() => {
        if (current) setPreviewBusy(false);
      });
    return () => {
      current = false;
    };
  }, [selectedFile, crop]);

  function handleChoose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0] ?? null;
    event.currentTarget.value = "";
    if (!file) return;
    setError("");
    setCrop(DEFAULT_CROP);
    setCropPreview(null);
    setSelectedFile(file);
  }

  function cancelCrop() {
    setSelectedFile(null);
    setCropPreview(null);
    setError("");
    setCrop(DEFAULT_CROP);
  }

  async function saveCrop() {
    if (!selectedFile || previewBusy || !cropPreview) return;
    setUploadBusy(true);
    setError("");
    try {
      await onUpload(selectedFile, crop);
      setSelectedFile(null);
      setCropPreview(null);
      setCrop(DEFAULT_CROP);
    } catch (issue) {
      setError(
        issue instanceof Error
          ? issue.message
          : "Não foi possível salvar a imagem.",
      );
    } finally {
      setUploadBusy(false);
    }
  }

  const shownImage = selectedFile ? cropPreview : value;
  return (
    <div
      className={`avatar-upload avatar-upload--${shape} avatar-upload--${size}`}
    >
      <button
        className="avatar-upload__preview"
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={disabled || uploadBusy}
        aria-label="Escolher foto"
      >
        <Avatar
          path={shownImage}
          name={name}
          seed={seed}
          size="lg"
          shape={shape}
          className="avatar-upload__image"
        />
        <span className="avatar-upload__camera" aria-hidden="true">
          <Camera size={16} />
        </span>
        {previewBusy && (
          <span
            className="avatar-upload__pending"
            aria-label="Preparando prévia"
          />
        )}
      </button>
      <div className="avatar-upload__details">
        <button
          className="avatar-upload__change"
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={disabled || uploadBusy}
        >
          {uploadBusy
            ? "Salvando…"
            : shownImage
              ? "Alterar foto"
              : "Adicionar foto"}
        </button>
      </div>
      <input
        ref={inputRef}
        id={id}
        className="visually-hidden"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleChoose}
        disabled={disabled || uploadBusy}
        tabIndex={-1}
        aria-label="Selecionar imagem"
      />
      {selectedFile && (
        <div
          className="avatar-crop-editor"
          aria-label="Ajustar enquadramento da foto"
        >
          <div className="avatar-crop-editor__preview">
            <Avatar path={cropPreview} name={name} seed={seed} size="xl" shape={shape} />
            <small>Prévia 1:1 · 256 px</small>
          </div>
          <div className="avatar-crop-editor__controls">
            <Field
              id={`${id}-zoom`}
              label="Zoom"
              help={`${crop.zoom.toFixed(1)}×`}
            >
              <Input
                id={`${id}-zoom`}
                type="range"
                min="1"
                max="3"
                step="0.05"
                value={crop.zoom}
                onChange={(event) =>
                  setCrop((current) => ({
                    ...current,
                    zoom: Number(event.target.value),
                  }))
                }
              />
            </Field>
            <Field id={`${id}-crop-x`} label="Enquadramento horizontal">
              <Input
                id={`${id}-crop-x`}
                type="range"
                min="-1"
                max="1"
                step="0.05"
                value={crop.x}
                onChange={(event) =>
                  setCrop((current) => ({
                    ...current,
                    x: Number(event.target.value),
                  }))
                }
              />
            </Field>
            <Field id={`${id}-crop-y`} label="Enquadramento vertical">
              <Input
                id={`${id}-crop-y`}
                type="range"
                min="-1"
                max="1"
                step="0.05"
                value={crop.y}
                onChange={(event) =>
                  setCrop((current) => ({
                    ...current,
                    y: Number(event.target.value),
                  }))
                }
              />
            </Field>
          </div>
          {error && (
            <p className="avatar-upload__error" role="alert">
              {error}
            </p>
          )}
          <div className="avatar-crop-editor__actions">
            <Button
              variant="ghost"
              size="sm"
              type="button"
              onClick={cancelCrop}
              disabled={uploadBusy}
            >
              <X size={14} /> Cancelar
            </Button>
            <Button
              size="sm"
              type="button"
              onClick={() => void saveCrop()}
              disabled={uploadBusy || previewBusy || !cropPreview}
            >
              {uploadBusy ? "Otimizando…" : "Usar esta foto"}
            </Button>
          </div>
        </div>
      )}
      {!selectedFile && lowResolution && (
        <small className="avatar-upload__warning" role="status">
          Esta foto tem baixa resolução. Envie outra com pelo menos 256 × 256 px
          para ficar nítida.
        </small>
      )}
      {!selectedFile && error && (
        <small className="avatar-upload__error" role="alert">
          {error}
        </small>
      )}
    </div>
  );
}
