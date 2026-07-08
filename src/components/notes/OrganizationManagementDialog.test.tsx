import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OrganizationManagementDialog } from "./OrganizationManagementDialog";

const items = [
  { id: "tag-video", name: "视频", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 3 },
  { id: "tag-book", name: "读书", createdAt: "2026-07-08T00:00:00Z", updatedAt: "2026-07-08T00:00:00Z", noteCount: 1 },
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

    await userEvent.clear(screen.getByLabelText("标签名称 视频"));
    await userEvent.type(screen.getByLabelText("标签名称 视频"), "剪辑");
    await userEvent.click(screen.getByRole("button", { name: "重命名标签 视频" }));

    expect(onRename).toHaveBeenCalledWith("tag-video", "剪辑");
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
    await userEvent.click(screen.getByRole("button", { name: "删除选中标签" }));

    expect(onDelete).toHaveBeenCalledWith(["tag-video", "tag-book"]);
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
