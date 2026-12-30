import {
  INVALID_BACKEND_API_KEY_ERROR,
  validateLocalBackend,
} from "#/api/agent-server-compatibility";
import type { Backend } from "./types";

/**
 * The Cow agent connection channel.
 *
 * A Cow workspace ("the disk the agent lives on") publishes an ordinary
 * agent-server endpoint. The app learns that endpoint in exactly two ways:
 * scanning the QR code the Cow host shows, or typing the address it prints.
 * Both feed {@link parseCowConnectionPayload}, so a QR, a pasted payload and a
 * hand-typed address produce the same `Backend` record — one place decides
 * what a Cow endpoint looks like, and a malformed QR can never create a
 * backend the manual form would have refused.
 */

/** Port a Cow workspace serves its agent-server on when the payload omits one. */
export const COW_DEFAULT_PORT = 8000;

/** Display name for a Cow backend whose payload carries no label. */
export const COW_BACKEND_NAME = "Cow agent";

/** Schemes a Cow QR may carry, accepted case-insensitively. */
const COW_QR_SCHEMES = ["cowagent", "cow", "panucow"];

export type CowErrorCode =
  "empty" | "invalid-scheme" | "no-host" | "invalid-port" | "insecure-remote";

export type CowPayload =
  | { ok: true; host: string; apiKey: string; name: string | null }
  | { ok: false; error: CowError };

export type CowError = { code: CowErrorCode };

function fail(code: CowErrorCode): CowPayload {
  return { ok: false, error: { code } };
}

/**
 * A host as the user or a QR expressed it, before any scheme is chosen.
 * `scheme` is null when the input was a bare `host[:port]`, which is the usual
 * case for a typed LAN address.
 */
interface HostInput {
  hostname: string;
  port: number | null;
  scheme: string | null;
}

/** Three-state port read: absent, malformed, or a usable number. */
type PortRead =
  { kind: "absent" } | { kind: "invalid" } | { kind: "ok"; port: number };

function readPortValue(value: unknown): PortRead {
  if (value === null || value === undefined || value === "")
    return { kind: "absent" };
  if (typeof value === "number") {
    return isPortNumber(value)
      ? { kind: "ok", port: value }
      : { kind: "invalid" };
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed)) return { kind: "invalid" };
    const port = Number(trimmed);
    return isPortNumber(port) ? { kind: "ok", port } : { kind: "invalid" };
  }
  return { kind: "invalid" };
}

function isPortNumber(port: number): boolean {
  return Number.isInteger(port) && port > 0 && port <= 65535;
}

/** Split `host:port` off the end of a authority string, IPv6 brackets included. */
function splitHostPort(value: string): { authority: string; port: PortRead } {
  const trimmed = value.trim().replace(/\/+$/, "");
  if (!trimmed) return { authority: "", port: { kind: "absent" } };

  const bracketed = /^\[[^\]]+\]/.exec(trimmed);
  const tail = bracketed ? trimmed.slice(bracketed[0].length) : trimmed;
  const colon = tail.lastIndexOf(":");
  if (colon === -1) return { authority: trimmed, port: { kind: "absent" } };

  const host = bracketed
    ? `${bracketed[0]}${tail.slice(0, colon)}`
    : tail.slice(0, colon);
  const port = readPortValue(tail.slice(colon + 1));
  // A colon with nothing usable after it is a typo, not an absent port — but a
  // trailing ":" on a bare host is treated as absent so `cow.local:` works.
  if (port.kind === "invalid" && tail.slice(colon + 1).trim() === "") {
    return { authority: host, port: { kind: "absent" } };
  }
  return { authority: host, port };
}

/**
 * Read any host form into hostname / port / scheme.
 *
 * Returns null only when there is no hostname at all, which is the one case
 * the user can fix by retyping rather than by changing a port.
 */
