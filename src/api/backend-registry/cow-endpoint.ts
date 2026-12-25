import {
  INVALID_BACKEND_API_KEY_ERROR,
  validateLocalBackend,
} from "#/api/agent-server-compatibility";
import type { Backend } from "./types";

/**
 * The Cow agent connection channel.
 *
 * A Cow host (the `cowagent.app` console, `cow pair`, ...) hands another device
 * access in exactly two ways: a QR code it shows, or the address and short
 * code it prints next to it. The QR is `cowagent://pair?v=1&c=<secret>&u=<url>`,
 * the same link on every Cow version, so the parser keeps one shape for both
 * inputs and the pairing code the user types lands on the same code path as
 * the scanned one.
 *
 * Pairing itself is the host's own protocol, mirrored from the mobile client
 * (`mobile/src/api/pairing.ts`):
 *
 *   1. `GET  {url}/.well-known/cowagent` — confirm the address is a Cow
 *      instance, and learn whether it needs a code at all;
 *   2. `POST {url}/auth/pair` with the code — trade it for a device token that
 *      the host can revoke on its own later.
 *
 * A payload that already carries an endpoint and a key (a JSON blob, or the
 * `?host=…&key=…` form some hosts print) still skips pairing and is probed as
 * an agent-server, which is what those payloads were built for.
 */

/** Port a Cow workspace serves its agent-server on when the payload omits one. */
export const COW_DEFAULT_PORT = 8000;

/** Display name for a Cow backend whose payload carries no label. */
export const COW_BACKEND_NAME = "Cow agent";

/** Schemes a Cow QR may carry, accepted case-insensitively. */
const COW_QR_SCHEMES = ["cowagent", "cow", "panucow"];

/** How long one discovery or redemption request may take. */
export const COW_NETWORK_TIMEOUT_MS = 6000;

export type CowErrorCode =
  | "empty"
  | "invalid-scheme"
  | "no-host"
  | "invalid-port"
  | "insecure-remote"
  | "no-code";

export type CowError = { code: CowErrorCode };

/** A pairing offer: the one-time code and every address the host answers at. */
export interface CowPairTarget {
  code: string;
  urls: string[];
}

export type CowPayload =
  | { ok: true; host: string; apiKey: string; name: string | null }
  | { ok: true; pairing: CowPairTarget }
  | { ok: false; error: CowError };

/** The endpoint shape of a successful parse — everything but a pairing offer. */
export type CowEndpointPayload = Extract<
  CowPayload,
  { ok: true; host: string }
>;

/** Narrow a parse result to a pairing offer. */
export function isCowPairing(
  payload: CowPayload,
): payload is Extract<CowPayload, { ok: true; pairing: CowPairTarget }> {
  return payload.ok && "pairing" in payload;
}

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

  const protocol =
    input.scheme === "https"
      ? "https"
      : input.scheme === "http"
        ? "http"
        : publicHost
          ? "https"
          : "http";
  const host = input.hostname.includes(":")
    ? `[${input.hostname}]`
    : input.hostname;
  // Only a scheme-less LAN address borrows the Cow port; an explicit one is
  // taken at its word, and a public name keeps its scheme's default.
  const impliedPort =
    input.scheme === null && !publicHost ? COW_DEFAULT_PORT : null;
  const port = input.port ?? impliedPort;
  const isSchemeDefault =
    port === null || port === (protocol === "https" ? 443 : 80);
  const suffix = isSchemeDefault ? "" : `:${port}`;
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
 *  - pairing link: `cowagent://pair?v=1&c=<secret>&u=<url>[&u=<url>…]`
 *  - deep link: `cowagent://connect?host=192.168.1.20&port=8000&key=…&name=…`
 *  - JSON: `{"host": "192.168.1.20", "port": 8000, "apiKey": "…", "name": "…"}`
 *  - a plain origin typed by hand: `192.168.1.20`, `cow.local:8000`,
 *    `http://[::1]:8000`, `https://cow.example.com`
 */
export function parseCowConnectionPayload(rawText: string): CowPayload {
  const text = rawText.trim();
  if (!text) return fail("empty");

  const pairing = parsePairLink(text);
  if (pairing) return pairing;
  if (text.startsWith("{")) return parseJsonPayload(text);
  if (
    /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\/.*/s.test(text) &&
    !/^https?:\/\//i.test(text)
  ) {
    return parseDeepLink(text);
  }
  return parsePlainAddress(text);
}

/**
 * `cowagent://pair…` in any Cow scheme, or null when the text is something else
 * (so the caller can fall through to the other shapes).
 *
 * Every `u` is kept: a host on a home network prints its LAN address and its
 * public one, and only one of them is reachable from the phone that scanned it.
 */
