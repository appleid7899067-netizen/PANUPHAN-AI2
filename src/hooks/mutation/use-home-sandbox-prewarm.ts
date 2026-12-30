import { useEffect, useRef } from "react";
import type { CreateConversationResponse } from "./use-create-conversation";

/**
 * How long the user must pause after typing before the warm-up starts.
 * Short questions sent within this window never warm up (the normal
 * submit path is already fast enough); anyone composing a real first
 * message pauses longer than this somewhere along the way.
 */
export const HOME_PREWARM_DELAY_MS = 1200;

export interface HomeSandboxPrewarmOptions {
  /** Master gate (cloud backend, LLM configured, not an automation setup…). */
  enabled: boolean;
  /**
   * Signature of every launch-relevant choice (backend, org, repository,
   * plugins, LLM pick, relay…). `null` means "do not warm up right now".
   * A warm-up started for one signature is only ever consumed by a submit
   * carrying the same signature.
   */
  signature: string | null;
  /** Starts the empty-query conversation create that boots the sandbox. */
  start: () => Promise<CreateConversationResponse>;
}

/**
 * Sandbox pre-warm for the home composer.
 *
 * Cloud sandbox provisioning (10–60s) otherwise starts only when the
 * user presses send. Once the user has typed and paused briefly, this
 * hook starts the same create the submit would have made — minus the
 * initial message — so provisioning runs during the rest of composing.
 * On submit, `consume` hands back the in-flight/landed warm-up for the
 * same signature; the launcher then delivers the typed text through the
 * pending-message path instead of creating a second conversation. Any
 * mismatch or failure falls back to the ordinary submit-time create.
 *
 * The warm-up runs on its own mutation key (see useCreateConversation),
 * so the composer is never disabled by it, and it is consumed at most
 * once. An abandoned warm-up (choices changed, user navigated away) is
 * simply left server-side like any other empty conversation.
 */
export function useHomeSandboxPrewarm(options: HomeSandboxPrewarmOptions) {
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startedRef = useRef<{
    signature: string;
    promise: Promise<CreateConversationResponse>;
  } | null>(null);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => clearTimer, []);

  /** Report the composer's current text length (0 = cleared/never typed). */
  const noteTextLength = (length: number) => {
    const { enabled, signature } = optionsRef.current;
    if (!enabled || !signature || length <= 0) {
      clearTimer();
      return;
    }
    if (startedRef.current) {
      // Already warming for this exact launch — nothing to do. A changed
      // signature abandons the old warm-up; it will be replaced below.
      if (startedRef.current.signature === signature) return;
      startedRef.current = null;
    }
    clearTimer();
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      const current = optionsRef.current;
      if (
        !current.enabled ||
        !current.signature ||
        current.signature !== signature
      ) {
        return;
      }
      const promise = current.start().catch((error: unknown) => {
        // A failed warm-up must not poison the real submit: forget it so
        // consume() misses and the submit creates as it always did.
        if (startedRef.current?.signature === signature) {
          startedRef.current = null;
        }
        throw error;
      });
      // Mark handled: an unconsumed warm-up may reject long after the
      // user has moved on, and that must not surface as an unhandled
      // rejection. Awaiting `promise` itself still observes the failure.
      void promise.catch(() => {});
      startedRef.current = { signature, promise };
    }, HOME_PREWARM_DELAY_MS);
  };

  /**
   * Take the warm-up for `signature`, if one is running or landed.
   * Single-use: the ref is always cleared, matched or not.
   */
  const consume = (
    signature: string | null,
  ): Promise<CreateConversationResponse> | null => {
    clearTimer();
    const started = startedRef.current;
    startedRef.current = null;
    return signature && started && started.signature === signature
      ? started.promise
      : null;
  };

  return { noteTextLength, consume };
}
