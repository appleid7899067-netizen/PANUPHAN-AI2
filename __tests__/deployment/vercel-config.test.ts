// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

const repoFile = (rel: string) =>
  readFileSync(path.join(repoRoot, rel), "utf8");

interface HeaderRule {
  source: string;
  headers: { key: string; value: string }[];
}

const rules: HeaderRule[] = JSON.parse(repoFile("vercel.json")).headers ?? [];

function headersForPath(path: string) {
  const matched = rules
    .filter((rule) => new RegExp(`^${rule.source}$`).test(path))
    .flatMap((rule) => rule.headers);

  return Object.fromEntries(
    matched.map((header) => [header.key.toLowerCase(), header.value]),
  );
}

describe("Vercel deploy config", () => {
  it("compiles every header source as a pattern", () => {
    expect(rules.length).toBeGreaterThan(0);
    for (const rule of rules) {
      expect(() => new RegExp(`^${rule.source}$`)).not.toThrow();
    }
  });

  it("sends baseline security headers on app pages", () => {
    const headers = headersForPath("/dashboard");

    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBeTruthy();
    expect(
      headers["x-frame-options"] ?? headers["content-security-policy"],
    ).toBeTruthy();
  });

  it("caches hashed bundles and static icons longer than the HTML", () => {
    const maxAge = (path: string) =>
      Number(
        /max-age=(\d+)/.exec(
          headersForPath(path)["cache-control"] ?? "",
        )?.[1] ?? 0,
      );

    expect(maxAge("/assets/manifest-8fdac985.js")).toBeGreaterThanOrEqual(
      86400,
    );
    expect(maxAge("/favicon.svg")).toBeGreaterThanOrEqual(3600);
    expect(maxAge("/android-chrome-512x512.png")).toBeGreaterThanOrEqual(3600);
  });

  it("leaves the HTML itself out of the long-lived cache rules", () => {
    expect(headersForPath("/")["cache-control"]).toBeUndefined();
  });
});

describe("crawlable metadata", () => {
  const robots = repoFile("public/robots.txt");
  const sitemap = repoFile("public/sitemap.xml");

  it("points robots.txt at the sitemap route", () => {
    const declared = /^Sitemap:\s*(\S+)$/m.exec(robots)?.[1];

    expect(declared).toBeTruthy();
    expect(new URL(declared!).pathname).toBe("/sitemap.xml");
  });

  it("lists absolute https URLs on the same host as the sitemap declaration", () => {
    const locations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
      (match) => match[1],
    );
    const declaredHost = new URL(/Sitemap:\s*(\S+)/.exec(robots)![1]).hostname;

    expect(locations.length).toBeGreaterThan(0);
    for (const location of locations) {
      const url = new URL(location);
      expect(url.protocol).toBe("https:");
      expect(url.hostname).toBe(declaredHost);
    }
  });
});