function parsePairLink(text: string): CowPayload | null {
  const match = /^([a-zA-Z][a-zA-Z\d+.-]*):\/\/pair\/?\?(.*)$/is.exec(text);
  if (!match) return null;
  if (!isCowScheme(match[1].toLowerCase())) return null;

  const params = new URLSearchParams(match[2]);
  const code = readString(Object.fromEntries(params.entries()), ["c", "code"]);
  const urls: string[] = [];
  for (const raw of params.getAll("u")) {
    const url = readPairUrl(raw);
    if (url && !urls.includes(url)) urls.push(url);
  }

  if (!code) return fail("no-code");
  if (!urls.length) return fail("no-host");
  return { ok: true, pairing: { code, urls } };
}

/**
 * One `u` value of a pairing link as the origin the app will call, or null.
 *
 * Plain http is kept for LAN addresses only: the code and the token it buys
 * must not cross the internet in the clear, so a public `http://` address is
 * dropped rather than silently upgraded to a host that may not have a
 * certificate in the first place.
 */
function readPairUrl(raw: string): string | null {
  const value = (raw || "").trim();
  if (!/^https?:\/\//i.test(value)) return null;
  const input = readHostInput(value);
  if (!input) return null;
  if (input.scheme === "http" && isPublicCowHost(input.hostname)) return null;
  const resolved = resolveOrigin(input);
  if ("error" in resolved) return null;
  return resolved.origin;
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
  payload: CowEndpointPayload,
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

// ---------------------------------------------------------------------------
// Pairing
// ---------------------------------------------------------------------------

/** Answer of `GET {url}/.well-known/cowagent`. */
export interface CowDiscovery {
  id: string;
  version: string;
  auth: { required: boolean; methods: string[] };
}

/** What pairing produced: the address that answered and its device token. */
export interface CowPairing {
  host: string;
  /** Empty when the host asks for no credential at all. */
  token: string;
  name: string;
  instanceId: string;
  version: string;
}

/**
 * Why an address did not become a paired Cow, in the order the messages rank:
 * an address that talked is more informative than one that timed out, which
 * in turn beats one that never answered.
 */
export type CowFailureReason =
  | "not_cowagent"
  | "outdated"
  | "login"
  | "timeout"
  | "unreachable"
  | "code_missing"
  | "invalid_code"
  | "locked"
  | "no_token";

const FAILURE_RANK: CowFailureReason[] = [
  "not_cowagent",
  "outdated",
  "login",
  "timeout",
  "unreachable",
];

export class CowConnectError extends Error {
  readonly reason: CowFailureReason;
  readonly host: string;
  /** Seconds to wait, for `locked`. */
  readonly retryAfter: number;

  constructor(reason: CowFailureReason, host = "", retryAfter = 0) {
    super(reason);
    this.name = "CowConnectError";
    this.reason = reason;
    this.host = host;
    this.retryAfter = retryAfter;
  }
}

function failureRank(reason: CowFailureReason): number {
  const index = FAILURE_RANK.indexOf(reason);
  return index === -1 ? FAILURE_RANK.length : index;
}

function asConnectError(error: unknown, host: string): CowConnectError {
  if (error instanceof CowConnectError) return error;
  return new CowConnectError("unreachable", host);
}

async function fetchJson(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<{ status: number; body: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      ...init,
      // A Cow host is another origin: no cookies belong in this exchange, and
      // an answer must never come from a cached earlier one.
      credentials: "omit",
      cache: "no-store",
      signal: controller.signal,
    });
    const body = await response.json().catch(() => null);
    return { status: response.status, body };
  } catch (error) {
    throw new CowConnectError(
      controller.signal.aborted ? "timeout" : "unreachable",
      url,
    );
  } finally {
    clearTimeout(timer);
  }
}

