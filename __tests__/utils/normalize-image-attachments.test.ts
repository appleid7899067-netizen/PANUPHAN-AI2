import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { normalizeImageAttachments } from "#/utils/normalize-image-attachments";

const createImageBitmapMock = vi.fn();
const canvases: HTMLCanvasElement[] = [];
let encodedSize = 400 * 1024;

const originalGetContext = HTMLCanvasElement.prototype.getContext;
const originalToBlob = HTMLCanvasElement.prototype.toBlob;

function fileWithSize(name: string, type: string, size: number): File {
  return new File([new Uint8Array(size)], name, { type });
}

function fakeBitmap(width: number, height: number) {
  return { width, height, close: vi.fn() };
}

beforeEach(() => {
  vi.clearAllMocks();
  canvases.length = 0;
  encodedSize = 400 * 1024;
  vi.stubGlobal("createImageBitmap", createImageBitmapMock);
  HTMLCanvasElement.prototype.getContext = vi.fn(function (
    this: HTMLCanvasElement,
  ) {
    canvases.push(this);
    return {
      fillStyle: "",
      fillRect: vi.fn(),
      drawImage: vi.fn(),
    };
  }) as never;
  HTMLCanvasElement.prototype.toBlob = function (callback: BlobCallback) {
    callback(new Blob([new Uint8Array(encodedSize)], { type: "image/jpeg" }));
  } as never;
});

afterEach(() => {
  vi.unstubAllGlobals();
  HTMLCanvasElement.prototype.getContext = originalGetContext;
  HTMLCanvasElement.prototype.toBlob = originalToBlob;
});

function stubImageElement(loads: boolean, width = 4000, height = 3000) {
  class FakeImage {
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    naturalWidth = width;
    naturalHeight = height;
    width = width;
    height = height;
    set src(_value: string) {
      queueMicrotask(() => {
        if (loads) {
          this.onload?.();
        } else {
          this.onerror?.();
        }
      });
    }
  }
  vi.stubGlobal("Image", FakeImage);
  vi.stubGlobal("URL", {
    ...URL,
    createObjectURL: vi.fn(() => "blob:fake"),
    revokeObjectURL: vi.fn(),
  });
}

describe("normalizeImageAttachments", () => {
  it("passes small images through untouched", async () => {
    createImageBitmapMock.mockResolvedValue(fakeBitmap(800, 600));
    const image = fileWithSize("shot.png", "image/png", 500 * 1024);

    const { files, uploadAsFileNames } = await normalizeImageAttachments([
      image,
    ]);

    expect(files).toEqual([image]);
    expect(files[0]).toBe(image);
    expect(uploadAsFileNames).toEqual([]);
  });

  it("downscales and re-encodes oversized photos as JPEG", async () => {
    createImageBitmapMock.mockResolvedValue(fakeBitmap(4000, 3000));
    const photo = fileWithSize("photo.png", "image/png", 5 * 1024 * 1024);

    const { files, uploadAsFileNames } = await normalizeImageAttachments([
      photo,
    ]);

    expect(files).toHaveLength(1);
    expect(files[0]).not.toBe(photo);
    expect(files[0].name).toBe("photo.jpg");
    expect(files[0].type).toBe("image/jpeg");
    expect(files[0].size).toBe(encodedSize);
    expect(canvases[0].width).toBe(2048);
    expect(canvases[0].height).toBe(1536);
    expect(uploadAsFileNames).toEqual([]);
  });

  it("re-encodes by size even when dimensions are within bounds", async () => {
    createImageBitmapMock.mockResolvedValue(fakeBitmap(1000, 800));
    const photo = fileWithSize("photo.jpg", "image/jpeg", 3 * 1024 * 1024);

    const { files } = await normalizeImageAttachments([photo]);

    expect(files[0]).not.toBe(photo);
    expect(files[0].size).toBe(encodedSize);
    expect(canvases[0].width).toBe(1000);
  });

  it("keeps the original when re-encoding would not shrink it", async () => {
    createImageBitmapMock.mockResolvedValue(fakeBitmap(3000, 2000));
    encodedSize = 2 * 1024 * 1024;
    const photo = fileWithSize("photo.png", "image/png", 1024 * 1024);

    const { files, uploadAsFileNames } = await normalizeImageAttachments([
      photo,
    ]);

    expect(files[0]).toBe(photo);
    expect(uploadAsFileNames).toEqual([]);
  });

  it("marks browser-undecodable images (e.g. HEIC) as upload-as-file", async () => {
    createImageBitmapMock.mockRejectedValue(new Error("unsupported format"));
    stubImageElement(false);
    const heic = fileWithSize("photo.heic", "image/heic", 4 * 1024 * 1024);

    const { files, uploadAsFileNames } = await normalizeImageAttachments([
      heic,
    ]);

    expect(files).toEqual([heic]);
    expect(uploadAsFileNames).toEqual(["photo.heic"]);
  });

  it("passes animated GIFs and SVGs through without decoding", async () => {
    const gif = fileWithSize("anim.gif", "image/gif", 5 * 1024 * 1024);
    const svg = fileWithSize("icon.svg", "image/svg+xml", 5 * 1024 * 1024);

    const { files, uploadAsFileNames } = await normalizeImageAttachments([
      gif,
      svg,
    ]);

    expect(files).toEqual([gif, svg]);
    expect(uploadAsFileNames).toEqual([]);
    expect(createImageBitmapMock).not.toHaveBeenCalled();
  });

  it("passes originals through when no decoder is available", async () => {
    vi.stubGlobal("createImageBitmap", undefined);
    const photo = fileWithSize("photo.png", "image/png", 5 * 1024 * 1024);

    const { files, uploadAsFileNames } = await normalizeImageAttachments([
      photo,
    ]);

    expect(files).toEqual([photo]);
    expect(uploadAsFileNames).toEqual([]);
  });

  it("normalizes a mixed batch independently", async () => {
    createImageBitmapMock
      .mockResolvedValueOnce(fakeBitmap(800, 600))
      .mockRejectedValueOnce(new Error("unsupported format"));
    stubImageElement(false);
    const small = fileWithSize("a.png", "image/png", 100 * 1024);
    const heic = fileWithSize("b.heic", "image/heic", 1024 * 1024);
    const gif = fileWithSize("c.gif", "image/gif", 1024 * 1024);

    const { files, uploadAsFileNames } = await normalizeImageAttachments([
      small,
      heic,
      gif,
    ]);

    expect(files).toEqual([small, heic, gif]);
    expect(uploadAsFileNames).toEqual(["b.heic"]);
  });

  it("falls back to <img> decoding when createImageBitmap rejects (Safari HEIC)", async () => {
    createImageBitmapMock.mockRejectedValue(new Error("unsupported format"));
    stubImageElement(true);
    const heic = fileWithSize("photo.heic", "image/heic", 5 * 1024 * 1024);

    const { files, uploadAsFileNames } = await normalizeImageAttachments([
      heic,
    ]);

    expect(files[0].name).toBe("photo.jpg");
    expect(files[0].type).toBe("image/jpeg");
    expect(canvases[0].width).toBe(2048);
    expect(uploadAsFileNames).toEqual([]);
  });
});
