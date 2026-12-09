import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject, type WheelEvent } from "react";
import { LoaderCircle } from "lucide-react";
import { encodeCropCanvas, validateCropFile, type ImageCrop } from "../../services/media";
import { squareCropRect } from "../../utils/imageCrop";
import { Button } from "./Button";

const OUTPUT_SIZE = 256;
const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const CENTER_CROP: ImageCrop = { x: 0.5, y: 0.5, zoom: 1 };

type Point = { x: number; y: number };
type DecodedImage = { source: ImageBitmap | HTMLImageElement; width: number; height: number; dispose: () => void };
type PanGesture = { pointerId: number; x: number; y: number; cropX: number; cropY: number; zoom: number };
type PinchGesture = { distance: number; zoom: number };

function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

async function decodeCropImage(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, dispose: () => bitmap.close() };
    } catch {
      // Older browsers may not decode this format through createImageBitmap; fall back to <img>.decode().
    }
  }
  const objectUrl = URL.createObjectURL(file);
  const image = new Image();
  image.src = objectUrl;
  try {
    if (typeof image.decode === "function") await image.decode();
    else await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Não foi possível decodificar a imagem."));
    });
    if (!image.naturalWidth || !image.naturalHeight) throw new Error("A imagem carregada não tem dimensões válidas.");
    return { source: image, width: image.naturalWidth, height: image.naturalHeight, dispose: () => URL.revokeObjectURL(objectUrl) };
  } catch (issue) {
    URL.revokeObjectURL(objectUrl);
    throw issue;
  }
}

