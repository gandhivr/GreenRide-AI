/**
 * What a driver document upload page (student ID, driving licence, vehicle RC) shows after the
 * server answers:
 * - a successful upload with the fields OCR read: fill them into the form ("extracted");
 * - a successful upload that OCR could not read: ask the driver to type the details ("unread");
 * - any other answer: the document was refused or not saved, so show the server's reason (a
 *   reviewer's rejection, a revocation, storage full, wrong file type, ...) and never the
 *   "enter your details manually" prompt, which would suggest the document was accepted ("error").
 */
export type UploadOutcome =
  | { kind: "extracted"; extracted: Record<string, unknown> }
  | { kind: "unread" }
  | { kind: "error"; message: string };

type ResponseLike = { ok: boolean; status: number; json: () => Promise<unknown> };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Used when the server's answer carries no message of its own (e.g. a proxy's HTML error page). */
function fallbackMessage(status: number): string {
  if (status === 401)
    return "You are not signed in, or your session has expired. Please sign in again and upload the document again.";
  if (status === 413) return "This file is too large to upload. Please choose a smaller photo.";
  if (status === 415)
    return "This file type is not accepted. Please upload a JPG, PNG or WEBP photo.";
  return `The upload failed (error ${status}). Please try again.`;
}

export async function readUploadResponse(res: ResponseLike): Promise<UploadOutcome> {
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const message = isRecord(body) && typeof body.message === "string" ? body.message.trim() : "";
    return { kind: "error", message: message || fallbackMessage(res.status) };
  }
  const data = isRecord(body) && isRecord(body.data) ? body.data : null;
  if (data && isRecord(data.extracted)) return { kind: "extracted", extracted: data.extracted };
  return { kind: "unread" };
}

/** No answer from the server (offline, connection dropped): the upload cannot be assumed to have worked. */
export const UPLOAD_NOT_SENT =
  "The upload could not be completed because the connection to the server failed. Check your connection and try again.";

/** A field OCR read, or "" when it read nothing usable. */
export function extractedText(extracted: Record<string, unknown>, key: string): string {
  const value = extracted[key];
  return typeof value === "string" ? value.trim() : "";
}
