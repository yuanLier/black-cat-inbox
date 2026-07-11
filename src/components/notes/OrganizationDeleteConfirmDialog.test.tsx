import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { OrganizationDeleteConfirmDialog } from "./OrganizationDeleteConfirmDialog";

describe("OrganizationDeleteConfirmDialog", () => {
  it("confirms deleting tags without implying that notes are deleted", async () => {
    const onConfirm = vi.fn();
    render(<OrganizationDeleteConfirmDialog open kind="tags" intent="items" busy={false} onCancel={vi.fn()} onConfirm={onConfirm} />);

    expect(screen.getByRole("dialog", { name: "标签删除确认" })).toBeInTheDocument();
    expect(screen.getByText("这些标签会从相关纸条上移除，但不会删除纸条。")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "确认删除" }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it("uses the unclassified copy when deleting topics", () => {
    render(<OrganizationDeleteConfirmDialog open kind="topics" intent="items" busy={false} onCancel={vi.fn()} onConfirm={vi.fn()} />);
    expect(screen.getByText("相关纸条会回到未归类，但不会被删除。")).toBeInTheDocument();
  });

  it("distinguishes empty-item cleanup and supports cancellation", async () => {
    const onCancel = vi.fn();
    render(<OrganizationDeleteConfirmDialog open kind="topics" intent="empty" busy={false} onCancel={onCancel} onConfirm={vi.fn()} />);

    expect(screen.getByRole("heading", { name: "删除空主题？" })).toBeInTheDocument();
    expect(screen.getByText("这些主题没有关联任何纸条，删除后不会影响纸条。")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("does not render while closed", () => {
    render(<OrganizationDeleteConfirmDialog open={false} kind="tags" intent="items" busy={false} onCancel={vi.fn()} onConfirm={vi.fn()} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
