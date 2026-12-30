import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { __resetMemoryServiceForTests } from "#/api/memory-service/memory-service";
import { MEMORY_STORAGE_KEY } from "#/api/memory-service/memory-store";
import { MemorySettingsScreen } from "./memory-settings";

beforeEach(() => {
  window.localStorage.clear();
  __resetMemoryServiceForTests();
});

function remember(text: string, pinned = false) {
  fireEvent.change(screen.getByTestId("memory-remember-input"), {
    target: { value: text },
  });
  if (pinned) {
    fireEvent.click(screen.getByTestId("memory-pin-toggle"));
  }
  fireEvent.click(screen.getByTestId("memory-remember-button"));
}

describe("MemorySettingsScreen", () => {
  it("starts empty, remembers a daily note, and finds it by search", () => {
    render(<MemorySettingsScreen />);
    expect(screen.getByTestId("memory-empty")).toBeInTheDocument();

    remember("จำไว้ว่าชอบกาแฟเย็น");

    expect(screen.getByText("จำไว้ว่าชอบกาแฟเย็น")).toBeInTheDocument();
    expect(window.localStorage.getItem(MEMORY_STORAGE_KEY)).toContain(
      "กาแฟเย็น",
    );

    const search = screen.getByTestId("memory-search-input");
    fireEvent.change(search, { target: { value: "กาแฟ" } });
    expect(screen.getByText(/กาแฟเย็น/)).toBeInTheDocument();

    fireEvent.change(search, { target: { value: "ชาเขียว" } });
    expect(screen.getByTestId("memory-no-results")).toBeInTheDocument();
  });

  it("pins a note into MEMORY.md", () => {
    render(<MemorySettingsScreen />);
    remember("ชอบตอบสั้นๆ", true);

    expect(screen.getByText("MEMORY$PINNED")).toBeInTheDocument();
    expect(screen.getByText("ชอบตอบสั้นๆ")).toBeInTheDocument();
    expect(screen.getByText("MEMORY.md")).toBeInTheDocument();
  });

  it("edits a note inline and deletes it after confirmation", () => {
    render(<MemorySettingsScreen />);
    remember("ข้อความเดิม");

    fireEvent.click(screen.getByRole("button", { name: "BUTTON$EDIT" }));
    fireEvent.change(screen.getByTestId("memory-entry-textarea"), {
      target: { value: "ข้อความใหม่" },
    });
    fireEvent.click(screen.getByTestId("memory-entry-save"));
    expect(screen.getByText("ข้อความใหม่")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "BUTTON$DELETE" }));
    const deleteButtons = screen.getAllByRole("button", {
      name: "BUTTON$DELETE",
    });
    fireEvent.click(deleteButtons[deleteButtons.length - 1]);

    expect(screen.queryByText("ข้อความใหม่")).not.toBeInTheDocument();
    expect(screen.getByTestId("memory-empty")).toBeInTheDocument();
  });
});
