import { beforeEach, describe, expect, it, vi } from "vitest";

const eventApi = vi.hoisted(() => ({
  emitTo: vi.fn(),
  listen: vi.fn(),
}));

vi.mock("@tauri-apps/api/event", () => eventApi);

import { listenToPetFeedback, sendPetFeedback } from "./petActionEvents";

describe("petActionEvents", () => {
  beforeEach(() => {
    eventApi.emitTo.mockReset();
    eventApi.emitTo.mockResolvedValue(undefined);
    eventApi.listen.mockReset();
    eventApi.listen.mockResolvedValue(vi.fn());
  });

  it("uses a targeted event for pet feedback", async () => {
    const onFeedback = vi.fn();
    await listenToPetFeedback(onFeedback);
    await sendPetFeedback({ kind: "received" });

    expect(eventApi.listen).toHaveBeenCalledWith("pet-feedback", expect.any(Function));
    expect(eventApi.emitTo).toHaveBeenCalledWith("pet", "pet-feedback", { kind: "received" });
  });
});
