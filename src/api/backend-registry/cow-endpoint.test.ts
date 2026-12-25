import { afterEach, describe, expect, it, vi } from "vitest";

import {
  COW_BACKEND_NAME,
  COW_DEFAULT_PORT,
  CowConnectError,
  cowBackendFromPairing,
  cowBackendFromPayload,
  discoverCowInstance,
  isCowPairing,
  isPublicCowHost,
  pairCowTarget,
  parseCowConnectionPayload,
} from "./cow-endpoint";

/** Convenience: unwrap a successful parse, failing loudly otherwise. */
function hostOf(payload: ReturnType<typeof parseCowConnectionPayload>): string {
  if (!payload.ok) throw new Error(`parse failed: ${payload.error.code}`);
  if (isCowPairing(payload))
    throw new Error("expected an endpoint, got a pairing offer");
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
    if (!parsed.ok || isCowPairing(parsed))
      throw new Error("expected a successful parse");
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
    if (!parsed.ok || isCowPairing(parsed))
      throw new Error("expected a successful parse");
    expect(cowBackendFromPayload(parsed).name).toBe(COW_BACKEND_NAME);
  });
});

describe("parseCowConnectionPayload — pairing link", () => {
  // The exact link a hosted Cow console prints as its QR code.
  const HOSTED =
    "cowagent://pair?v=1&c=Uvflv5LH3KwgRgAL0IkT1MS7sMWTISXK&u=https%3A%2F%2Fpqc7ebng18.cowagent.app";

  it("reads the code and the address out of a host's QR link", () => {
    expect(parseCowConnectionPayload(HOSTED)).toEqual({
      ok: true,
      pairing: {
        code: "Uvflv5LH3KwgRgAL0IkT1MS7sMWTISXK",
        urls: ["https://pqc7ebng18.cowagent.app"],
      },
    });
  });

  it("keeps every address a host prints, in the order it printed them", () => {
    const payload = parseCowConnectionPayload(
      `cowagent://pair?v=1&c=abc&u=http%3A%2F%2F192.168.1.20%3A8080&u=https%3A%2F%2Fcow.example.com`,
    );
    expect(isCowPairing(payload) && payload.pairing.urls).toEqual([
      "http://192.168.1.20:8080",
      "https://cow.example.com",
    ]);
  });

  it("drops a public address that is not encrypted", () => {
    // The code and the token it buys must not cross the internet in the clear.
    const payload = parseCowConnectionPayload(
      "cowagent://pair?v=1&c=abc&u=http%3A%2F%2Fcow.example.com",
    );
    expect(payload).toEqual({ ok: false, error: { code: "no-host" } });
  });

  it("refuses a link with no code, naming what is missing", () => {
    expect(
      parseCowConnectionPayload(
        "cowagent://pair?v=1&u=https%3A%2F%2Fcow.example.com",
      ),
    ).toEqual({ ok: false, error: { code: "no-code" } });
  });

  it("leaves a non-pairing deep link to the endpoint parser", () => {
    expect(
      hostOf(parseCowConnectionPayload("cowagent://connect?host=10.0.0.7")),
    ).toBe("http://10.0.0.7:8000");
  });
});

describe("cowBackendFromPairing", () => {
  it("stores the device token as a bearer credential", () => {
    expect(
      cowBackendFromPairing({
        host: "https://pqc7ebng18.cowagent.app",
        token: "cowd.abc",
        name: "Studio",
        instanceId: "ins-1",
        version: "2.4.0",
      }),
    ).toEqual({
      name: "Studio",
      host: "https://pqc7ebng18.cowagent.app",
      apiKey: "cowd.abc",
      kind: "local",
      authScheme: "bearer",
    });
  });

  it("prefers a typed display name, and falls back to the default label", () => {
    const pairing = {
      host: "http://192.168.1.20:8080",
      token: "cowd.abc",
      name: "",
      instanceId: "",
      version: "",
    };
    expect(cowBackendFromPairing(pairing, "  ").name).toBe(COW_BACKEND_NAME);
    expect(cowBackendFromPairing(pairing, "Home").name).toBe("Home");
  });
});

// --- pairing over the wire ------------------------------------------------

function jsonResponse(status: number, body: unknown): Response {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => body,
  } as unknown as Response;
}

const DISCOVERY = {
  type: "instance",
  protocol: 1,
  id: "ins-pqc7ebng18",
  version: "2.4.0",
  auth: { required: true, methods: ["pairing"] },
};

const PAIRED = {
  status: "success",
  token: "cowd.deadbeef",
  device: { name: "PANUPHAN AI", platform: "web" },
  instance: {
    id: "ins-pqc7ebng18",
    name: "Studio Mac",
    version: "2.4.0",
    managed: false,
  },
};

interface StubbedCall {
  url: string;
  init: RequestInit;
}

/**
 * A stand-in for one Cow console: answers discovery and pairing, and records
 * the requests so a test can tell what was sent where.
 */
function stubCowHost(
  routes: Record<string, (init: RequestInit) => Response>,
): StubbedCall[] {
  const calls: StubbedCall[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = String(input);
      calls.push({ url, init });
      const handler = routes[new URL(url).pathname];
      return handler
        ? handler(init)
        : jsonResponse(404, { error: "not found" });
    }),
  );
  return calls;
}

