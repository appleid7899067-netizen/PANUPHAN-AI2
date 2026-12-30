import { describe, expect, it } from "vitest";

import {
  COW_BACKEND_NAME,
  COW_DEFAULT_PORT,
  cowBackendFromPayload,
  isPublicCowHost,
  parseCowConnectionPayload,
} from "./cow-endpoint";

/** Convenience: unwrap a successful parse, failing loudly otherwise. */
function hostOf(payload: ReturnType<typeof parseCowConnectionPayload>): string {
  if (!payload.ok) throw new Error(`parse failed: ${payload.error.code}`);
  return payload.host;
}

describe("isPublicCowHost", () => {
  it("recognises the ranges a Cow host normally lives in", () => {
    for (const host of [
      "localhost",
      "127.0.0.1",
      "::1",
      "10.1.2.3",
      "192.168.1.20",
      "172.16.0.9",
      "172.31.0.1",
      "169.254.1.1",
      "cow.local",
      "fe80::1",
      "fd00::12",
      "[::1]",
    ]) {
      expect(isPublicCowHost(host)).toBe(false);
    }
  });

  it("treats public names and addresses as public", () => {
    expect(isPublicCowHost("cow.example.com")).toBe(true);
    expect(isPublicCowHost("8.8.8.8")).toBe(true);
    // just outside the RFC1918 block
    expect(isPublicCowHost("172.15.0.1")).toBe(true);
    expect(isPublicCowHost("172.32.0.1")).toBe(true);
  });
});

describe("parseCowConnectionPayload — QR deep link", () => {
  it("reads host, port, key and label", () => {
    expect(
      parseCowConnectionPayload(
        "cowagent://connect?host=192.168.1.20&port=8123&key=secret&name=Studio",
      ),
    ).toEqual({
      ok: true,
      host: "http://192.168.1.20:8123",
      apiKey: "secret",
      name: "Studio",
    });
  });

  it("defaults the port when the QR omits it", () => {
    expect(
      hostOf(parseCowConnectionPayload("cowagent://connect?host=cow.local")),
    ).toBe(`http://cow.local:${COW_DEFAULT_PORT}`);
  });

  it("accepts the alternate schemes a host may print, case-insensitively", () => {
    for (const scheme of ["cow://", "panucow://", "COWAGENT://"]) {
      expect(
        parseCowConnectionPayload(`${scheme}connect?host=10.0.0.7`).ok,
      ).toBe(true);
    }
  });

  it("keeps the authority when it is put in the path instead of the query", () => {
    expect(
      hostOf(parseCowConnectionPayload("cowagent://192.168.1.9:8000")),
    ).toBe("http://192.168.1.9:8000");
  });

  it("refuses a foreign scheme instead of guessing", () => {
    expect(parseCowConnectionPayload("ftp://192.168.1.20")).toEqual({
      ok: false,
      error: { code: "invalid-scheme" },
    });
  });
});

describe("parseCowConnectionPayload — JSON payload", () => {
  it("reads every field a host may emit", () => {
    expect(
      parseCowConnectionPayload(
        JSON.stringify({
          host: "192.168.1.20",
          port: 3000,
          apiKey: "abc",
          workspace: "disk-a",
        }),
      ),
    ).toEqual({
      ok: true,
      host: "http://192.168.1.20:3000",
      apiKey: "abc",
      name: "disk-a",
    });
  });

  it("prefers an explicit port over one typed into the host", () => {
    const parsed = parseCowConnectionPayload(
      JSON.stringify({ host: "cow.local:7000", port: 8000 }),
    );
    expect(hostOf(parsed)).toBe("http://cow.local:8000");
  });

  it("reports a malformed port rather than dropping it", () => {
    for (const payload of [
      { host: "10.0.0.1", port: "abc" },
      { host: "10.0.0.1", port: 70000 },
      { host: "10.0.0.1", port: 0 },
    ]) {
      expect(parseCowConnectionPayload(JSON.stringify(payload))).toEqual({
        ok: false,
        error: { code: "invalid-port" },
      });
    }
  });

  it("fails on unparseable JSON", () => {
    expect(parseCowConnectionPayload("{not json")).toEqual({
      ok: false,
      error: { code: "no-host" },
    });
  });
});

describe("parseCowConnectionPayload — typed address", () => {
  it("adds the scheme and default port to a bare LAN address", () => {
    expect(parseCowConnectionPayload("192.168.1.20")).toMatchObject({
      ok: true,
      host: "http://192.168.1.20:8000",
      apiKey: "",
      name: null,
    });
  });

  it("keeps a user-typed port", () => {
    expect(hostOf(parseCowConnectionPayload("10.0.0.5:9000"))).toBe(
      "http://10.0.0.5:9000",
    );
  });

  it("takes the path off a pasted URL", () => {
    expect(
      hostOf(parseCowConnectionPayload("http://cow.local:8000/api/settings")),
    ).toBe("http://cow.local:8000");
  });

  it("wraps an IPv6 literal back into brackets", () => {
    expect(hostOf(parseCowConnectionPayload("[::1]:8000"))).toBe(
      "http://[::1]:8000",
    );
    expect(hostOf(parseCowConnectionPayload("http://[fd00::12]:8000"))).toBe(
      "http://[fd00::12]:8000",
    );
  });

  it("uses https for a public address with no scheme", () => {
    expect(hostOf(parseCowConnectionPayload("cow.example.com"))).toBe(
      "https://cow.example.com",
    );
    expect(hostOf(parseCowConnectionPayload("cow.example.com:8443"))).toBe(
      "https://cow.example.com:8443",
    );
  });

  it("refuses a public address typed as plain http", () => {
    expect(parseCowConnectionPayload("http://cow.example.com")).toEqual({
      ok: false,
      error: { code: "insecure-remote" },
    });
  });

  it("names the broken field when the port is the problem", () => {
    for (const text of ["10.0.0.1:70000", "10.0.0.1:abc", "cow.local:0"]) {
      expect(parseCowConnectionPayload(text)).toEqual({
        ok: false,
        error: { code: "invalid-port" },
      });
    }
  });

  it("tolerates a dangling colon", () => {
    expect(hostOf(parseCowConnectionPayload("cow.local:"))).toBe(
      `http://cow.local:${COW_DEFAULT_PORT}`,
    );
  });

  it("fails on empty input", () => {
    expect(parseCowConnectionPayload("   ")).toEqual({
      ok: false,
      error: { code: "empty" },
    });
  });
});

describe("cowBackendFromPayload", () => {
  it("registers a Cow endpoint as a self-hosted (local-kind) backend", () => {
    const parsed = parseCowConnectionPayload(
      "cowagent://connect?host=192.168.1.20&key=k",
    );
    if (!parsed.ok) throw new Error("expected a successful parse");
    expect(cowBackendFromPayload(parsed)).toEqual({
      name: COW_BACKEND_NAME,
      host: "http://192.168.1.20:8000",
      apiKey: "k",
      kind: "local",
    });
  });

  it("falls back to the default label when the payload name is blank", () => {
    const parsed = parseCowConnectionPayload(
      "cowagent://connect?host=10.0.0.9&name=%20%20",
    );
    if (!parsed.ok) throw new Error("expected a successful parse");
    expect(cowBackendFromPayload(parsed).name).toBe(COW_BACKEND_NAME);
  });
});
