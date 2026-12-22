const COMPRESSIBLE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

export function isCompressibleImageFile(file: {
  type?: string;
  name?: string;
}): boolean {
  const mime = (file.type || "").toLowerCase();
  if (COMPRESSIBLE_MIME_TYPES.has(mime)) {
    return true;
  }
  const lowerName = (file.name || "").toLowerCase();
  return (
    lowerName.endsWith(".jpg") ||
    lowerName.endsWith(".jpeg") ||
    lowerName.endsWith(".png") ||
    lowerName.endsWith(".webp")
  );
}

export function computeScaledDimensions(
  width: number,
  height: number,
  maxDimension: number
): { width: number; height: number } {
  if (width <= 0 || height <= 0) {
    return { width: 1, height: 1 };
  }
  const longest = Math.max(width, height);
  if (longest <= maxDimension) {
    return { width: Math.round(width), height: Math.round(height) };
  }
  const ratio = maxDimension / longest;
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Не удалось прочитать изображение"));
    };
    img.src = url;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

export async function compressImageFileToLimit(
  file: File,
  maxBytes: number
): Promise<{ file: File; compressed: boolean }> {
  if (
    file.size <= maxBytes ||
    !isCompressibleImageFile(file) ||
    typeof document === "undefined"
  ) {
    return { file, compressed: false };
  }

  const img = await loadImageFromFile(file);
  const attempts: Array<{ maxDim: number; quality: number }> = [
    { maxDim: 2400, quality: 0.85 },
    { maxDim: 2000, quality: 0.78 },
    { maxDim: 1600, quality: 0.72 },
    { maxDim: 1280, quality: 0.65 },
  ];

  const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
  const outputName = `${baseName}.jpg`;

  for (const attempt of attempts) {
    const { width, height } = computeScaledDimensions(
      img.naturalWidth || img.width,
      img.naturalHeight || img.height,
      attempt.maxDim
    );
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) break;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await canvasToBlob(canvas, "image/jpeg", attempt.quality);
    if (blob && blob.size <= maxBytes) {
      return {
        file: new File([blob], outputName, { type: "image/jpeg" }),
        compressed: true,
      };
    }
  }

  return { file, compressed: false };
}
