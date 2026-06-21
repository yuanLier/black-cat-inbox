import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CaptureOverlay } from "./CaptureOverlay";

describe("CaptureOverlay", () => {
  it("renders input when open", () => {
    render(
      <CaptureOverlay open onClose={vi.fn()} onSubmit={vi.fn()} />,
    );
    expect(screen.getByRole("dialog", { name: "喂猫猫输入浮层" })).toBeDefined();
    expect(screen.getByPlaceholderText("想到什么，就喂给猫猫吧！")).toBeDefined();
  });

  it("renders nothing when closed", () => {
    const { container } = render(
      <CaptureOverlay open={false} onClose={vi.fn()} onSubmit={vi.fn()} />,
    );
    expect(container.innerHTML).toBe("");
  });

  it("can defer focus until the native window reports focus", async () => {
    const { rerender } = render(
      <CaptureOverlay
        open
        onClose={vi.fn()}
        onSubmit={vi.fn()}
        focusOnOpen={false}
        focusRequest={0}
      />,
    );
    const textarea = screen.getByPlaceholderText("想到什么，就喂给猫猫吧！");
    expect(textarea).not.toHaveFocus();

    rerender(
      <CaptureOverlay
        open
        onClose={vi.fn()}
        onSubmit={vi.fn()}
        focusOnOpen={false}
        focusRequest={1}
      />,
    );

    await waitFor(() => expect(textarea).toHaveFocus());
  });

  it("calls onSubmit with trimmed text", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <CaptureOverlay open onClose={vi.fn()} onSubmit={onSubmit} />,
    );

    const textarea = screen.getByPlaceholderText("想到什么，就喂给猫猫吧！");
    await userEvent.type(textarea, "新灵感");

    const submitBtn = screen.getByRole("button", { name: "收下" });
    await userEvent.click(submitBtn);

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith("新灵感");
    });
  });

  it("disables duplicate submissions while saving", async () => {
    let finishSaving: (() => void) | undefined;
    const onSubmit = vi.fn(() => new Promise<void>((resolve) => {
      finishSaving = resolve;
    }));
    render(
      <CaptureOverlay open onClose={vi.fn()} onSubmit={onSubmit} />,
    );

    await userEvent.type(screen.getByPlaceholderText("想到什么，就喂给猫猫吧！"), "只保存一次");
    const submitBtn = screen.getByRole("button", { name: "收下" });
    await userEvent.click(submitBtn);

    expect(screen.getByRole("button", { name: "保存中" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "保存中" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);

    finishSaving?.();
    await waitFor(() => expect(screen.getByRole("button", { name: "收下" })).toBeEnabled());
  });

  it("closes on Escape", async () => {
    const onClose = vi.fn();
    render(
      <CaptureOverlay open onClose={onClose} onSubmit={vi.fn()} />,
    );

    const textarea = screen.getByPlaceholderText("想到什么，就喂给猫猫吧！");
    await userEvent.type(textarea, "{Escape}");

    expect(onClose).toHaveBeenCalled();
  });

  it("submits on Cmd+Enter", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <CaptureOverlay open onClose={vi.fn()} onSubmit={onSubmit} />,
    );

    const textarea = screen.getByPlaceholderText("想到什么，就喂给猫猫吧！");
    await userEvent.type(textarea, "一条灵感{Meta>}{Enter}{/Meta}");

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith("一条灵感");
    });
  });

  it("closes on backdrop click", async () => {
    const onClose = vi.fn();
    render(
      <CaptureOverlay open onClose={onClose} onSubmit={vi.fn()} />,
    );

    const backdrop = screen.getByRole("presentation");
    await userEvent.click(backdrop);

    expect(onClose).toHaveBeenCalled();
  });
});