export function ImageCropper({
  file,
  maxBytes,
  onPreview,
  miniCanvasRef,
  onCancel,
  onConfirm,
  disabled = false,
}: {
  file: File;
  maxBytes: number;
  onPreview: (dataUrl: string | null) => void;
  miniCanvasRef?: RefObject<HTMLCanvasElement | null>;
  onCancel: () => void;
  onConfirm: (dataUrl: string) => Promise<void>;
  disabled?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const zoomRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const bitmapRef = useRef<DecodedImage | null>(null);
  const pointerMap = useRef(new Map<number, Point>());
  const panGesture = useRef<PanGesture | null>(null);
  const pinchGesture = useRef<PinchGesture | null>(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [crop, setCrop] = useState<ImageCrop>(CENTER_CROP);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setCrop(CENTER_CROP);
    onPreview(null);
    void (async () => {
      try {
        validateCropFile(file);
        const bitmap = await decodeCropImage(file);
        if (!active) { bitmap.dispose(); return; }
        bitmapRef.current = bitmap;
        setDimensions({ width: bitmap.width, height: bitmap.height });
        setLoading(false);
      } catch (issue) {
        if (!active) return;
        setError(issue instanceof Error ? issue.message : "Não foi possível carregar a imagem.");
        setLoading(false);
      }
    })();
    return () => {
      active = false;
      bitmapRef.current?.dispose();
      bitmapRef.current = null;
    };
  }, [file, onPreview]);

  useEffect(() => {
    if (!loading) zoomRef.current?.focus();
  }, [loading]);

  useEffect(() => {
    const bitmap = bitmapRef.current;
    const canvas = canvasRef.current;
    if (!bitmap || !canvas || loading) return;
    let frame = 0;
    frame = window.requestAnimationFrame(() => {
      try {
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) throw new Error("Este navegador não consegue processar a imagem.");
        const { sx, sy, size: sSize } = squareCropRect(bitmap.width, bitmap.height, crop);
        const surface = getComputedStyle(document.documentElement).getPropertyValue("--surface-1").trim() || "#121d2c";
        context.clearRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
        context.fillStyle = surface;
        context.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = "high";
        context.drawImage(bitmap.source, sx, sy, sSize, sSize, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
        const miniCanvas = miniCanvasRef?.current;
        const miniContext = miniCanvas?.getContext("2d");
        miniContext?.clearRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
        if (miniContext) miniContext.drawImage(canvas, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
        onPreview(canvas.toDataURL("image/png"));
        setError("");
      } catch (issue) {
        setError(issue instanceof Error ? issue.message : "Não foi possível desenhar a prévia.");
        onPreview(null);
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [crop, dimensions, loading, onPreview, miniCanvasRef]);

  function updateCrop(key: keyof ImageCrop, value: number) {
    setCrop((current) => ({ ...current, [key]: key === "zoom" ? clamp(Number(value), MIN_ZOOM, MAX_ZOOM) : clamp(Number(value), 0, 1) }));
  }

  function onPointerDown(event: PointerEvent<HTMLCanvasElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointerMap.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointerMap.current.size >= 2) {
      const points = [...pointerMap.current.values()];
      pinchGesture.current = { distance: distance(points[0], points[1]), zoom: crop.zoom };
      panGesture.current = null;
      return;
    }
    panGesture.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, cropX: crop.x, cropY: crop.y, zoom: crop.zoom };
  }

  function onPointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (!pointerMap.current.has(event.pointerId)) return;
    pointerMap.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointerMap.current.size >= 2 && pinchGesture.current) {
      const points = [...pointerMap.current.values()];
      const initial = pinchGesture.current;
      updateCrop("zoom", initial.zoom * (distance(points[0], points[1]) / Math.max(1, initial.distance)));
      return;
    }
    const pan = panGesture.current;
    const rect = previewRef.current?.getBoundingClientRect();
    const bitmap = bitmapRef.current;
    if (!pan || pan.pointerId !== event.pointerId || !rect || !bitmap) return;
    const { size: side } = squareCropRect(bitmap.width, bitmap.height, { ...crop, zoom: pan.zoom });
    const xTravel = (bitmap.width - side) / bitmap.width;
    const yTravel = (bitmap.height - side) / bitmap.height;
    updateCrop("x", xTravel > 0 ? pan.cropX - ((event.clientX - pan.x) / rect.width) / xTravel : pan.cropX);
    updateCrop("y", yTravel > 0 ? pan.cropY - ((event.clientY - pan.y) / rect.height) / yTravel : pan.cropY);
  }

  function onPointerUp(event: PointerEvent<HTMLCanvasElement>) {
    pointerMap.current.delete(event.pointerId);
    if (pointerMap.current.size < 2) pinchGesture.current = null;
    if (pointerMap.current.size === 0) panGesture.current = null;
  }

  function onWheel(event: WheelEvent<HTMLCanvasElement>) {
    event.preventDefault();
    updateCrop("zoom", crop.zoom * (event.deltaY < 0 ? 1.05 : 0.95));
  }

  function onPanelKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onCancel();
      return;
    }
    if (event.key !== "Tab") return;
    const panel = event.currentTarget;
    const focusable = [...panel.querySelectorAll<HTMLElement>('input:not([disabled]),button:not([disabled])')];
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }

  async function save() {
    const canvas = canvasRef.current;
    if (!canvas || loading || saving || error) return;
    setSaving(true);
    setError("");
    try {
      const dataUrl = await encodeCropCanvas(canvas, maxBytes);
      const validation = new Image();
      await new Promise<void>((resolve, reject) => {
        validation.onload = () => validation.naturalWidth === validation.naturalHeight && validation.naturalWidth === OUTPUT_SIZE
          ? resolve()
          : reject(new Error("O resultado do recorte não ficou quadrado. Tente novamente."));
        validation.onerror = () => reject(new Error("O arquivo final não pôde ser decodificado."));
        validation.src = dataUrl;
      });
      await onConfirm(dataUrl);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Não foi possível salvar o recorte.");
    } finally {
      setSaving(false);
    }
  }

  const base = Math.min(dimensions.width, dimensions.height);
  const canMoveX = dimensions.width > base;
  const canMoveY = dimensions.height > base;
  return (
    <section className="image-cropper" role="group" aria-label="Ajustar enquadramento da foto" onKeyDown={onPanelKeyDown}>
      <div className="image-cropper__preview" ref={previewRef}>
        {loading ? <div className="image-cropper__skeleton" aria-label="Carregando imagem"><i /></div> : <canvas
          ref={canvasRef}
          className="image-cropper__canvas"
          width={OUTPUT_SIZE}
          height={OUTPUT_SIZE}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={onWheel}
          aria-label="Prévia quadrada. Arraste para enquadrar; use roda ou pinça para zoom."
        />}
        <small>Prévia 1:1 · 256 px</small>
      </div>
      <div className="image-cropper__controls">
        <label className="image-cropper__control" htmlFor="image-crop-zoom">
          <span>Zoom <b>{crop.zoom.toFixed(1)}×</b></span>
          <input ref={zoomRef} id="image-crop-zoom" type="range" min={MIN_ZOOM} max={MAX_ZOOM} step="0.01" value={crop.zoom} onInput={(event) => updateCrop("zoom", Number(event.currentTarget.value))} aria-label="Zoom" aria-valuetext={`${crop.zoom.toFixed(1)} vezes`} disabled={loading || disabled} />
        </label>
        <label className="image-cropper__control" htmlFor="image-crop-x">
          <span>Horizontal <b>{Math.round(crop.x * 100)}%</b></span>
          <input id="image-crop-x" type="range" min="0" max="1" step="0.01" value={crop.x} onInput={(event) => updateCrop("x", Number(event.currentTarget.value))} aria-label="Enquadramento horizontal" aria-valuetext={`${Math.round(crop.x * 100)} por cento`} disabled={loading || disabled || !canMoveX} />
        </label>
        <label className="image-cropper__control" htmlFor="image-crop-y">
          <span>Vertical <b>{Math.round(crop.y * 100)}%</b></span>
          <input id="image-crop-y" type="range" min="0" max="1" step="0.01" value={crop.y} onInput={(event) => updateCrop("y", Number(event.currentTarget.value))} aria-label="Enquadramento vertical" aria-valuetext={`${Math.round(crop.y * 100)} por cento`} disabled={loading || disabled || !canMoveY} />
        </label>
        <div className="image-cropper__reset"><button type="button" onClick={() => setCrop(CENTER_CROP)} disabled={loading || disabled}>Redefinir</button></div>
      </div>
      {error && <p className="avatar-upload__error" role="alert">{error}</p>}
      <div className="image-cropper__actions">
        <span>Imagem otimizada · até {Math.round(maxBytes / 1024)} KB</span>
        <div>
          <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={saving}>Cancelar</Button>
          <Button type="button" size="sm" onClick={() => void save()} disabled={loading || saving || disabled || Boolean(error)} leading={saving ? <LoaderCircle className="spin" size={14} /> : undefined}>
            {saving ? "Salvando…" : "Usar esta foto"}
          </Button>
        </div>
      </div>
    </section>
  );
}
