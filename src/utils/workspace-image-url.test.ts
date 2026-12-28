import { describe, expect, it } from "vitest";
import { fileUrlToPath, resolveWorkspaceImageSrc } from "./workspace-image-url";

const BASE_URL = "http://agent.example:8000/api/conversations/abc/workspace/";
const WORKING_DIR = "/workspace/project";

describe("resolveWorkspaceImageSrc", () => {
  it("passes remote and inline sources through untouched", () => {
    const sources = [
      "https://example.com/cat.png",
      "http://example.com/cat.png",
      "data:image/png;base64,iVBORw0KGgo=",
      "blob:https://canvas.example/1234",
    ];
    for (const src of sources) {
      expect(
        resolveWorkspaceImageSrc(src, {
          baseUrl: BASE_URL,
          workingDir: WORKING_DIR,
        }),
      ).toBe(src);
    }
  });

  it("rewrites a workspace-relative path onto the fileserver base", () => {
    expect(
      resolveWorkspaceImageSrc("images/cat.png", {
        baseUrl: BASE_URL,
        workingDir: WORKING_DIR,
      }),
    ).toBe(`${BASE_URL}images/cat.png`);
  });

  it("relativizes an absolute path under the working directory", () => {
    expect(
      resolveWorkspaceImageSrc("/workspace/project/images/cat.png", {
        baseUrl: BASE_URL,
        workingDir: WORKING_DIR,
      }),
    ).toBe(`${BASE_URL}images/cat.png`);
  });

  it("rewrites a file:// URL under the working directory", () => {
    expect(
      resolveWorkspaceImageSrc("file:///workspace/project/images/cat.png", {
        baseUrl: BASE_URL,
        workingDir: WORKING_DIR,
      }),
    ).toBe(`${BASE_URL}images/cat.png`);
  });

  it("strips a leading slash from absolute paths outside the working dir", () => {
    expect(
      resolveWorkspaceImageSrc("/tmp/cat.png", {
        baseUrl: BASE_URL,
        workingDir: WORKING_DIR,
      }),
    ).toBe(`${BASE_URL}tmp/cat.png`);
  });

  it("URL-encodes segments without double-encoding", () => {
    expect(
      resolveWorkspaceImageSrc("my images/cat photo.png", {
        baseUrl: BASE_URL,
        workingDir: WORKING_DIR,
      }),
    ).toBe(`${BASE_URL}my%20images/cat%20photo.png`);
    expect(
      resolveWorkspaceImageSrc("my%20images/cat%20photo.png", {
        baseUrl: BASE_URL,
        workingDir: WORKING_DIR,
      }),
    ).toBe(`${BASE_URL}my%20images/cat%20photo.png`);
  });

  it("returns the bare path when no fileserver base is available", () => {
    expect(
      resolveWorkspaceImageSrc("file:///workspace/project/images/cat.png", {
        baseUrl: null,
        workingDir: WORKING_DIR,
      }),
    ).toBe("/workspace/project/images/cat.png");
    expect(
      resolveWorkspaceImageSrc("images/cat.png", {
        baseUrl: undefined,
        workingDir: WORKING_DIR,
      }),
    ).toBe("images/cat.png");
  });

  it("leaves an empty source alone", () => {
    expect(
      resolveWorkspaceImageSrc("", {
        baseUrl: BASE_URL,
        workingDir: WORKING_DIR,
      }),
    ).toBe("");
  });
});

describe("fileUrlToPath", () => {
  it("extracts the pathname from local file URLs", () => {
    expect(fileUrlToPath("file:///workspace/cat.png")).toBe(
      "/workspace/cat.png",
    );
    expect(fileUrlToPath("file://localhost/workspace/cat.png")).toBe(
      "/workspace/cat.png",
    );
  });

  it("leaves non-local and non-file URLs alone", () => {
    expect(fileUrlToPath("file://server/share/cat.png")).toBe(
      "file://server/share/cat.png",
    );
    expect(fileUrlToPath("images/cat.png")).toBe("images/cat.png");
    expect(fileUrlToPath("https://example.com/cat.png")).toBe(
      "https://example.com/cat.png",
    );
  });
});
