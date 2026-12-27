import { AxiosError } from "axios";

function getCauseName(error: Error): string | undefined {
  const cause: unknown = error.cause;
  if (
    cause &&
    typeof cause === "object" &&
    "name" in cause &&
    typeof cause.name === "string"
  ) {
    return cause.name;
  }
  return undefined;
}

export function isTransientRequestError(error: unknown): boolean {
  const status =
    error instanceof AxiosError
      ? (error.response?.status ?? error.status)
      : error && typeof error === "object" && "status" in error
        ? error.status
        : undefined;

  // Status 0 means no HTTP response ever arrived (connection reset by a
  // proxy/tunnel, DNS failure) — the request never reached the server.
  if (status === 0) return true;

  if (typeof status === "number") {
    return [408, 429, 500, 502, 503, 504].includes(status);
  }

  // The SDK wraps fetch failures with their original TypeError as cause, and
  // its own client-side timeout as "Request timeout after …" caused by the
  // AbortSignal's TimeoutError/AbortError. A timeout is exactly the kind of
  // failure a slow tunnel/intermediary produces, so it must classify the
  // same way as a dropped connection (retry; stay quiet when cached data
  // exists) instead of surfacing as a hard disconnect toast.
  const isSdkTimeout =
    error instanceof Error &&
    (/request timeout/i.test(error.message) ||
      getCauseName(error) === "TimeoutError" ||
      getCauseName(error) === "AbortError");

  return (
    error instanceof TypeError ||
    isSdkTimeout ||
    (error instanceof Error && error.cause instanceof TypeError) ||
    (error instanceof AxiosError &&
      ["ERR_NETWORK", "ECONNABORTED", "ETIMEDOUT"].includes(error.code ?? ""))
  );
}

export const retryTransientRequest = (failureCount: number, error: unknown) =>
  failureCount < 3 && isTransientRequestError(error);
