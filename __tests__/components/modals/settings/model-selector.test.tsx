import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ModelSelector } from "#/components/shared/modals/settings/model-selector";
import type {
  LLMProvider,
  LLMModel,
} from "#/api/config-service/config-service.types";

const mockProviders: LLMProvider[] = [
  { name: "openai", verified: true },
  { name: "azure", verified: false },
  { name: "vertex_ai", verified: false },
];

const model = (
  partial: Partial<LLMModel> & Pick<LLMModel, "name">,
): LLMModel => ({
  provider: null,
  verified: false,
  free: false,
  default: false,
  ...partial,
});

const mockModelsByProvider: Record<string, LLMModel[]> = {
  openai: [
    model({ provider: "openai", name: "gpt-4o", verified: true }),
    model({ provider: "openai", name: "gpt-4o-mini", verified: true }),
  ],
  azure: [
    model({ provider: "azure", name: "ada" }),
    model({ provider: "azure", name: "gpt-35-turbo" }),
  ],
  vertex_ai: [
    model({ provider: "vertex_ai", name: "chat-bison" }),
    model({ provider: "vertex_ai", name: "chat-bison-32k" }),
  ],
};

vi.mock("#/hooks/query/use-search-providers", () => ({
  useSearchProviders: () => ({ data: mockProviders }),
}));

vi.mock("#/hooks/query/use-provider-models", () => ({
  useProviderModels: (provider: string | null) => ({
    data: provider ? (mockModelsByProvider[provider] ?? []) : [],
  }),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => {
      const translations: Record<string, string> = {
        LLM$PROVIDER: "LLM Provider",
        LLM$MODEL: "LLM Model",
        LLM$SELECT_MODEL_PLACEHOLDER: "Select a model",
      };
      return translations[key] || key;
    },
  }),
}));

function renderWithQuery(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  );
}

