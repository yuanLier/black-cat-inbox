import { emitTo, listen, type UnlistenFn } from "@tauri-apps/api/event";

const PET_FEEDBACK_EVENT = "pet-feedback";

export type PetFeedback =
  | { kind: "received" | "error" }
  | { kind: "found"; count: number }
  | { kind: "preview"; text: string };

export function listenToPetFeedback(onFeedback: (feedback: PetFeedback) => void): Promise<UnlistenFn> {
  return listen<PetFeedback>(PET_FEEDBACK_EVENT, (event) => onFeedback(event.payload));
}

export function sendPetFeedback(feedback: PetFeedback): Promise<void> {
  return emitTo("pet", PET_FEEDBACK_EVENT, feedback);
}
