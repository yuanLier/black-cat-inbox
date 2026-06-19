import { invoke as tauriInvoke } from "@tauri-apps/api/core";

/**
 * Typed wrapper around @tauri-apps/api/core invoke.
 *
 * Throws if the Tauri runtime is unavailable — this app is not designed
 * to run in a browser. There is no localStorage fallback.
 */
export async function invoke<T>(
  command: string,
  args?: Record<string, unknown>,
): Promise<T> {
  return tauriInvoke<T>(command, args);
}
