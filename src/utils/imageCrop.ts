export interface SquareCropSettings {
  zoom: number;
  x: number;
  y: number;
}

export interface SquareCropRect {
  sx: number;
  sy: number;
  size: number;
}

function clamp(value: number, min: number, max: number, fallback: number) {
  const finite = Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, finite));
}

export function squareCropRect(width: number, height: number, crop: SquareCropSettings): SquareCropRect {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error("A imagem carregada não tem dimensões válidas.");
  }
  const base = Math.min(width, height);
  const zoom = clamp(Number(crop.zoom), 1, 4, 1);
  const size = base / zoom;
  const maxX = Math.max(0, width - size);
  const maxY = Math.max(0, height - size);
  const x = clamp(Number(crop.x), 0, 1, 0.5);
  const y = clamp(Number(crop.y), 0, 1, 0.5);
  return {
    sx: clamp(x * maxX, 0, maxX, maxX / 2),
    sy: clamp(y * maxY, 0, maxY, maxY / 2),
    size,
  };
}
