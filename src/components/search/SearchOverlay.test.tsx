import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SearchOverlay } from "./SearchOverlay";
import type { SearchResult } from "../../modules/search/searchTypes";

const mkResult = (overrides: Partial<SearchResult> = {}): SearchResult => ({
  note: {
    id: "test-1",
    createdAt: "2026-06-19T10:00:00+08:00",
    updatedAt: "2026-06-19T10:00:00+08:00",
    rawText: "测试纸条内容",
    source: "quick_capture",
    isFavorite: false,
    isDeleted: false,
    digestStatus: "undigested",
    ...overrides.note,
  },
  score: 0.9,
  matchReason: "原文命中",
  snippet: "测试纸条内容",
  ...overrides,
});

describe("SearchOverlay", () => {
  it("renders input when open", () => {
    render(
      <SearchOverlay
        open
        initialQuery=""
        results={[]}
        onClose={vi.fn()}
        onQueryChange={vi.fn()}
        onOpenResult={vi.fn()}
      />,
    );
    expect(screen.getByPlaceholderText("想找哪张纸条？猫猫帮你看看～")).toBeDefined();
  });

  it("can defer focus until the native window reports focus", async () => {
    const commonProps = {
      open: true,
      initialQuery: "",
      results: [],
      onClose: vi.fn(),
      onQueryChange: vi.fn(),
      onOpenResult: vi.fn(),
      focusOnOpen: false,
    };
    const { rerender } = render(
      <SearchOverlay {...commonProps} focusRequest={0} />,
    );
    const input = screen.getByPlaceholderText("想找哪张纸条？猫猫帮你看看～");
    expect(input).not.toHaveFocus();

    rerender(<SearchOverlay {...commonProps} focusRequest={1} />);

    await waitFor(() => expect(input).toHaveFocus());
  });

  it("closes on Escape", async () => {
    const onClose = vi.fn();
    render(
      <SearchOverlay
        open
        initialQuery=""
        results={[]}
        onClose={onClose}
        onQueryChange={vi.fn()}
        onOpenResult={vi.fn()}
      />,
    );

    const input = screen.getByPlaceholderText("想找哪张纸条？猫猫帮你看看～");
    await userEvent.type(input, "{Escape}");

    expect(onClose).toHaveBeenCalled();
  });

  it("calls onQueryChange after debounce", async () => {
    const onQueryChange = vi.fn();
    render(
      <SearchOverlay
        open
        initialQuery=""
        results={[]}
        onClose={vi.fn()}
        onQueryChange={onQueryChange}
        onOpenResult={vi.fn()}
      />,
    );

    const input = screen.getByPlaceholderText("想找哪张纸条？猫猫帮你看看～");
    await userEvent.type(input, "测试");

    await waitFor(
      () => {
        expect(onQueryChange).toHaveBeenCalledWith("测试");
      },
      { timeout: 500 },
    );
  });

  it("renders search results", () => {
    const results = [mkResult({ snippet: "匹配的纸条" })];
    render(
      <SearchOverlay
        open
        initialQuery="纸条"
        results={results}
        onClose={vi.fn()}
        onQueryChange={vi.fn()}
        onOpenResult={vi.fn()}
      />,
    );
    expect(screen.getByText("匹配的纸条")).toBeDefined();
  });

  it("renders topic and tag match reasons", () => {
    const topicResult = mkResult({
      note: { ...mkResult().note, id: "topic-hit" },
      snippet: "主题召回的纸条",
      matchReason: "主题命中",
    });
    const tagResult = mkResult({
      note: { ...mkResult().note, id: "tag-hit" },
      snippet: "标签召回的纸条",
      matchReason: "标签命中",
    });
    render(
      <SearchOverlay
        open
        initialQuery="视频"
        results={[topicResult, tagResult]}
        onClose={vi.fn()}
        onQueryChange={vi.fn()}
        onOpenResult={vi.fn()}
      />,
    );

    expect(screen.getByText("主题命中")).toBeInTheDocument();
    expect(screen.getByText("标签命中")).toBeInTheDocument();
  });

  it("shows empty state when no results for query", () => {
    render(
      <SearchOverlay
        open
        initialQuery="找不到的线索"
        results={[]}
        onClose={vi.fn()}
        onQueryChange={vi.fn()}
        onOpenResult={vi.fn()}
      />,
    );

    expect(screen.getByText("没找到特别像的纸条。")).toBeInTheDocument();
  });

  it("opens result on Enter", async () => {
    const onOpenResult = vi.fn();
    const result = mkResult({ snippet: "目标纸条" });
    render(
      <SearchOverlay
        open
        initialQuery="目标"
        results={[result]}
        onClose={vi.fn()}
        onQueryChange={vi.fn()}
        onOpenResult={onOpenResult}
      />,
    );

    const input = screen.getByPlaceholderText("想找哪张纸条？猫猫帮你看看～");
    await userEvent.type(input, "{Enter}");

    expect(onOpenResult).toHaveBeenCalledWith(result);
  });

  it("navigates results with arrow keys", async () => {
    const r1 = mkResult({ note: { ...mkResult().note, id: "note-1" }, snippet: "第一" });
    const r2 = mkResult({ note: { ...mkResult().note, id: "note-2" }, snippet: "第二" });
    render(
      <SearchOverlay
        open
        initialQuery="纸条"
        results={[r1, r2]}
        onClose={vi.fn()}
        onQueryChange={vi.fn()}
        onOpenResult={vi.fn()}
      />,
    );

    const input = screen.getByPlaceholderText("想找哪张纸条？猫猫帮你看看～");
    await userEvent.type(input, "{ArrowDown}");

    const secondResult = screen.getByText("第二").closest("button");
    expect(secondResult).toHaveClass("is-selected");
  });

  it("keeps the keyboard-selected result in view", async () => {
    const scrollIntoView = vi.fn();
    const originalScrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrollIntoView;
    const results = Array.from({ length: 6 }, (_, index) => mkResult({
      note: { ...mkResult().note, id: `note-${index + 1}` },
      snippet: `第 ${index + 1} 张`,
    }));

    try {
      render(
        <SearchOverlay
          open
          initialQuery="纸条"
          results={results}
          onClose={vi.fn()}
          onQueryChange={vi.fn()}
          onOpenResult={vi.fn()}
        />,
      );

      const input = screen.getByPlaceholderText("想找哪张纸条？猫猫帮你看看～");
      await userEvent.type(input, "{ArrowDown}{ArrowDown}{ArrowDown}");

      const fourthResult = screen.getByText("第 4 张").closest("button");
      expect(fourthResult).toHaveClass("is-selected");
      expect(scrollIntoView).toHaveBeenLastCalledWith({ block: "nearest" });
    } finally {
      Element.prototype.scrollIntoView = originalScrollIntoView;
    }
  });
});
