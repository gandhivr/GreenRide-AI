import { useEffect, useState } from "react";
import { API_BASE_URL } from "@/lib/ride-api";
import { authFetch } from "@/lib/auth-fetch";

/**
 * Reduce a stored document reference (`/api/documents/serve?file=x`, `/uploads/x`, bare name or a
 * full URL) to the bare file name the secure endpoint expects. Mirrors the backend logic.
 */
export function storedFileName(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) return "";
  const raw = value.trim();
  let candidate = raw;
  try {
    const url = new URL(raw, "http://local.invalid");
    candidate = url.searchParams.get("file") ?? url.pathname;
  } catch {
    candidate = raw.split("?")[0];
  }
  const base = candidate.split("\\").join("/").split("/").pop() ?? "";
  return base === "." || base === ".." ? "" : base;
}

export type SecureDocumentState =
  | { status: "idle" | "loading" | "unavailable"; url: null; contentType: null }
  | { status: "ready"; url: string; contentType: string };

const IDLE: SecureDocumentState = { status: "idle", url: null, contentType: null };

/**
 * Fetches a protected document with the admin's bearer token and exposes it as a short-lived
 * object URL. The file is never reachable through a public URL, and the object URL is revoked
 * as soon as the component unmounts or the target changes.
 */
export function useSecureDocument(
  file: string | null | undefined,
  subjectId: string | null | undefined,
  options: { audit?: boolean } = {},
): SecureDocumentState {
  const audit = !!options.audit;
  const [state, setState] = useState<SecureDocumentState>(IDLE);

  useEffect(() => {
    if (!file || !subjectId) {
      setState(IDLE);
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    setState({ status: "loading", url: null, contentType: null });

    (async () => {
      try {
        const qs = `file=${encodeURIComponent(file)}&subject=${encodeURIComponent(subjectId)}${audit ? "&audit=1" : ""}`;
        const res = await authFetch(`${API_BASE_URL}/documents/serve?${qs}`);
        if (!res.ok) throw new Error(String(res.status));
        const blob = await res.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setState({
          status: "ready",
          url: objectUrl,
          contentType: blob.type || res.headers.get("Content-Type") || "",
        });
      } catch {
        if (!cancelled) setState({ status: "unavailable", url: null, contentType: null });
      }
    })();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [file, subjectId, audit]);

  return state;
}