function readHostInput(value: string): HostInput | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const schemeMatch = /^([a-zA-Z][a-zA-Z\d+\-.]*):\/\/(.*)$/s.exec(trimmed);
  const scheme = schemeMatch ? schemeMatch[1].toLowerCase() : null;
  const authority = (schemeMatch ? schemeMatch[2] : trimmed)
    // strip path / query / fragment from a pasted URL
    .replace(/[/?#].*$/s, "");

  const { authority: hostPart, port } = splitHostPort(authority);
  const hostname = hostPart.replace(/^\[|\]$/g, "").trim();
  if (!hostname) return null;
  if (port.kind === "invalid") return null;

  return {
    hostname,
    port: port.kind === "ok" ? port.port : null,
    scheme,
  };
}

/**
 * Whether a hostname is on the public internet, and therefore must be https.
 *
 * Mirrors the private-range tests the manual backend form applies, plus the
 * `.local` / single-label names a Cow host usually advertises over mDNS.
 */
export function isPublicCowHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host === "::1" ||
    host === "::" ||
    host === "0.0.0.0"
  )
    return false;
  if (/^127\./.test(host) || /^::ffff:127\./i.test(host)) return false;
  if (/^10\./.test(host) || /^192\.168\./.test(host)) return false;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return false;
  if (/^169\.254\./.test(host)) return false;
  if (/^fe[89ab][0-9a-f]:/i.test(host)) return false;
  if (/^f[cd][0-9a-f]{2}:/i.test(host)) return false;
  if (host.endsWith(".local")) return false;
  // A single label with no separator is an mDNS/bonjour name on the LAN.
  return host.includes(".") || host.includes(":");
}

/**
 * Resolve a host form into the origin the SDK will talk to, or a failure code.
 *
 * Rule: a LAN or loopback address is plain http (a self-hosted Cow on a home
 * network has no certificate, and the Capacitor shell allows mixed content);
 * anything public is https, and an explicit `http://` public address is refused
 * rather than silently upgraded — the user should know their endpoint is being
 * reached in the clear, not have that decision made for them.
 */
function resolveOrigin(
  input: HostInput,
): { origin: string } | { error: CowErrorCode } {
  const publicHost = isPublicCowHost(input.hostname);
  if (input.scheme === "http" && publicHost)
    return { error: "insecure-remote" };

  const protocol = publicHost ? "https" : "http";
  const host = input.hostname.includes(":")
    ? `[${input.hostname}]`
    : input.hostname;
  // Only a LAN address gets the implied Cow port; a public one keeps the
  // scheme's default, so `cow.example.com` stays port-less.
  const port = input.port ?? (publicHost ? null : COW_DEFAULT_PORT);
  const isSchemeDefault = port !== null && port === (publicHost ? 443 : 80);
  const suffix = port === null || isSchemeDefault ? "" : `:${port}`;
  return { origin: `${protocol}://${host}${suffix}` };
}

function readString(record: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function isCowScheme(scheme: string | null): boolean {
  return scheme !== null && COW_QR_SCHEMES.includes(scheme);
}

/**
 * Turn anything a QR decoder or the address field hands back into a payload.
 *
 * Accepted shapes, in the order a Cow host emits them:
 *  - deep link: `cowagent://connect?host=192.168.1.20&port=8000&key=…&name=…`
 *  - JSON: `{"host": "192.168.1.20", "port": 8000, "apiKey": "…", "name": "…"}`
 *  - a plain origin typed by hand: `192.168.1.20`, `cow.local:8000`,
 *    `http://[::1]:8000`, `https://cow.example.com`
 */
export function parseCowConnectionPayload(rawText: string): CowPayload {
  const text = rawText.trim();
  if (!text) return fail("empty");

  if (text.startsWith("{")) return parseJsonPayload(text);
  if (
    /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\/.*/s.test(text) &&
    !/^https?:\/\//i.test(text)
  ) {
    return parseDeepLink(text);
  }
  return parsePlainAddress(text);
}

function parseJsonPayload(text: string): CowPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return fail("no-host");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return fail("no-host");
  }

  const record = parsed as Record<string, unknown>;
  const hostValue = readString(record, [
    "host",
    "url",
    "uri",
    "endpoint",
    "address",
  ]);
  const input = readHostInput(hostValue);
  if (!input) return fail("no-host");

  const explicitPort = readPortValue(record.port);
  if (explicitPort.kind === "invalid") return fail("invalid-port");
  if (explicitPort.kind === "ok") input.port = explicitPort.port;

  const resolved = resolveOrigin(input);
  if ("error" in resolved) return fail(resolved.error);

  return {
    ok: true,
    host: resolved.origin,
    apiKey: readString(record, [
      "apiKey",
      "api_key",
      "sessionApiKey",
      "token",
      "key",
    ]),
    name: readString(record, ["name", "label", "workspace"]) || null,
  };
}

