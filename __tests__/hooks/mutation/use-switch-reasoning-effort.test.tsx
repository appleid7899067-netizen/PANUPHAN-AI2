import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { useSwitchReasoningEffort } from "#/hooks/mutation/use-switch-reasoning-effort";
import AgentServerConversationService from "#/api/conversation-service/agent-server-conversation-service.api";

vi.mock(
  "#/api/conversation-service/agent-server-conversation-service.api",
  () => ({ default: { switchReasoningEffort: vi.fn() } }),
);

const renderSwitchHook = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const { result } = renderHook(() => useSwitchReasoningEffort(), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });
  return result;
};

describe("useSwitchReasoningEffort", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(
      AgentServerConversationService.switchReasoningEffort,
    ).mockResolvedValue(undefined);
  });

  it("switches a conversation's effort live without runtime coordinates", async () => {
    const result = renderSwitchHook();

    result.current.mutate({ conversationId: "conv-1", effort: "high" });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(
      AgentServerConversationService.switchReasoningEffort,
    ).toHaveBeenCalledWith("conv-1", "high", {
      conversationUrl: undefined,
      sessionApiKey: undefined,
    });
  });

  it("clears the session override when effort is null", async () => {
    const result = renderSwitchHook();

    result.current.mutate({ conversationId: "conv-1", effort: null });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(
      AgentServerConversationService.switchReasoningEffort,
    ).toHaveBeenCalledWith("conv-1", null, {
      conversationUrl: undefined,
      sessionApiKey: undefined,
    });
  });

  it("passes cloud runtime coordinates through for the direct sandbox switch", async () => {
    const result = renderSwitchHook();

    result.current.mutate({
      conversationId: "conv-1",
      effort: "low",
      conversationUrl: "https://sandbox.example",
      sessionApiKey: "session-key",
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(
      AgentServerConversationService.switchReasoningEffort,
    ).toHaveBeenCalledWith("conv-1", "low", {
      conversationUrl: "https://sandbox.example",
      sessionApiKey: "session-key",
    });
  });
});
