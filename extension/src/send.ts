import { ApiError, MAX_CONTENT_LENGTH, getSpace, sendText } from "./api.js";
import { addClip } from "./storage.js";
import type { SendOutcome, Space } from "./types.js";

export function describeSendError(err: unknown): string {
  if (!(err instanceof ApiError)) return "Couldn't send. Try again";
  if (err.status === 401) return "Log in to Kliboard to send from this computer";
  if (err.requiresPassword) return "This space is private. Open it on Kliboard and enter the password first";
  if (err.status === 404) return "This space no longer exists. Link it again";
  if (err.status === 429) return "Too many sends in the last hour. Try again later";
  return err.message;
}

export async function sendToSpace(name: string, text: string, known?: Space): Promise<SendOutcome & { space?: Space }> {
  if (!text.trim()) return { ok: false, message: "There's no text on the clipboard" };
  if (text.length > MAX_CONTENT_LENGTH) {
    return { ok: false, message: `That's too long to send (max ${MAX_CONTENT_LENGTH.toLocaleString()} characters)` };
  }
  try {
    const space = known ?? (await getSpace(name));
    const saved = await sendText(space, text);
    await addClip(text, "sent");
    return { ok: true, space: { ...space, ...saved } };
  } catch (err) {
    return { ok: false, message: describeSendError(err) };
  }
}
