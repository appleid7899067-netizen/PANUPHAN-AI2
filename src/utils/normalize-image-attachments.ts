/**
 * Make attached images sendable before they reach size validation.
 *
 * Phone photos routinely exceed the 3MB attachment limit and embed as
 * multi-megabyte base64 payloads, so oversized images are downscaled
 * (long edge capped) and re-encoded as JPEG. Images the browser cannot
 * decode at all (e.g. HEIC in Chrome) cannot be embedded readably, so
 * they are reported for upload-as-file instead — the bytes still reach
 * the workspace, where the agent can open them with its tools.
 *
 * Animated GIFs and SVGs are left untouched: redrawing them would drop
 * animation/vector fidelity, and they embed as-is. When decoding is
 * unavailable entirely (very old browser, test environment), originals
 * pass through unchanged rather than being marked as files.
 */

export interface NormalizedImageAttachments {
  files: File[];
  /** Names of returned files to mark as upload-as-file (see above). */
  uploadAsFileNames: string[];
}

const MAX_IMAGE_EDGE_PX = 2048;
const REENCODE_SIZE_THRESHOLD_BYTES = 2 * 1024 * 1024;
const ENCODE_ATTEMPTS = [
  { maxEdgePx: 2048, quality: 0.85 },
  { maxEdgePx: 1536, quality: 0.72 },
] as const;
const PASSTHROUGH_TYPES = new Set(["image/gif", "image/svg+xml"]);
const MUST_CONVERT_TYPES = new Set(["image/heic", "image/heif"]);

interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  close?: () => void;
}

async function decodeWithBitmap(file: File): Promise<DecodedImage> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    bitmap = await createImageBitmap(file);
  }
  return {
    source: bitmap,
    width: bitmap.width,
    height: bitmap.height,
    close:
      typeof bitmap.close === "function" ? () => bitmap.close() : undefined,
  };
}

/**
 * Second decode tier for formats createImageBitmap refuses but <img> can
 * render (notably HEIC in Safari). Bounded by a timeout so a pathological
 * file cannot hang attachment.
 */
async function decodeWithImageElement(file: File): Promise<DecodedImage> {
  if (
    typeof URL.createObjectURL !== "function" ||
    typeof Image === "undefined"
  ) {
    throw new Error("Image element decoding unavailable");
  }
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      const timer = setTimeout(
        () => reject(new Error("Image decode timed out")),
        10_000,
      );
      element.onload = () => {
        clearTimeout(timer);
        resolve(element);
      };
      element.onerror = () => {
        clearTimeout(timer);
        reject(new Error("Image decode failed"));
      };
      element.src = url;
    });
    return {
      source: image,
      width: image.naturalWidth || image.width,
      height: image.naturalHeight || image.height,
    };
  } finally {
    URL.revokeObjectURL?.(url);
  }
}

async function encodeResized(
  decoded: DecodedImage,
  maxEdgePx: number,
  quality: number,
): Promise<Blob | null> {
  const longestEdge = Math.max(decoded.width, decoded.height);
  const scale = Math.min(1, maxEdgePx / longestEdge);
  const width = Math.max(1, Math.round(decoded.width * scale));
  const height = Math.max(1, Math.round(decoded.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return null;

  // JPEG has no alpha channel; flatten transparency onto white.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.drawImage(decoded.source, 0, 0, width, height);

  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/jpeg", quality);
  });
}

function jpegFileName(name: string): string {
  const stem = name.replace(/\.[^.]+$/, "");
  return `${stem || "image"}.jpg`;
}

async function normalizeImage(
  file: File,
): Promise<{ file: File; uploadAsFile: boolean }> {
  const type = file.type.toLowerCase();
  if (PASSTHROUGH_TYPES.has(type) || !type.startsWith("image/")) {
    return { file, uploadAsFile: false };
  }
  if (typeof createImageBitmap !== "function") {
    return { file, uploadAsFile: false };
  }

  let decoded: DecodedImage;
  try {
    decoded = await decodeWithBitmap(file);
  } catch {
    try {
      decoded = await decodeWithImageElement(file);
    } catch {
      // No decoder in this browser can read the image (e.g. HEIC in
      // Chrome): embedding would hand the runtime unreadable bytes, so
      // deliver the file to the workspace instead.
      return { file, uploadAsFile: true };
    }
  }

  try {
    const mustConvert = MUST_CONVERT_TYPES.has(type);
    const longestEdge = Math.max(decoded.width, decoded.height);
    const needsReencode =
      mustConvert ||
      longestEdge > MAX_IMAGE_EDGE_PX ||
      file.size > REENCODE_SIZE_THRESHOLD_BYTES;
    if (!needsReencode) {
      return { file, uploadAsFile: false };
    }

    let bestBlob: Blob | null = null;
    for (const attempt of ENCODE_ATTEMPTS) {
      const blob = await encodeResized(
        decoded,
        attempt.maxEdgePx,
        attempt.quality,
      );
      if (!blob) continue;
      if (!bestBlob || blob.size < bestBlob.size) bestBlob = blob;
      if (blob.size <= REENCODE_SIZE_THRESHOLD_BYTES) break;
    }

    if (!bestBlob || (!mustConvert && bestBlob.size >= file.size)) {
      return { file, uploadAsFile: false };
    }

    return {
      file: new File([bestBlob], jpegFileName(file.name), {
        type: "image/jpeg",
        lastModified: file.lastModified,
      }),
      uploadAsFile: false,
    };
  } finally {
    decoded.close?.();
  }
}

export async function normalizeImageAttachments(
  images: File[],
): Promise<NormalizedImageAttachments> {
  const results = await Promise.all(
    images.map((image) =>
      normalizeImage(image).catch(() => ({
        file: image,
        uploadAsFile: false,
      })),
    ),
  );
  return {
    files: results.map((result) => result.file),
    uploadAsFileNames: results
      .filter((result) => result.uploadAsFile)
      .map((result) => result.file.name),
  };
}