function parseDeepLink(text: string): CowPayload {
  const match = /^([a-zA-Z][a-zA-Z\d+\-.]*):\/\/(.*)$/s.exec(text);
  if (!match) return fail("invalid-scheme");
  if (!isCowScheme(match[1].toLowerCase())) return fail("invalid-scheme");

  const rest = match[2];
  const queryIndex = rest.search(/[?#]/);
  const path = (queryIndex === -1 ? rest : rest.slice(0, queryIndex)).trim();
  const params = new URLSearchParams(
    queryIndex === -1 ? "" : rest.slice(queryIndex).replace(/^[?#]/, ""),
  );
  const query = Object.fromEntries(params.entries());

  const hostValue =
    readString(query, ["host", "url", "uri", "endpoint", "address"]) ||
    decodeURIComponent(path);
  const input = readHostInput(hostValue);
  if (!input) return fail("no-host");

  const explicitPort = readPortValue(params.get("port"));
  if (explicitPort.kind === "invalid") return fail("invalid-port");
  if (explicitPort.kind === "ok") input.port = explicitPort.port;

  const resolved = resolveOrigin(input);
  if ("error" in resolved) return fail(resolved.error);

  return {
    ok: true,
    host: resolved.origin,
    apiKey: readString(query, ["key", "apiKey", "api_key", "token"]),
    name: readString(query, ["name", "label", "workspace"]) || null,
  };
}

function parsePlainAddress(text: string): CowPayload {
  const input = readHostInput(text);
  if (!input) {
    // Distinguish "no host" from "host with a broken port" so the error names
    // the field the user actually has to fix.
    const { port } = splitHostPort(
      text.replace(/^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//, ""),
    );
    return port.kind === "invalid" ? fail("invalid-port") : fail("no-host");
  }
  const resolved = resolveOrigin(input);
  if ("error" in resolved) return fail(resolved.error);

  return { ok: true, host: resolved.origin, apiKey: "", name: null };
}

/** Build the registry record a Cow connection adds. */
export function cowBackendFromPayload(
  payload: Extract<CowPayload, { ok: true }>,
): Omit<Backend, "id" | "connectionRevision"> {
  return {
    name: payload.name?.trim() || COW_BACKEND_NAME,
    host: payload.host,
    apiKey: payload.apiKey,
    // A Cow endpoint is an ordinary self-hosted agent-server, so it takes the
    // same probe path (/api/settings then /server_info) and the same auth
    // semantics as any backend added by hand.
    kind: "local",
  };
}

/**
 * Probe a Cow endpoint before it is saved, so a typo never becomes a stored
 * backend. Delegates to the shared local-backend validation, which means a Cow
 * speaks the same contract as any self-hosted agent server:
 *
 *   GET {host}/api/settings   with `Authorization: Bearer <apiKey>` (or the
 *                             `X-Session-API-Key` header the SDK adds)
 *   GET {host}/server_info    for the version floor check
 *
 * A host that answers 200 is accepted; 401 surfaces as
 * {@link INVALID_BACKEND_API_KEY_ERROR}, and an agent-server older than
 * `minimumAgentServer` throws the unsupported-version error the modal maps to
 * `COW$ERR_OLD_SERVER`. Nothing here is Cow-proprietary — the Cow side only has
 * to expose an agent-server, which is what `openhands local` already does.
 */
export async function testCowEndpoint(
  backend: Pick<Backend, "host" | "apiKey">,
  timeoutMs = 4000,
): Promise<string | null> {
  return validateLocalBackend(backend, timeoutMs);
}

export { INVALID_BACKEND_API_KEY_ERROR };
