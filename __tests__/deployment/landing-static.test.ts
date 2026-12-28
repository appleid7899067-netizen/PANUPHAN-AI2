import { existsSync, readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";

const rootDir = path.join(__dirname, "../..");
const landingDir = path.join(rootDir, "landing");
const indexHtml = readFileSync(path.join(landingDir, "index.html"), "utf-8");
const packageJson = JSON.parse(
  readFileSync(path.join(rootDir, "package.json"), "utf-8"),
) as { version: string };

const APP_URL = "https://panuphan-ai2.vercel.app";
const GITHUB_URL = "https://github.com/appleid7899067-netizen/PANUPHAN-AI2";

describe("landing/index.html", () => {
  it("is a Thai static page with the screens section and carousel", () => {
    expect(indexHtml).toContain('<html lang="th">');
    expect(indexHtml).toContain("<title>PANUPHAN AI");
    expect(indexHtml).toContain('id="screens"');
    expect(indexHtml).toContain("data-carousel");
    expect(indexHtml).toContain('href="#screens"');
  });

  it("references only image files that are committed under landing/images", () => {
    const refs = [...indexHtml.matchAll(/(?:src|href)="(images\/[^"]+)"/g)].map(
      (match) => match[1],
    );
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) {
      expect(existsSync(path.join(landingDir, ref)), ref).toBe(true);
    }
  });

  it("shows the app version from package.json and no other version", () => {
    const versions = [...indexHtml.matchAll(/\b\d+\.\d+\.\d+\b/g)].map(
      (match) => match[0],
    );
    expect(versions.length).toBeGreaterThan(0);
    for (const version of versions) {
      expect(version).toBe(packageJson.version);
    }
  });

  it("links the app and GitHub buttons to the current deployments", () => {
    const hrefs = [...indexHtml.matchAll(/href="([^"]+)"/g)].map(
      (match) => match[1],
    );
    const appHrefs = hrefs.filter((href) => href.startsWith(APP_URL));
    const githubHrefs = hrefs.filter((href) =>
      href.startsWith("https://github.com/"),
    );
    expect(appHrefs.length).toBeGreaterThan(0);
    expect(githubHrefs.length).toBeGreaterThan(0);
    for (const href of appHrefs) {
      expect(href.replace(/\/$/, "")).toBe(APP_URL);
    }
    for (const href of githubHrefs) {
      expect(href).toBe(GITHUB_URL);
    }
  });

  it("carries no stale marketing counters from the previous v0 page", () => {
    expect(indexHtml).not.toContain("65,238");
    expect(indexHtml).not.toContain("65238");
    expect(indexHtml).not.toContain("1.60.0");
    expect(indexHtml).not.toContain("ออนไลน์ตอนนี้");
  });
});
