import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const events = vi.hoisted(() => ({
  listener: undefined as (() => void) | undefined,
  unlisten: vi.fn(),
}));

vi.mock("../modules/notes/noteEvents", () => ({
  listenToNotesChanged: vi.fn(async (listener: () => void) => {
    events.listener = listener;
    return events.unlisten;
  }),
}));

import { useNotesChangedRefresh } from "./useNotesChangedRefresh";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe("useNotesChangedRefresh", () => {
  beforeEach(() => {
    events.listener = undefined;
    events.unlisten.mockReset();
  });

  it("serializes refreshes and coalesces a burst into one trailing refresh", async () => {
    const first = deferred();
    const second = deferred();
    const onChanged = vi.fn()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
      .mockResolvedValue(undefined);
    renderHook(() => useNotesChangedRefresh(onChanged));
    await waitFor(() => expect(events.listener).toBeDefined());

    act(() => {
      events.listener?.();
      events.listener?.();
      events.listener?.();
    });
    expect(onChanged).toHaveBeenCalledTimes(1);

    await act(async () => {
      first.resolve();
      await first.promise;
    });
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(2));

    await act(async () => {
      second.resolve();
      await second.promise;
    });
    act(() => events.listener?.());
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(3));
  });

  it("unsubscribes when the component unmounts", async () => {
    const { unmount } = renderHook(() => useNotesChangedRefresh(vi.fn()));
    await waitFor(() => expect(events.listener).toBeDefined());

    unmount();

    expect(events.unlisten).toHaveBeenCalledOnce();
  });
});
