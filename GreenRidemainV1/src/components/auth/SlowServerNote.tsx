import { useEffect, useState } from "react";
import { LiveStatus } from "@/components/a11y/LiveRegion";

const SHOW_AFTER_MS = 4000;

/** Explains a long wait while the API starts up (see lib/wake-server.ts). Hidden for normal, fast requests. */
export function SlowServerNote({ active }: { active: boolean }) {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => setSlow(true), SHOW_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [active]);

  if (!slow) return null;
  return (
    <LiveStatus className="rounded-xl border border-primary/30 bg-emerald-soft p-3 text-xs text-foreground">
      The server is starting up. This can take up to a minute the first time. Please keep this
      screen open.
    </LiveStatus>
  );
}
