import type { Attachment } from "../types/models";

const INLINE_IMAGE_LIMIT = 120 * 1024;
const CROP_SIZE = 256;
const AVATAR_QUALITY_STEPS = [0.85, 0.8, 0.75, 0.7, 0.65, 0.6, 0.55, 0.5] as const;

export interface ImageCrop {
  x: number;
  y: number;
  zoom: number;
}

export function validateCropFile(file: File) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
    throw new Error("Use uma imagem PNG, JPEG ou WebP.");
  }
}

export function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Não foi possível ler o arquivo."));
    reader.onload = () => typeof reader.result === "string"
      ? resolve(reader.result)
      : reject(new Error("Formato de arquivo inválido."));
    reader.readAsDataURL(blob);
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => {
    try { canvas.toBlob(resolve, type, quality); }
    catch { resolve(null); }
  });
}

async function isValidSquareBlob(blob: Blob) {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(blob);
      const square = bitmap.width === CROP_SIZE && bitmap.height === CROP_SIZE;
      bitmap.close();
      if (square) return true;
    } catch { /* use the HTMLImageElement decoder below */ }
  }
  const url = URL.createObjectURL(blob);
  const image = new Image();
  image.src = url;
  try {
    if (typeof image.decode === "function") await image.decode();
    else await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Imagem inválida"));
    });
    return image.naturalWidth === CROP_SIZE && image.naturalHeight === CROP_SIZE;
  } catch {
    return false;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function encodeCropCanvas(canvas: HTMLCanvasElement, maxBytes: number) {
  if (canvas.width !== CROP_SIZE || canvas.height !== CROP_SIZE) {
    throw new Error("A prévia do recorte não está no formato quadrado esperado.");
  }
  let sawLargeOutput = false;
  for (const type of ["image/webp", "image/jpeg"]) {
    for (const quality of AVATAR_QUALITY_STEPS) {
      const blob = await canvasToBlob(canvas, type, quality);
      if (!blob || blob.type !== type || blob.size < 1024) continue;
      if (blob.size > maxBytes) { sawLargeOutput = true; continue; }
      if (!await isValidSquareBlob(blob)) continue;
      return blobToDataUrl(blob);
    }
  }
  if (sawLargeOutput) {
    throw new Error("A imagem é muito detalhada. Escolha outra ou aumente o zoom para caber no limite.");
  }
  throw new Error("Não foi possível gerar uma imagem quadrada válida. Tente outro arquivo.");
}

function encodeWebp(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error("Não foi possível otimizar a imagem.")),
      "image/webp",
      quality,
    );
  });
}

async function compressAttachmentImage(file: File, maxBytes: number, maxDimension: number) {
  validateCropFile(file);
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  let scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  try {
    for (let resize = 0; resize < 5; resize++) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Este navegador não consegue processar a imagem.");
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of AVATAR_QUALITY_STEPS) {
        const blob = await encodeWebp(canvas, quality);
        if (blob.size <= maxBytes) return blob;
      }
      scale *= 0.72;
    }
    throw new Error("A imagem ainda está grande demais. Escolha uma versão menor.");
  } finally {
    bitmap.close();
  }
}

export async function prepareAttachment(file: File): Promise<Attachment> {
  const allowed = new Set(["application/pdf", "text/plain"]);
  if (file.type.startsWith("image/")) {
    const blob = await compressAttachmentImage(file, INLINE_IMAGE_LIMIT, 900);
    return {
      dataUrl: await blobToDataUrl(blob),
      name: file.name.slice(0, 120),
      contentType: "image/webp",
      size: blob.size,
    };
  }
  if (!allowed.has(file.type)) throw new Error("Formato não suportado. Use imagem, PDF ou texto.");
  if (file.size > 100 * 1024) throw new Error("Sem Storage, cada arquivo precisa ter até 100 KB.");
  return {
    dataUrl: await blobToDataUrl(file),
    name: file.name.slice(0, 120),
    contentType: file.type,
    size: file.size,
  };
}
