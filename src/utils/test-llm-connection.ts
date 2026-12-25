import { CapacitorHttp } from "@capacitor/core";
import { isNativeMobileApp } from "#/utils/platform";
import { extractModelAndProvider } from "#/utils/extract-model-and-provider";

/** Machine-readable outcome of a connection test; the UI translates it. */
export type TestLlmConnectionReason =
  | "ok"
  | "missing-model"
  | "missing-base-url"
  | "invalid-key"
  | "not-found"
  | "rate-limited"
  | "timeout"
  | "network"
  | "http-error";

export interface TestLlmConnectionParams {
  /** Model id as stored in settings, e.g. `openai/gpt-4o` or `gpt-4o`. */
  model: string;
  apiKey?: string;
  baseUrl?: string;
  /** Total budget for the request, in milliseconds. */
  timeoutMs?: number;
}

export interface TestLlmConnectionResult {
  ok: boolean;
  reason: TestLlmConnectionReason;
  /** HTTP status when a response was received. */
  status?: number;
  latencyMs: number;
  /** Short, untranslated detail from the provider (error message, etc.). */
  detail?: string;
  /** The model's reply text, trimmed to a short snippet. */
  reply?: string;
}

const DEFAULT_TIMEOUT_MS = 20000;

/**
 * Base URLs for providers whose endpoint is well-known. Mirrors
 * `KNOWN_PROVIDER_DEFAULT_BASE_URLS` in `routes/llm-settings.tsx` so a blank
 * "Base URL" field still has something to probe.
 */
const KNOWN_PROVIDER_BASE_URLS: Record<string, string> = {
  openai: "https://api.openai.com/v1",
  moonshot: "https://api.kimi.com/coding/v1",
  sandbase: "https://api.sandbase.ai/v1",
};

const MAX_REPLY_LENGTH = 80;
const MAX_DETAIL_LENGTH = 300;

const trimTo = (value: string, max: number) =>
  value.length > max ? `${value.slice(0, max - 1)}…` : value;

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const parseBody = (data: unknown): unknown => {
  if (typeof data !== "string") return data;
  try {
    return JSON.parse(data);
  } catch {
    return data;
  }
};

const readReply = (body: unknown): string | undefined => {
  const record = asRecord(body);
  const choices = record?.choices;
  if (!Array.isArray(choices) || choices.length === 0) return undefined;
  const message = asRecord(asRecord(choices[0])?.message);
  const content = message?.content;
  if (typeof content === "string") return content.trim() || undefined;
  if (Array.isArray(content)) {
    const text = content
      .map((part) => {
        const partRecord = asRecord(part);
        return typeof partRecord?.text === "string" ? partRecord.text : "";
      })
      .join("")
      .trim();
    return text || undefined;
  }
  return undefined;
};

const readErrorDetail = (body: unknown, raw: unknown): string | undefined => {
  const record = asRecord(body);
  const error = asRecord(record?.error);
  const message =
    (typeof error?.message === "string" && error.message) ||
    (typeof record?.message === "string" && record.message) ||
    (typeof record?.detail === "string" && record.detail) ||
    (typeof body === "string" && body.trim()) ||
    (typeof raw === "string" && raw.trim()) ||
    undefined;
  return message ? trimTo(String(message), MAX_DETAIL_LENGTH) : undefined;
};

const reasonForStatus = (status: number): TestLlmConnectionReason => {
  if (status === 401 || status === 403) return "invalid-key";
  if (status === 404) return "not-found";
  if (status === 429) return "rate-limited";
  return "http-error";
};

export const buildTestEndpoint = (baseUrl: string) => {
  const normalized = baseUrl.trim().replace(/\/+$/, "");
  if (!normalized) return "";
  return normalized.endsWith("/chat/completions")
    ? normalized
    : `${normalized}/chat/completions`;
};

/**
 * Send one tiny completion straight from the device to the configured
 * provider to check that the model, API key and base URL actually work.
 *
 * Never throws: every failure is reported as `{ ok: false, reason }` so the
 * caller can show a translated message.
 */
export async function testLlmConnection({
  model,
  apiKey,
  baseUrl,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}: TestLlmConnectionParams): Promise<TestLlmConnectionResult> {
  const startedAt = Date.now();
  const elapsed = () => Date.now() - startedAt;

  const trimmedModel = model.trim();
  if (!trimmedModel) {
    return { ok: false, reason: "missing-model", latencyMs: elapsed() };
  }

  const { provider, model: bareModel } = extractModelAndProvider(trimmedModel);
  const resolvedBaseUrl =
    baseUrl?.trim() || (provider ? KNOWN_PROVIDER_BASE_URLS[provider] : "") || "";
  if (!resolvedBaseUrl) {
    return { ok: false, reason: "missing-base-url", latencyMs: elapsed() };
  }

  const url = buildTestEndpoint(resolvedBaseUrl);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (apiKey?.trim()) {
    headers.Authorization = `Bearer ${apiKey.trim()}`;
  }
  const payload = {
    model: bareModel || trimmedModel,
    messages: [{ role: "user", content: "ping" }],
    max_tokens: 8,
    stream: false,
  };

  let status: number | undefined;
  let rawData: unknown;

  if (isNativeMobileApp()) {
    try {
      const response = await CapacitorHttp.request({
        url,
        method: "POST",
        headers,
        data: payload,
        connectTimeout: timeoutMs,
        readTimeout: timeoutMs,
      });
      status = response.status;
      rawData = response.data;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const timedOut = /timeout|timed out|abort/i.test(message);
      return {
        ok: false,
        reason: timedOut ? "timeout" : "network",
        latencyMs: elapsed(),
        detail: trimTo(message, MAX_DETAIL_LENGTH),
      };
    }
  } else {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      status = response.status;
      const text = await response.text();
      try {
        rawData = JSON.parse(text);
      } catch {
        rawData = text;
      }
    } catch (error) {
      const name = asRecord(error)?.name;
      const timedOut = name === "AbortError" || name === "TimeoutError";
      const message = error instanceof Error ? error.message : String(error);
      return {
        ok: false,
        reason: timedOut ? "timeout" : "network",
        latencyMs: elapsed(),
        detail: trimTo(message, MAX_DETAIL_LENGTH),
      };
    } finally {
      clearTimeout(timer);
    }
  }

  const body = parseBody(rawData);

  if (status !== undefined && status >= 200 && status < 300) {
    const reply = readReply(body);
    return {
      ok: true,
      reason: "ok",
      status,
      latencyMs: elapsed(),
      reply: reply ? trimTo(reply, MAX_REPLY_LENGTH) : undefined,
    };
  }

  return {
    ok: false,
    reason: status === undefined ? "network" : reasonForStatus(status),
    status,
    latencyMs: elapsed(),
    detail: readErrorDetail(body, rawData),
  };
}
