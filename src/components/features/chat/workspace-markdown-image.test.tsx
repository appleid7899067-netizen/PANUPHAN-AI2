import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ChatMessage } from "./chat-message";

const BASE_URL =
  "http://agent.example:8000/api/conversations/conv-1/workspace/";

const mocks = vi.hoisted(() => ({
  baseUrl: null as string | null,
}));

vi.mock("#/hooks/query/use-workspace-session", () => ({
  useWorkspaceSession: () => ({
    data: mocks.baseUrl ? { baseUrl: mocks.baseUrl } : null,
    isLoading: false,
    isError: false,
    error: null,
  }),
}));

vi.mock("#/hooks/query/use-active-conversation", () => ({
  useActiveConversation: () => ({
    data: { workspace: { working_dir: "/workspace/project" } },
  }),
}));

function renderAgentMessage(message: string) {
  return render(<ChatMessage type="agent" message={message} />);
}

function renderedImageSrc(): string | null {
  return screen.getByTestId("workspace-markdown-image").getAttribute("src");
}

describe("agent markdown images in chat bubbles", () => {
  beforeEach(() => {
    mocks.baseUrl = BASE_URL;
  });

  it("rewrites an absolute working-dir path onto the workspace fileserver", () => {
    renderAgentMessage("![cat](/workspace/project/images/cat.png)");

    expect(renderedImageSrc()).toBe(`${BASE_URL}images/cat.png`);
  });

  it("rewrites a workspace-relative path onto the workspace fileserver", () => {
    renderAgentMessage("![cat](images/cat.png)");

    expect(renderedImageSrc()).toBe(`${BASE_URL}images/cat.png`);
  });

  it("rewrites a file:// image URL onto the workspace fileserver", () => {
    renderAgentMessage("![cat](file:///workspace/project/images/cat.png)");

    expect(renderedImageSrc()).toBe(`${BASE_URL}images/cat.png`);
  });

  it("leaves remote image URLs untouched", () => {
    renderAgentMessage("![cat](https://example.com/cat.png)");

    expect(renderedImageSrc()).toBe("https://example.com/cat.png");
  });

  it("falls back to the bare path before a workspace session exists", () => {
    mocks.baseUrl = null;

    renderAgentMessage("![cat](/workspace/project/images/cat.png)");

    expect(renderedImageSrc()).toBe("/workspace/project/images/cat.png");
  });
});
