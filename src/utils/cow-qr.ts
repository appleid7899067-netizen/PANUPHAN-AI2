/**
 * QR reading for the Cow connection channel.
 *
 * Android's WebView does **not** ship the Shape Detection API — `BarcodeDetector`
 * exists in Chrome but not inside the Capacitor WebView — so relying on it alone
 * left the scan button permanently dead. The decoder therefore has two sources,
 * tried in this order:
 *
 *  1. the platform `BarcodeDetector` (fast, native, zero bytes) where present;
 *  2. the bundled pure-JS decoder (`jsqr`, ~40 KB) everywhere else.
 *
 * Everything still degrades to "no scanner on this device" instead of throwing:
 * the manual address field is always available, so a phone without a camera can
 * still connect.
 */
import jsQR from "jsqr";

type BoundingBox = { x: number; y: number; width: number; height: number };

interface DetectedBarcode {
  rawValue: string;
  boundingBox: BoundingBox;
  format?: string;
}

interface BarcodeDetectorLike {
  detect: (source: CanvasImageSource) => Promise<DetectedBarcode[]>;
}

type BarcodeDetectorCtor = new (options?: {
  formats?: string[];
}) => BarcodeDetectorLike;

declare global {
  var BarcodeDetector: BarcodeDetectorCtor | undefined;
}

function getDetectorCtor(): BarcodeDetectorCtor | null {
  if (typeof window === "undefined") return null;
  const candidate = window.BarcodeDetector;
  return typeof candidate === "function" ? candidate : null;
}

/** Whether a live camera scan is possible on this device at all. */
export function isQrScanSupported(): boolean {
  return (
    typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia
  );
}

/** Reused scratch canvas so a 30 fps scan loop does not allocate per frame. */
let scratch: {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} | null = null;

function getScratch(
  width: number,
  height: number,
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === "undefined") return null;
  if (!scratch) {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    scratch = { canvas, ctx };
  }
  if (scratch.canvas.width !== width) scratch.canvas.width = width;
  if (scratch.canvas.height !== height) scratch.canvas.height = height;
  return scratch;
}

/**
 * Decode one frame with the bundled JS decoder.
 *
 * The frame is drawn into a canvas and read back as raw RGBA — jsQR wants the
 * pixel buffer, not the element. `size` is the longest edge the frame is scaled
 * to: a 1080p camera frame is both slow to read back and no easier to decode
 * than a 640 px one, because QR modules stay well above a pixel at that size.
 */
function decodeWithJsQr(
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  size = 640,
): string | null {
  if (!sourceWidth || !sourceHeight) return null;
  const scale = Math.min(1, size / Math.max(sourceWidth, sourceHeight));
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));

  const target = getScratch(width, height);
  if (!target) return null;

  target.ctx.drawImage(source, 0, 0, width, height);
  let image: ImageData;
  try {
    image = target.ctx.getImageData(0, 0, width, height);
  } catch {
    return null;
  }

  const result = jsQR(image.data, width, height, {
    inversionAttempts: "attemptBoth",
  });
  const value = result?.data?.trim();
  return value ? value : null;
}

/**
 * Scan a single frame out of a video element. Returns the first QR payload, or
 * null when the frame holds nothing readable yet (the caller keeps polling).
 */
export async function readQrFromVideo(
  video: HTMLVideoElement,
): Promise<string | null> {
  if (video.readyState < 2) return null;

  const Detector = getDetectorCtor();
  if (Detector) {
    try {
      const detector = new Detector({ formats: ["qr_code"] });
      const results = await detector.detect(video);
      for (const match of results) {
        const value = match.rawValue?.trim();
        if (value) return value;
      }
      // A native detector that found nothing is authoritative for this frame;
      // running the JS decoder too would only burn battery.
      return null;
    } catch {
      // Fall through: a detector that throws (no Play Services code scanner
      // module, for instance) must not take the scan loop down.
    }
  }

  return decodeWithJsQr(video, video.videoWidth, video.videoHeight);
}

/**
 * Read a QR code from a still image, used when the camera is unavailable or
 * the user prefers to screenshot the code the Cow host shows.
 */
export async function readQrFromImageFile(file: File): Promise<string | null> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await loadImage(objectUrl);

    const Detector = getDetectorCtor();
    if (Detector) {
      try {
        const detector = new Detector({ formats: ["qr_code"] });
        const results = await detector.detect(image);
        for (const match of results) {
          const value = match.rawValue?.trim();
          if (value) return value;
        }
      } catch {
        // Fall through to the bundled decoder.
      }
    }

    // A screenshot is often much larger than the QR needs; allow a bigger
    // budget than the video path because a still image only decodes once.
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    return (
      decodeWithJsQr(image, width, height, 1024) ??
      decodeWithJsQr(image, width, height, 640)
    );
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("image-decode-failed"));
    image.src = src;
  });
}

/**
 * Ask the browser for the back camera and stream it into `video`.
 *
 * The facing constraint is best-effort: many phones expose only a default
 * camera to the WebView, so `environment` is requested without `exact` and the
 * scan simply works whichever camera arrives.
 */
export async function startQrCamera(
  video: HTMLVideoElement,
): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("camera-unsupported");
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    video: {
      facingMode: "environment",
      width: { ideal: 1280 },
      height: { ideal: 720 },
    },
    audio: false,
  });
  const videoElement = video;
  videoElement.srcObject = stream;
  await videoElement.play();
  return stream;
}

export function stopQrCamera(
  video: HTMLVideoElement | null,
  stream: MediaStream | null,
): void {
  stream?.getTracks().forEach((track) => track.stop());
  const videoElement = video;
  if (videoElement) videoElement.srcObject = null;
}
