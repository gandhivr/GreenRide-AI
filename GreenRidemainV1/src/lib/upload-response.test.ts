import { test } from "node:test";
import assert from "node:assert/strict";
import { readUploadResponse, extractedText, UPLOAD_NOT_SENT } from "./upload-response.ts";

// Driver document uploads (student ID, licence, RC): a refused or failed upload shows the server's
// reason. Only a successful upload that could not be read asks the driver to type the details.

const response = (status: number, body: unknown) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});
const unparseable = (status: number) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async (): Promise<unknown> => {
    throw new SyntaxError("Unexpected token < in JSON");
  },
});

test("a successful upload with extracted fields fills the form", async () => {
  const extracted = { enrollmentNumber: "SYN12345678", studentName: "Synthetic Student" };
  assert.deepEqual(
    await readUploadResponse(response(200, { success: true, data: { extracted } })),
    { kind: "extracted", extracted },
  );
});

test("a successful upload that could not be read asks for manual entry", async () => {
  assert.deepEqual(await readUploadResponse(response(200, { success: true, data: {} })), {
    kind: "unread",
  });
  assert.deepEqual(await readUploadResponse(response(200, { success: true })), { kind: "unread" });
  assert.deepEqual(await readUploadResponse(unparseable(200)), { kind: "unread" });
});

test("a rejected or revoked driver sees the server's reason, not the OCR-failed prompt", async () => {
  const rejected =
    "A reviewer rejected this driver application (Photo unreadable). Contact support to request a review.";
  assert.deepEqual(await readUploadResponse(response(403, { success: false, message: rejected })), {
    kind: "error",
    message: rejected,
  });
  const revoked =
    "Your driver access was revoked by the GreenRide team. Contact support to request a review.";
  assert.deepEqual(await readUploadResponse(response(403, { success: false, message: revoked })), {
    kind: "error",
    message: revoked,
  });
});

test("storage full, a refused PDF and server errors show the server's message", async () => {
  const full =
    "Document uploads are paused because private storage is full. An administrator has been told; please try again later.";
  assert.deepEqual(await readUploadResponse(response(503, { success: false, message: full })), {
    kind: "error",
    message: full,
  });
  const pdf =
    "Please upload a photo (JPG, PNG or WEBP) of the document. PDFs are not accepted because they can carry hidden location data.";
  assert.deepEqual(await readUploadResponse(response(415, { success: false, message: pdf })), {
    kind: "error",
    message: pdf,
  });
  assert.deepEqual(
    await readUploadResponse(response(500, { success: false, message: "File too large" })),
    { kind: "error", message: "File too large" },
  );
});

test("an error response is never treated as a read document, even if it carries data", async () => {
  const r = await readUploadResponse(
    response(409, {
      success: false,
      message: "Try again.",
      data: { extracted: { licenseNumber: "X" } },
    }),
  );
  assert.deepEqual(r, { kind: "error", message: "Try again." });
});

test("an error without a usable message gets a plain explanation by status", async () => {
  const tooLarge = await readUploadResponse(unparseable(413));
  assert.equal(tooLarge.kind, "error");
  assert.match(tooLarge.kind === "error" ? tooLarge.message : "", /too large/i);

  const wrongType = await readUploadResponse(response(415, { success: false }));
  assert.match(wrongType.kind === "error" ? wrongType.message : "", /JPG, PNG or WEBP/);

  const signedOut = await readUploadResponse(response(401, { success: false, message: "" }));
  assert.match(signedOut.kind === "error" ? signedOut.message : "", /sign in again/i);

  const other = await readUploadResponse(response(502, "<html>Bad Gateway</html>"));
  assert.deepEqual(other, {
    kind: "error",
    message: "The upload failed (error 502). Please try again.",
  });
});

test("a request that got no answer has its own message", () => {
  assert.match(UPLOAD_NOT_SENT, /could not be completed.*connection/i);
});

test("extractedText reads only non-empty strings", () => {
  const ext = { a: " GJ01 ", b: 42, c: null, d: "" };
  assert.equal(extractedText(ext, "a"), "GJ01");
  assert.equal(extractedText(ext, "b"), "");
  assert.equal(extractedText(ext, "c"), "");
  assert.equal(extractedText(ext, "d"), "");
  assert.equal(extractedText(ext, "missing"), "");
});
