import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "test-utils";
import { ExternalApiModal } from "./external-api-modal";

const saveProfileMutate = vi.hoisted(() => vi.fn());
const validateProfile = vi.hoisted(() => vi.fn());
const displayErrorToast = vi.hoisted(() => vi.fn());
const displaySuccessToast = vi.hoisted(() => vi.fn());

vi.mock("#/hooks/mutation/use-save-llm-profile", () => ({
  useSaveLlmProfile: () => ({ mutateAsync: saveProfileMutate }),
}));

vi.mock("#/hooks/query/use-llm-profiles", () => ({
  useLlmProfiles: () => ({
    data: { profiles: [{ name: "Default" }] },
  }),
}));

vi.mock("#/api/profiles-service/profiles-service.api", () => ({
  default: { validateProfile },
}));

vi.mock("#/utils/custom-toast-handlers", () => ({
  displayErrorToast,
  displaySuccessToast,
}));

const useTranslationMock = vi.hoisted(() => () => ({
  t: (key: string) => key,
}));

vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: useTranslationMock,
}));

function fillField(testId: string, value: string) {
  fireEvent.change(screen.getByTestId(testId), { target: { value } });
}

describe("ExternalApiModal", () => {
  beforeEach(() => {
    saveProfileMutate.mockReset();
    validateProfile.mockReset();
    displayErrorToast.mockReset();
    displaySuccessToast.mockReset();
    saveProfileMutate.mockResolvedValue({});
    validateProfile.mockResolvedValue({ valid: true });
  });

  it("saves an external OpenAI-compatible endpoint as an LLM profile", async () => {
    const onCreated = vi.fn();
    const onClose = vi.fn();
    renderWithProviders(
      <ExternalApiModal isOpen onClose={onClose} onCreated={onCreated} />,
    );

    fillField("external-api-base-url-input", "https://llm.example.com/v1");
    fillField("external-api-model-input", "llama-3.1-8b");
    fillField("external-api-key-input", "sk-test");

    fireEvent.click(screen.getByTestId("external-api-submit"));

    await waitFor(() => expect(saveProfileMutate).toHaveBeenCalledTimes(1));
    expect(validateProfile).toHaveBeenCalledWith(
      "llama-3.1-8b",
      expect.objectContaining({ include_secrets: true }),
    );
    expect(saveProfileMutate).toHaveBeenCalledWith({
      name: "llama-3.1-8b",
      request: {
        llm: {
          model: "openai/llama-3.1-8b",
          auth_type: "api_key",
          subscription_vendor: null,
          provider_connection_id: null,
          api_key: "sk-test",
          base_url: "https://llm.example.com/v1",
        },
        include_secrets: true,
      },
    });
    expect(onCreated).toHaveBeenCalledWith("llama-3.1-8b");
    expect(onClose).toHaveBeenCalled();
  });

  it("suffixes the derived name when a profile with that name exists", async () => {
    renderWithProviders(
      <ExternalApiModal isOpen onClose={vi.fn()} onCreated={vi.fn()} />,
    );

    fillField("external-api-base-url-input", "https://llm.example.com/v1");
    fillField("external-api-model-input", "Default");
    fillField("external-api-key-input", "sk-test");

    fireEvent.click(screen.getByTestId("external-api-submit"));

    await waitFor(() => expect(saveProfileMutate).toHaveBeenCalledTimes(1));
    expect(saveProfileMutate.mock.calls[0][0].name).toBe("Default-2");
  });

  it("blocks the save when the endpoint rejects the credentials", async () => {
    validateProfile.mockResolvedValue({
      valid: false,
      error: { type: "LLMAuthenticationError", message: "bad key" },
    });
    const onCreated = vi.fn();
    renderWithProviders(
      <ExternalApiModal isOpen onClose={vi.fn()} onCreated={onCreated} />,
    );

    fillField("external-api-base-url-input", "https://llm.example.com/v1");
    fillField("external-api-model-input", "llama-3.1-8b");
    fillField("external-api-key-input", "wrong");

    fireEvent.click(screen.getByTestId("external-api-submit"));

    await waitFor(() =>
      expect(screen.getByTestId("external-api-error").textContent).toBe(
        "bad key",
      ),
    );
    expect(saveProfileMutate).not.toHaveBeenCalled();
    expect(onCreated).not.toHaveBeenCalled();
  });

  it("refuses a plain HTTP endpoint before contacting the server", async () => {
    renderWithProviders(<ExternalApiModal isOpen onClose={vi.fn()} />);

    fillField("external-api-base-url-input", "http://llm.example.com/v1");
    fillField("external-api-model-input", "llama-3.1-8b");
    fillField("external-api-key-input", "sk-test");

    expect(
      screen.getByTestId("external-api-base-url-input-error").textContent,
    ).toBe("EXTERNAL_API$BASE_URL_INSECURE");

    fireEvent.click(screen.getByTestId("external-api-submit"));

    await waitFor(() => expect(validateProfile).not.toHaveBeenCalled());
    expect(saveProfileMutate).not.toHaveBeenCalled();
  });
});
