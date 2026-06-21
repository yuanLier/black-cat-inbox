import { describe, expect, it, vi } from "vitest";

const listen = vi.hoisted(() => vi.fn());

vi.mock("@tauri-apps/api/event", () => ({ listen }));

import { listenToNotesChanged } from "./noteEvents";

describe("note events", () => {
  it("订阅跨窗口的纸条变更事件", async () => {
    const onChanged = vi.fn();
    const unlisten = vi.fn();
    listen.mockResolvedValue(unlisten);

    await expect(listenToNotesChanged(onChanged)).resolves.toBe(unlisten);
    expect(listen).toHaveBeenCalledWith("notes-changed", onChanged);
  });
});
