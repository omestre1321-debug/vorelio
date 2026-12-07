import type { Attachment } from "../types/models";

const INLINE_IMAGE_LIMIT = 120 * 1024;
const AVATAR_SIZE = 256;
const AVATAR_QUALITY_STEPS = [0.85, 0.8, 0.75, 0.7, 0.65, 0.6] as const;

export interface ImageCrop {
  x: number;
  y: number;
  zoom: number;
}

const DEFAULT_CROP: ImageCrop = { x: 0, y: 0, zoom: 1 };

function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Não foi possível ler o arquivo."));
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve(reader.result)
        : reject(new Error("Formato de arquivo inválido."));
    reader.readAsDataURL(blob);
  });
}

function validateImage(file: File) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
    throw new Error("Use uma imagem PNG, JPEG ou WebP.");
  }
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function encodeWebp(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new Error("Não foi possível otimizar a imagem.")),
      "image/webp",
      quality,
    );
  });
}

async function createSquareCrop(file: File, crop: ImageCrop) {
  validateImage(file);
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(
      "Não foi possível abrir essa imagem. Tente um PNG, JPEG ou WebP diferente.",
    );
  }
  try {
    const shortSide = Math.min(bitmap.width, bitmap.height);
    if (shortSide < AVATAR_SIZE) {
      throw new Error(
        "A imagem precisa ter pelo menos 256 × 256 px para manter a nitidez.",
      );
    }
    const zoom = clamp(crop.zoom, 1, 3);
    const side = shortSide / zoom;
    const maxX = Math.max(0, (bitmap.width - side) / 2);
    const maxY = Math.max(0, (bitmap.height - side) / 2);
    const sx = clamp(
      (bitmap.width - side) / 2 + clamp(crop.x, -1, 1) * maxX,
      0,
      bitmap.width - side,
    );
    const sy = clamp(
      (bitmap.height - side) / 2 + clamp(crop.y, -1, 1) * maxY,
      0,
      bitmap.height - side,
    );
    const output = document.createElement("canvas");
    output.width = AVATAR_SIZE;
    output.height = AVATAR_SIZE;
    const context = output.getContext("2d", { alpha: false });
    if (!context)
      throw new Error("Este navegador não consegue processar a imagem.");
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    if (side > AVATAR_SIZE * 2) {
      const intermediate = document.createElement("canvas");
      intermediate.width = AVATAR_SIZE * 2;
      intermediate.height = AVATAR_SIZE * 2;
      const intermediateContext = intermediate.getContext("2d", {
        alpha: false,
      });
      if (!intermediateContext)
        throw new Error("Este navegador não consegue processar a imagem.");
      intermediateContext.imageSmoothingEnabled = true;
      intermediateContext.imageSmoothingQuality = "high";
      intermediateContext.drawImage(
        bitmap,
        sx,
        sy,
        side,
        side,
        0,
        0,
        intermediate.width,
        intermediate.height,
      );
      context.drawImage(
        intermediate,
        0,
        0,
        intermediate.width,
        intermediate.height,
        0,
        0,
        AVATAR_SIZE,
        AVATAR_SIZE,
      );
      intermediate.width = 0;
      intermediate.height = 0;
    } else {
      context.drawImage(
        bitmap,
        sx,
        sy,
        side,
        side,
        0,
        0,
        AVATAR_SIZE,
        AVATAR_SIZE,
      );
    }
    return output;
  } finally {
    bitmap.close();
  }
}

export async function renderAvatarCropPreview(file: File, crop: ImageCrop) {
  const canvas = await createSquareCrop(file, crop);
  try {
    return canvas.toDataURL("image/webp", 0.85);
  } catch {
    throw new Error("Não foi possível gerar a prévia da imagem.");
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

async function prepareSquareImage(
  file: File,
  maxBytes: number,
  crop: ImageCrop,
) {
  const canvas = await createSquareCrop(file, crop);
  try {
    for (const quality of AVATAR_QUALITY_STEPS) {
      const blob = await encodeWebp(canvas, quality);
      if (blob.size <= maxBytes) return blob;
    }
    throw new Error(
      `A imagem ainda passa de ${Math.round(maxBytes / 1024)} KB com qualidade 0,6. Escolha outra imagem.`,
    );
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

async function compressAttachmentImage(
  file: File,
  maxBytes: number,
  maxDimension: number,
) {
  validateImage(file);
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });
  let scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  try {
    for (let resize = 0; resize < 5; resize++) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d");
      if (!context)
        throw new Error("Este navegador não consegue processar a imagem.");
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of AVATAR_QUALITY_STEPS) {
        const blob = await encodeWebp(canvas, quality);
        if (blob.size <= maxBytes) {
          bitmap.close();
          return blob;
        }
      }
      scale *= 0.72;
    }
    throw new Error(
      "A imagem ainda está grande demais. Escolha uma versão menor.",
    );
  } finally {
    bitmap.close();
  }
}

export async function prepareAvatar(
  file: File,
  crop: ImageCrop = DEFAULT_CROP,
) {
  const blob = await prepareSquareImage(file, 90 * 1024, crop);
  return blobToDataUrl(blob);
}

export async function prepareServerIcon(
  file: File,
  crop: ImageCrop = DEFAULT_CROP,
) {
  const blob = await prepareSquareImage(file, 120 * 1024, crop);
  return blobToDataUrl(blob);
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
  if (!allowed.has(file.type))
    throw new Error("Formato não suportado. Use imagem, PDF ou texto.");
  if (file.size > 100 * 1024)
    throw new Error("Sem Storage, cada arquivo precisa ter até 100 KB.");
  return {
    dataUrl: await blobToDataUrl(file),
    name: file.name.slice(0, 120),
    contentType: file.type,
    size: file.size,
  };
}