describe("ModelSelector", () => {
  it("should list providers when opened", async () => {
    const user = userEvent.setup();
    renderWithQuery(<ModelSelector />);

    const selector = screen.getByLabelText("LLM Model");
    expect(selector).toBeInTheDocument();

    await user.click(selector);

    expect(screen.getByText("OpenAI")).toBeInTheDocument();
    expect(screen.getByText("Azure")).toBeInTheDocument();
    expect(screen.getByText("VertexAI")).toBeInTheDocument();
  });

  it("should drill from providers into that provider's models", async () => {
    const user = userEvent.setup();
    renderWithQuery(<ModelSelector />);

    await user.click(screen.getByLabelText("LLM Model"));
    await user.click(screen.getByTestId("provider-item-azure"));

    // The panel stays open on the model step — no second field to open.
    expect(screen.getByText("ada")).toBeInTheDocument();
    expect(screen.getByText("gpt-35-turbo")).toBeInTheDocument();
  });

  it("should call onChange when the provider and model change", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    renderWithQuery(<ModelSelector onChange={onChange} />);

    await user.click(screen.getByLabelText("LLM Model"));
    await user.click(screen.getByTestId("provider-item-azure"));
    await user.click(screen.getByTestId("model-item-ada"));

    expect(onChange).toHaveBeenNthCalledWith(1, "azure", null);
    expect(onChange).toHaveBeenNthCalledWith(2, "azure", "ada");
    // Selecting a model closes the panel and shows the bare model name.
    expect(screen.getByLabelText("LLM Model")).toHaveValue("ada");
  });

  it("should have a default value if passed", async () => {
    renderWithQuery(<ModelSelector currentModel="azure/ada" />);

    await waitFor(() => {
      expect(screen.getByTestId("llm-provider-input")).toHaveValue("Azure");
      expect(screen.getByLabelText("LLM Model")).toHaveValue("ada");
    });
  });

  it("should not render placeholder text on the closed field", () => {
    renderWithQuery(<ModelSelector />);

    const modelInput = screen.getByLabelText("LLM Model");

    expect(modelInput.getAttribute("placeholder") ?? "").toBe("");
  });

  it("selects provider and model with the keyboard", async () => {
    // Arrange
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderWithQuery(<ModelSelector onChange={onChange} />);

    // Act: filter to and commit the Azure provider with Enter; the panel
    // drills into Azure's models.
    await user.click(screen.getByLabelText("LLM Model"));
    await user.keyboard("azur{ArrowDown}{Enter}");

    // Assert
    expect(onChange).toHaveBeenNthCalledWith(1, "azure", null);

    // Act: filter and commit the first Azure model with the keyboard.
    await user.keyboard("ada{ArrowDown}{Enter}");

    // Assert
    expect(onChange).toHaveBeenNthCalledWith(2, "azure", "ada");
    expect(screen.getByLabelText("LLM Model")).toHaveValue("ada");
  });

  it("keeps the current selection when the panel closes without picking", async () => {
    // Arrange
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderWithQuery(
      <div>
        <ModelSelector currentModel="azure/ada" onChange={onChange} />
        <button type="button" data-testid="outside-button" />
      </div>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("llm-provider-input")).toHaveValue("Azure"),
    );

    // Act: open the panel, type a filter, then click away without picking.
    await user.click(screen.getByLabelText("LLM Model"));
    await user.keyboard("open");
    await user.click(screen.getByTestId("outside-button"));

    // Assert: neither the provider nor the model selection changes.
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByTestId("llm-provider-input")).toHaveValue("Azure");
    expect(screen.getByLabelText("LLM Model")).toHaveValue("ada");
  });

  it("keeps the current selection when Escape closes the panel", async () => {
    // Arrange
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderWithQuery(
      <ModelSelector currentModel="azure/ada" onChange={onChange} />,
    );
    await waitFor(() =>
      expect(screen.getByTestId("llm-provider-input")).toHaveValue("Azure"),
    );

    // Act: open the panel and dismiss it with Escape.
    await user.click(screen.getByLabelText("LLM Model"));
    await user.keyboard("{Escape}");

    // Assert: the panel is closed and the selection is untouched.
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByLabelText("LLM Model")).toHaveValue("ada");
    expect(screen.queryAllByRole("option")).toHaveLength(0);
  });

  it("returns to the provider list with the back button without changing the selection", async () => {
    // Arrange
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderWithQuery(
      <ModelSelector currentModel="azure/ada" onChange={onChange} />,
    );
    await waitFor(() =>
      expect(screen.getByTestId("llm-provider-input")).toHaveValue("Azure"),
    );

    // Act: the panel opens on the model step (provider already chosen).
    await user.click(screen.getByLabelText("LLM Model"));
    await user.click(screen.getByTestId("model-picker-back"));

    // Assert: providers are listed again and nothing was reported changed.
    expect(screen.getByText("OpenAI")).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByTestId("llm-provider-input")).toHaveValue("Azure");
  });

  it("offers a typed custom model that is not in the catalog", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderWithQuery(<ModelSelector onChange={onChange} />);

    await user.click(screen.getByLabelText("LLM Model"));
    await user.click(screen.getByTestId("provider-item-azure"));
    await user.keyboard("my-custom-model");

    await user.click(screen.getByTestId("model-picker-custom-option"));

    expect(onChange).toHaveBeenNthCalledWith(1, "azure", null);
    expect(onChange).toHaveBeenNthCalledWith(2, "azure", "my-custom-model");
    expect(screen.getByLabelText("LLM Model")).toHaveValue("my-custom-model");
  });

  it("renders a single field border on the combobox", () => {
    // Arrange / Act
    renderWithQuery(<ModelSelector />);

    // Assert
    const input = screen.getByTestId("llm-model-input");
    expect(input.className).toContain("border-0");
    expect(input.className).toContain("bg-transparent");
    expect(input.className).toContain("focus:ring-0");
    const group = input.closest('[data-slot="combo-box-input-group"]');
    expect(group?.className).toContain("border-control");
    expect(group?.className).toContain("focus-within:ring-1");
  });
});