/** Whether `body` is a discovery answer that names this server a Cow instance. */
function readDiscovery(body: unknown): CowDiscovery | null {
  if (!body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
  if (record.type !== "instance") return null;
  const auth =
    record.auth && typeof record.auth === "object"
      ? (record.auth as Record<string, unknown>)
      : {};
  const methods = Array.isArray(auth.methods)
    ? auth.methods.filter(
        (method): method is string => typeof method === "string",
      )
    : [];
  return {
    id: typeof record.id === "string" ? record.id : "",
    version: typeof record.version === "string" ? record.version : "",
    auth: { required: auth.required === true, methods },
  };
}

/**
 * Confirm what answers at `baseUrl`, or throw a {@link CowConnectError} whose
 * `reason` says why it cannot be paired with.
 */
export async function discoverCowInstance(
  baseUrl: string,
  timeoutMs = COW_NETWORK_TIMEOUT_MS,
): Promise<CowDiscovery> {
  let result: { status: number; body: unknown };
  try {
    result = await fetchJson(`${baseUrl}/.well-known/cowagent`, {}, timeoutMs);
  } catch (error) {
    const failure = asConnectError(error, baseUrl);
    throw new CowConnectError(failure.reason, baseUrl);
  }

  if (result.status === 401 || result.status === 403) {
    // A sign-in gateway sits in front of the host: the pairing code would be
    // typed into the gateway's form, never reaching Cow.
    throw new CowConnectError("login", baseUrl);
  }
  if (result.status === 404) {
    // CowAgent from before pairing answers, just not at the discovery path.
    const legacy = await fetchJson(
      `${baseUrl}/auth/check`,
      {},
      timeoutMs,
    ).catch(() => null);
    const legacyBody = legacy?.body;
    const isLegacy =
      legacy?.status === 200 &&
      !!legacyBody &&
      typeof legacyBody === "object" &&
      "auth_required" in (legacyBody as Record<string, unknown>);
    throw new CowConnectError(isLegacy ? "outdated" : "not_cowagent", baseUrl);
  }
  if (result.status !== 200) throw new CowConnectError("not_cowagent", baseUrl);

  const discovery = readDiscovery(result.body);
  if (!discovery) throw new CowConnectError("not_cowagent", baseUrl);
  return discovery;
}

interface PairResponse {
  status?: string;
  reason?: string;
  message?: string;
  retry_after?: number;
  token?: string;
  device?: { name?: string };
  instance?: { id?: string; name?: string; version?: string };
}

async function redeemCode(
  baseUrl: string,
  code: string,
  timeoutMs: number,
): Promise<PairResponse> {
  const result = await fetchJson(
    `${baseUrl}/auth/pair`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // The name is what the owner sees in the host's device list; the
      // console reads `name` and `platform` together, so both are sent.
      body: JSON.stringify({
        code,
        device: { name: "PANUPHAN AI", platform: "web" },
      }),
    },
    timeoutMs,
  );
  if (result.status === 403) throw new CowConnectError("login", baseUrl);
  if (!result.body || typeof result.body !== "object") {
    throw new CowConnectError("no_token", baseUrl);
  }
  return result.body as PairResponse;
}

function hostLabel(origin: string): string {
  return origin.replace(/^https?:\/\//i, "");
}

/**
 * Trade a pairing offer for a device token, trying each address the host
 * printed in turn.
 *
 * A wrong or spent code is final — every address belongs to the same host, so
 * there is nothing to learn from the next one. Addresses that cannot be
 * reached are skipped; the most informative failure is the one reported.
 */
export async function pairCowTarget(
  target: CowPairTarget,
  timeoutMs = COW_NETWORK_TIMEOUT_MS,
): Promise<CowPairing> {
  const code = target.code.trim();
  let failure: CowConnectError | null = null;

  for (const url of target.urls) {
    let discovery: CowDiscovery;
    try {
      discovery = await discoverCowInstance(url, timeoutMs);
    } catch (error) {
      const candidate = asConnectError(error, url);
      if (
        !failure ||
        failureRank(candidate.reason) > failureRank(failure.reason)
      ) {
        failure = candidate;
      }
      continue;
    }

    if (!code) {
      if (discovery.auth.required)
        throw new CowConnectError("code_missing", url);
      return {
        host: url,
        token: "",
        name: hostLabel(url),
        instanceId: discovery.id,
        version: discovery.version,
      };
    }

    let answer: PairResponse;
    try {
      answer = await redeemCode(url, code, timeoutMs);
    } catch (error) {
      const candidate = asConnectError(error, url);
      if (
        !failure ||
        failureRank(candidate.reason) > failureRank(failure.reason)
      ) {
        failure = candidate;
      }
      continue;
    }

    if (answer.status !== "success" || !answer.token) {
      if (answer.reason === "locked") {
        throw new CowConnectError("locked", url, answer.retry_after || 60);
      }
      if (answer.reason === "invalid_code") {
        throw new CowConnectError("invalid_code", url);
      }
      throw new CowConnectError("no_token", url);
    }

    const instance = answer.instance ?? {};
    return {
      host: url,
      token: answer.token,
      name: instance.name?.trim() || hostLabel(url),
      instanceId: instance.id || discovery.id,
      version: instance.version || discovery.version,
    };
  }

  throw failure ?? new CowConnectError("unreachable", target.urls[0] ?? "");
}

/** Build the registry record a paired Cow host adds. */
export function cowBackendFromPairing(
  pairing: CowPairing,
  name?: string,
): Omit<Backend, "id" | "connectionRevision"> {
  return {
    name: name?.trim() || pairing.name.trim() || COW_BACKEND_NAME,
    host: pairing.host,
    apiKey: pairing.token,
    kind: "local",
    // A device token is not an agent-server session key: the host reads it
    // from `Authorization: Bearer`, so the backend says so.
    authScheme: "bearer",
  };
}

/** Every origin worth trying for an address typed by hand, best first. */
export function cowAddressCandidates(address: string): string[] {
  const text = address.trim();
  if (!text) return [];
  const typed = parseCowConnectionPayload(text);
  if (!typed.ok) return [];
  return isCowPairing(typed) ? typed.pairing.urls : [typed.host];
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