function pairCalls(calls: StubbedCall[]): StubbedCall[] {
  return calls.filter((call) => call.url.endsWith("/auth/pair"));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("discoverCowInstance", () => {
  it("recognises a Cow host and reads what it needs", async () => {
    stubCowHost({
      "/.well-known/cowagent": () => jsonResponse(200, DISCOVERY),
    });
    await expect(
      discoverCowInstance("https://cow.example.com"),
    ).resolves.toEqual({
      id: "ins-pqc7ebng18",
      version: "2.4.0",
      auth: { required: true, methods: ["pairing"] },
    });
  });

  it("calls a stranger by its name: something answers, it is not Cow", async () => {
    stubCowHost({
      "/.well-known/cowagent": () => jsonResponse(200, { hello: "world" }),
    });
    await expect(
      discoverCowInstance("https://cow.example.com"),
    ).rejects.toMatchObject({
      reason: "not_cowagent",
    });
  });

  it("tells a Cow too old to pair from an address that is not Cow at all", async () => {
    stubCowHost({
      "/auth/check": () => jsonResponse(200, { auth_required: true }),
    });
    await expect(
      discoverCowInstance("https://cow.example.com"),
    ).rejects.toMatchObject({
      reason: "outdated",
    });
  });

  it("reports a sign-in gateway instead of blaming the address", async () => {
    stubCowHost({ "/.well-known/cowagent": () => jsonResponse(401, {}) });
    await expect(
      discoverCowInstance("https://cow.example.com"),
    ).rejects.toMatchObject({
      reason: "login",
    });
  });

  it("reports an address that never answered as unreachable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    await expect(
      discoverCowInstance("http://192.168.1.20:8080"),
    ).rejects.toMatchObject({
      reason: "unreachable",
    });
  });
});

describe("pairCowTarget", () => {
  it("trades the code for a device token at the address that answered", async () => {
    const calls = stubCowHost({
      "/.well-known/cowagent": () => jsonResponse(200, DISCOVERY),
      "/auth/pair": () => jsonResponse(200, PAIRED),
    });

    await expect(
      pairCowTarget({
        code: "Uvflv5LH3KwgRgAL0IkT1MS7sMWTISXK",
        urls: ["https://pqc7ebng18.cowagent.app"],
      }),
    ).resolves.toEqual({
      host: "https://pqc7ebng18.cowagent.app",
      token: "cowd.deadbeef",
      name: "Studio Mac",
      instanceId: "ins-pqc7ebng18",
      version: "2.4.0",
    });

    const [pairCall] = pairCalls(calls);
    expect(pairCall?.init.method).toBe("POST");
    // The code rides in the body, never in the URL a log would keep.
    expect(pairCall?.url).not.toContain("Uvflv5LH3KwgRgAL0IkT1MS7sMWTISXK");
    expect(JSON.parse(String(pairCall?.init.body))).toEqual({
      code: "Uvflv5LH3KwgRgAL0IkT1MS7sMWTISXK",
      device: { name: "PANUPHAN AI", platform: "web" },
    });
  });

  it("moves on to the next address when the first one cannot be reached", async () => {
    stubCowHost({
      "/.well-known/cowagent": () => jsonResponse(200, DISCOVERY),
      "/auth/pair": () => jsonResponse(200, PAIRED),
    });
    const realFetch = globalThis.fetch as unknown as (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => Promise<Response>;
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).startsWith("http://192.168.1.20:8080")) {
        return Promise.reject(new TypeError("Failed to fetch"));
      }
      return realFetch(input, init);
    });

    const pairing = await pairCowTarget({
      code: "abc",
      urls: ["http://192.168.1.20:8080", "https://pqc7ebng18.cowagent.app"],
    });
    expect(pairing.host).toBe("https://pqc7ebng18.cowagent.app");
  });

  it("stops at a spent code: no other address can make it valid again", async () => {
    const calls = stubCowHost({
      "/.well-known/cowagent": () => jsonResponse(200, DISCOVERY),
      "/auth/pair": () =>
        jsonResponse(200, {
          status: "error",
          reason: "invalid_code",
          message: "The code is wrong or has expired",
        }),
    });

    const failure = await pairCowTarget({
      code: "spent",
      urls: ["https://a.example.com", "https://b.example.com"],
    }).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(CowConnectError);
    expect(failure).toMatchObject({ reason: "invalid_code" });
    // One attempt: the second address belongs to the same host, so asking it
    // could only add a failed attempt to the host's own rate limit.
    expect(pairCalls(calls)).toHaveLength(1);
  });

  it("reports a throttle with the host's own wait", async () => {
    stubCowHost({
      "/.well-known/cowagent": () => jsonResponse(200, DISCOVERY),
      "/auth/pair": () =>
        jsonResponse(200, {
          status: "error",
          reason: "locked",
          retry_after: 45,
        }),
    });
    await expect(
      pairCowTarget({ code: "abc", urls: ["https://cow.example.com"] }),
    ).rejects.toMatchObject({ reason: "locked", retryAfter: 45 });
  });

  it("asks for a code only when the host actually requires one", async () => {
    stubCowHost({
      "/.well-known/cowagent": () =>
        jsonResponse(200, {
          ...DISCOVERY,
          auth: { required: false, methods: [] },
        }),
    });
    await expect(
      pairCowTarget({ code: "", urls: ["http://cow.local:8080"] }),
    ).resolves.toMatchObject({ host: "http://cow.local:8080", token: "" });

    stubCowHost({
      "/.well-known/cowagent": () => jsonResponse(200, DISCOVERY),
    });
    await expect(
      pairCowTarget({ code: "", urls: ["http://cow.local:8080"] }),
    ).rejects.toMatchObject({ reason: "code_missing" });
  });

  it("reports the most informative failure when no address is a Cow host", async () => {
    stubCowHost({
      "/.well-known/cowagent": () => jsonResponse(200, { hello: "world" }),
    });
    await expect(
      pairCowTarget({
        code: "abc",
        urls: ["http://192.168.1.20:8080", "https://cow.example.com"],
      }),
    ).rejects.toMatchObject({ reason: "not_cowagent" });
  });
});
