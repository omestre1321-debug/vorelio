import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Camera } from "lucide-react";
import { Avatar } from "../Avatar";
import { ServerIcon } from "../ServerIcon";
import { ImageCropper } from "./ImageCropper";

interface Props {
  id: string;
  name: string;
  seed?: string;
  value: string | null;
  onUpload: (dataUrl: string) => Promise<void>;
  maxBytes?: number;
  shape?: "circle" | "rounded";
  size?: "md" | "lg";
  disabled?: boolean;
}

export function AvatarUpload({
  id,
  name,
  seed,
  value,
  onUpload,
  maxBytes = 90 * 1024,
  shape = "circle",
  size = "lg",
  disabled = false,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const cropMiniCanvasRef = useRef<HTMLCanvasElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [cropPreview, setCropPreview] = useState<string | null>(null);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [lowResolution, setLowResolution] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!value) {
      setLowResolution(false);
      return;
    }
    const image = new Image();
    image.onload = () => setLowResolution(image.naturalWidth < 256 || image.naturalHeight < 256);
    image.onerror = () => setLowResolution(true);
    image.src = value;
    return () => {
      image.onload = null;
      image.onerror = null;
    };
  }, [value]);

  function handleChoose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0] ?? null;
    event.currentTarget.value = "";
    if (!file) return;
    setError("");
    setCropPreview(null);
    setSelectedFile(file);
  }

  function cancelCrop() {
    setSelectedFile(null);
    setCropPreview(null);
    setError("");
  }

  async function saveCrop(dataUrl: string) {
    if (!selectedFile || uploadBusy) return;
    setUploadBusy(true);
    setError("");
    try {
      await onUpload(dataUrl);
      setSelectedFile(null);
      setCropPreview(null);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Não foi possível salvar a imagem.");
    } finally {
      setUploadBusy(false);
    }
  }

  return (
    <div className={`avatar-upload avatar-upload--${shape} avatar-upload--${size}`}>
      <button
        className="avatar-upload__preview"
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={disabled || uploadBusy}
        aria-label="Escolher foto"
      >
        {selectedFile ? <canvas ref={cropMiniCanvasRef} className="avatar-upload__crop-mini" width={256} height={256} aria-hidden="true" /> : shape === "rounded" ? <ServerIcon iconDataUrl={value} name={name} seed={seed} size="xl" /> : <Avatar path={value} name={name} seed={seed} size="lg" shape={shape} className="avatar-upload__image" />}
        <span className="avatar-upload__camera" aria-hidden="true"><Camera size={16} /></span>
        {selectedFile && !cropPreview && <span className="avatar-upload__pending" aria-label="Carregando imagem" />}
      </button>
      <div className="avatar-upload__details">
        <button
          className="avatar-upload__change"
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={disabled || uploadBusy}
        >
          {uploadBusy ? "Salvando…" : selectedFile ? "Ajustando foto" : value ? "Alterar foto" : "Adicionar foto"}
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
      {selectedFile && error && <small className="avatar-upload__error" role="alert">{error}</small>}
      {selectedFile && (
        <ImageCropper
          file={selectedFile}
          maxBytes={maxBytes}
          onPreview={setCropPreview}
          miniCanvasRef={cropMiniCanvasRef}
          onCancel={cancelCrop}
          onConfirm={saveCrop}
          disabled={disabled || uploadBusy}
        />
      )}
      {!selectedFile && lowResolution && (
        <small className="avatar-upload__warning" role="status">
          Esta foto tem baixa resolução. O recorte será ampliado para 256 px e pode ficar menos nítido.
        </small>
      )}
      {!selectedFile && error && <small className="avatar-upload__error" role="alert">{error}</small>}
    </div>
  );
}
