import { sendPetFeedback, type PetFeedback } from "../modules/pet/petActionEvents";

export async function reportPetFeedback(feedback: PetFeedback) {
  try {
    await sendPetFeedback(feedback);
  } catch {
    // Feedback only drives the desktop pet bubble; it must not affect the
    // primary capture/search flow.
  }
}
