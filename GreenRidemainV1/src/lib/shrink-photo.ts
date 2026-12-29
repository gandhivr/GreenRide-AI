/** Phone photos are made smaller before upload; the server keeps documents at 1600 px anyway. */
const MAX_SIDE = 2000;
const MAX_BYTES = 700 * 1024;
const JPEG_QUALITY = 0.88;
const TIME_LIMIT_MS = 8000;

export function needsShrinking(bytes: number, width: number, height: number): boolean {
  if (!width || !height) return false;
  return bytes > MAX_BYTES || Math.max(width, height) > MAX_SIDE;
}

/** Longest side at most 2000 px, same shape, never enlarged. */
export function shrunkSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** The server checks that name, type and content agree. */
export function jpgName(name: string): string {
  return `${name.replace(/\.[^.]*$/, "") || "photo"}.jpg`;
}

/**
 * Returns a smaller JPEG of a large photo, or the same file when that is not needed or not
 * possible. Never throws: the server then gives its own message.
 */
export async function shrinkPhoto(file: File): Promise<File> {
  if (typeof document === "undefined" || !file.type.startsWith("image/")) return file;

  let url = "";
  let img: HTMLImageElement | undefined;
  let canvas: HTMLCanvasElement | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  // An img element, not createImageBitmap: a 50 megapixel bitmap can crash the Android WebView.
  // It also turns sideways photos upright.
  const shrink = async (): Promise<File> => {
    const image = document.createElement("img");
    img = image;
    url = URL.createObjectURL(file);
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("The photo could not be read"));
      image.src = url;
    });
    if (!needsShrinking(file.size, image.naturalWidth, image.naturalHeight)) return file;

    const { width, height } = shrunkSize(image.naturalWidth, image.naturalHeight);
    const target = document.createElement("canvas");
    canvas = target;
    target.width = width;
    target.height = height;
    const context = target.getContext("2d");
    if (!context) return file;
    context.fillStyle = "#fff"; // PNG and WebP can be transparent, JPEG cannot
    context.fillRect(0, 0, width, height);
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) =>
      target.toBlob(resolve, "image/jpeg", JPEG_QUALITY),
    );
    if (!blob || blob.type !== "image/jpeg" || blob.size >= file.size) return file;
    return new File([blob], jpgName(file.name), { type: "image/jpeg" });
  };

  try {
    const tooSlow = new Promise<File>((resolve) => {
      timer = setTimeout(() => resolve(file), TIME_LIMIT_MS);
    });
    return await Promise.race([shrink(), tooSlow]);
  } catch {
    return file;
  } finally {
    clearTimeout(timer);
    if (img) {
      img.onload = null;
      img.onerror = null;
      img.removeAttribute("src");
    }
    if (url) URL.revokeObjectURL(url);
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}
