import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ActiveBackendProvider } from "#/contexts/active-backend-context";
import {
  BackendOfflineContext,
  type BackendOfflineReason,
} from "#/components/features/backends/backend-offline-context";
import { BackendOfflineBanner } from "#/components/features/backends/backend-offline-banner";

vi.mock("@openhands/typescript-client/clients", () => ({
  ServerClient: vi.fn(function ServerClientMock() {
    return {
      getServerInfo: vi.fn().mockRejectedValue(new Error("unreachable")),
    };
  }),
}));

vi.mock("#/hooks/query/use-settings", () => ({
  useSettings: () => ({ data: { user_consents_to_analytics: false } }),
}));

function renderBanner(reason: BackendOfflineReason | null) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ActiveBackendProvider>
        <BackendOfflineContext.Provider value={reason}>
          <BackendOfflineBanner />
        </BackendOfflineContext.Provider>
      </ActiveBackendProvider>
    </QueryClientProvider>,
  );
}

describe("BackendOfflineBanner", () => {
  it("stays hidden while the backend works", () => {
    renderBanner(null);

    expect(
      screen.queryByTestId("backend-offline-banner"),
    ).not.toBeInTheDocument();
  });

  it("offers adding a backend after the user skipped setup without one", async () => {
    renderBanner("no-backend");

    expect(screen.getByTestId("backend-offline-banner")).toHaveTextContent(
      "BACKEND$OFFLINE_BANNER_NO_BACKEND",
    );
    const action = screen.getByTestId("backend-offline-banner-action");
    expect(action).toHaveTextContent("BACKEND$ADD");

    await userEvent.setup().click(action);

    expect(await screen.findByTestId("add-backend-modal")).toBeInTheDocument();
  });

  it("offers managing backends while the configured one is unreachable", async () => {
    renderBanner("unreachable");

    expect(screen.getByTestId("backend-offline-banner")).toHaveTextContent(
      "BACKEND$OFFLINE_BANNER_UNREACHABLE",
    );
    const action = screen.getByTestId("backend-offline-banner-action");
    expect(action).toHaveTextContent("BACKEND$MANAGE");

    await userEvent.setup().click(action);

    expect(
      await screen.findByTestId("manage-backends-modal"),
    ).toBeInTheDocument();
    // Opened from inside the app, the window can be closed again.
    expect(
      screen.getByTestId("close-manage-backends-modal"),
    ).toBeInTheDocument();
  });
});
