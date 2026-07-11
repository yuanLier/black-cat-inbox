import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OrganizationManagementDialog } from "./OrganizationManagementDialog";

const items = [
  { id: "tag-video", name: "视频", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 3 },
  { id: "tag-book", name: "读书", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
];

const itemsWithEmpty = [
  ...items,
  { id: "tag-empty", name: "空标签", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 0 },
];

describe("OrganizationManagementDialog", () => {
  it("renames an item with the edited name", async () => {
    const onRename = vi.fn();
    render(
      <OrganizationManagementDialog
        open
        kind="tags"
        items={items}
        busy={false}
        onClose={vi.fn()}
        onRename={onRename}
        onDelete={vi.fn()}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "重命名标签 视频" }));
    await userEvent.clear(screen.getByLabelText("标签名称 视频"));
    await userEvent.type(screen.getByLabelText("标签名称 视频"), "剪辑");
    await userEvent.click(screen.getByRole("button", { name: "重命名标签 视频" }));

    expect(onRename).toHaveBeenCalledWith("tag-video", "剪辑");
    expect(screen.getAllByText("重命名").length).toBeGreaterThan(0);
    expect(screen.getAllByText("删除").length).toBeGreaterThan(0);
  });

  it("selects multiple items and deletes them together", async () => {
    const onDelete = vi.fn();
    render(
      <OrganizationManagementDialog
        open
        kind="tags"
        items={items}
        busy={false}
        onClose={vi.fn()}
        onRename={vi.fn()}
        onDelete={onDelete}
      />,
    );

    await userEvent.click(screen.getByLabelText("选择标签 视频"));
    await userEvent.click(screen.getByLabelText("选择标签 读书"));
    await userEvent.click(screen.getByRole("button", { name: "删除标签" }));

    expect(onDelete).toHaveBeenCalledWith(["tag-video", "tag-book"], "items");
  });

  it("keeps the selection controls in the dialog flow before the scroll list", async () => {
    render(
      <OrganizationManagementDialog
        open
        kind="tags"
        items={items}
        busy={false}
        onClose={vi.fn()}
        onRename={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    const dialog = screen.getByRole("dialog", { name: "标签管理弹窗" });
    const selectAll = screen.getByRole("button", { name: "全选" });
    const list = dialog.querySelector(".management-list");
    expect(selectAll).toBeInTheDocument();
    expect(list).toBeInTheDocument();
    expect(selectAll.compareDocumentPosition(list!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    await userEvent.click(screen.getByLabelText("选择标签 视频"));
    const selectionbar = dialog.querySelector(".management-selectionbar");
    expect(selectionbar).toBeInTheDocument();
    expect(selectionbar!.compareDocumentPosition(list!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("filters by name and empty-only state", async () => {
    render(
      <OrganizationManagementDialog
        open
        kind="tags"
        items={itemsWithEmpty}
        busy={false}
        onClose={vi.fn()}
        onRename={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    await userEvent.type(screen.getByPlaceholderText("搜索标签"), "读");
    expect(screen.getByText("读书")).toBeInTheDocument();
    expect(screen.queryByText("视频")).not.toBeInTheDocument();

    await userEvent.clear(screen.getByPlaceholderText("搜索标签"));
    await userEvent.click(screen.getByRole("button", { name: "空标签 1" }));
    expect(screen.getByLabelText("选择标签 空标签")).toBeInTheDocument();
    expect(screen.queryByText("读书")).not.toBeInTheDocument();
  });

  it("deletes one item and cleans empty items", async () => {
    const onDelete = vi.fn();
    render(
      <OrganizationManagementDialog
        open
        kind="tags"
        items={itemsWithEmpty}
        busy={false}
        onClose={vi.fn()}
        onRename={vi.fn()}
        onDelete={onDelete}
      />,
    );

    expect(screen.getByRole("button", { name: "空标签 1" })).toBeInTheDocument();
    expect(screen.queryByText("发现 1 个空标签")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "删除标签 视频" }));
    expect(onDelete).toHaveBeenCalledWith(["tag-video"], "items");

    await userEvent.click(screen.getByRole("button", { name: "清理空标签" }));
    expect(onDelete).toHaveBeenLastCalledWith(["tag-empty"], "empty");
  });

  it("keeps filter state when the item list changes after deletion", async () => {
    const { rerender } = render(
      <OrganizationManagementDialog
        open
        kind="tags"
        items={itemsWithEmpty}
        busy={false}
        onClose={vi.fn()}
        onRename={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "空标签 1" }));
    expect(screen.getByLabelText("选择标签 空标签")).toBeInTheDocument();

    rerender(
      <OrganizationManagementDialog
        open
        kind="tags"
        items={items}
        busy={false}
        onClose={vi.fn()}
        onRename={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "空标签 0" }).getAttribute("data-active")).toBe("true");
    expect(screen.queryByText("发现 0 个空标签")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "清理空标签" })).toBeDisabled();
    expect(screen.getByText("没有匹配的标签。")).toBeInTheDocument();
  });

  it("cancels a pending rename draft", async () => {
    render(
      <OrganizationManagementDialog
        open
        kind="tags"
        items={items}
        busy={false}
        onClose={vi.fn()}
        onRename={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "重命名标签 视频" }));
    await userEvent.clear(screen.getByLabelText("标签名称 视频"));
    await userEvent.type(screen.getByLabelText("标签名称 视频"), "剪辑");
    await userEvent.click(screen.getByRole("button", { name: "取消重命名标签 视频" }));

    expect(screen.queryByLabelText("标签名称 视频")).not.toBeInTheDocument();
    expect(screen.getByText("视频")).toBeInTheDocument();
  });

  it("renders topic copy and empty state", () => {
    render(
      <OrganizationManagementDialog
        open
        kind="topics"
        items={[]}
        busy={false}
        onClose={vi.fn()}
        onRename={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByRole("dialog", { name: "主题管理弹窗" })).toBeInTheDocument();
    expect(screen.getByText("还没有主题。")).toBeInTheDocument();
  });

  it("opens from a closed state without changing hook order", () => {
    const { rerender } = render(
      <OrganizationManagementDialog
        open={false}
        kind="topics"
        items={itemsWithEmpty}
        busy={false}
        onClose={vi.fn()}
        onRename={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    rerender(
      <OrganizationManagementDialog
        open
        kind="topics"
        items={itemsWithEmpty}
        busy={false}
        onClose={vi.fn()}
        onRename={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByRole("dialog", { name: "主题管理弹窗" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "空主题 1" })).toBeInTheDocument();
  });

  it("does not render when closed", () => {
    render(
      <OrganizationManagementDialog
        open={false}
        kind="tags"
        items={items}
        busy={false}
        onClose={vi.fn()}
        onRename={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.queryByRole("dialog", { name: "标签管理弹窗" })).not.toBeInTheDocument();
  });
});
