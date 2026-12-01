import { useState } from "react";
import { FileText, ImageOff, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { storedFileName, useSecureDocument } from "@/lib/secure-document";

/** state comes from the server: where the file is now (see DocumentStore on the backend). */
export type DriverDocument = {
  kind: string;
  label: string;
  file: string;
  state?: "stored" | "legacy" | "not_retained" | "missing";
};

function goneLabel(state: DriverDocument["state"]) {
  if (state === "not_retained") return "Deleted 30 days after the review decision";
  if (state === "missing") return "File missing: ask for a new upload";
  return null;
}

function isPdf(contentType: string | null, file: string) {
  return contentType === "application/pdf" || file.toLowerCase().endsWith(".pdf");
}

function Thumb({
  doc,
  subjectId,
  onOpen,
}: {
  doc: DriverDocument;
  subjectId: string;
  onOpen: () => void;
}) {
  const gone = goneLabel(doc.state);
  const state = useSecureDocument(gone ? null : doc.file, subjectId);
  const pdf = isPdf(state.contentType, doc.file);
  if (gone) {
    return (
      <div className="flex flex-col overflow-hidden rounded-xl border border-dashed border-border/60 bg-card text-left">
        <div className="grid h-24 w-full place-items-center bg-secondary/40 px-2 text-center">
          <span className="flex flex-col items-center gap-1 text-xs text-muted-foreground">
            <ImageOff className="h-5 w-5" /> {gone}
          </span>
        </div>
        <div className="px-2.5 py-1.5 text-xs font-medium">{doc.label}</div>
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={state.status !== "ready"}
      aria-label={`Open ${doc.label}`}
      className="group flex flex-col overflow-hidden rounded-xl border border-border/60 bg-card text-left transition hover:border-primary/50 disabled:cursor-not-allowed disabled:opacity-70"
    >
      <div className="grid h-24 w-full place-items-center bg-secondary/40">
        {state.status === "loading" || state.status === "idle" ? (
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        ) : state.status === "unavailable" ? (
          <span className="flex flex-col items-center gap-1 text-xs text-muted-foreground">
            <ImageOff className="h-5 w-5" /> Unavailable
          </span>
        ) : state.status !== "ready" ? null : pdf ? (
          <FileText className="h-8 w-8 text-muted-foreground" />
        ) : (
          <img src={state.url} alt={doc.label} className="h-full w-full object-cover" />
        )}
      </div>
      <div className="px-2.5 py-1.5 text-xs font-medium">{doc.label}</div>
    </button>
  );
}

function FullView({ doc, subjectId }: { doc: DriverDocument; subjectId: string }) {
  // Every admin view (thumbnail or full size) is recorded in the audit log by the server.
  const state = useSecureDocument(doc.file, subjectId, { audit: true });
  if (state.status === "unavailable")
    return <p className="p-6 text-center text-sm text-muted-foreground">Unavailable</p>;
  if (state.status !== "ready")
    return (
      <div className="grid h-64 place-items-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  return isPdf(state.contentType, doc.file) ? (
    <iframe src={state.url} title={doc.label} className="h-[70vh] w-full rounded-lg border" />
  ) : (
    <img
      src={state.url}
      alt={doc.label}
      className="mx-auto max-h-[70vh] rounded-lg object-contain"
    />
  );
}

/**
 * A single protected image (e.g. a student ID side) fetched with the admin's bearer token.
 * `stored` is whatever URL/name the record holds; `subjectId` is the owning user's id.
 */
export function SecureDocumentImage({
  stored,
  subjectId,
  alt,
  className,
}: {
  stored: unknown;
  subjectId: string | null | undefined;
  alt: string;
  className?: string;
}) {
  const file = storedFileName(stored);
  const state = useSecureDocument(file || null, subjectId, { audit: true });
  if (!file) return <p>{alt} unavailable</p>;
  if (state.status === "unavailable") return <p>{alt} unavailable</p>;
  if (state.status !== "ready")
    return (
      <div className="grid h-24 place-items-center">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  return <img src={state.url} alt={alt} className={className} />;
}

/** Thumbnail grid of a driver's uploaded documents; each opens full-size in a dialog. */
export function DocumentViewer({
  documents,
  subjectId,
}: {
  documents: DriverDocument[];
  subjectId: string;
}) {
  const [open, setOpen] = useState<DriverDocument | null>(null);

  if (!documents.length) {
    return (
      <p className="rounded-xl border border-dashed border-border/60 p-4 text-center text-sm text-muted-foreground">
        Not uploaded
      </p>
    );
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {documents.map((doc) => (
          <Thumb
            key={`${doc.kind}:${doc.file}`}
            doc={doc}
            subjectId={subjectId}
            onOpen={() => setOpen(doc)}
          />
        ))}
      </div>
      <Dialog open={!!open} onOpenChange={(next) => !next && setOpen(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{open?.label}</DialogTitle>
            <DialogDescription>Viewing is recorded in the audit log.</DialogDescription>
          </DialogHeader>
          {open ? <FullView doc={open} subjectId={subjectId} /> : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
