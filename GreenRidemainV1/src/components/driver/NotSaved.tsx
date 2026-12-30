import { AlertTriangle } from "lucide-react";

/** Shown when a driver document step was not saved: the driver stays on the step and sees why. */
export function NotSaved({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-2xl bg-destructive/10 p-3.5 text-xs text-destructive"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <div>
        <span className="font-semibold">Not saved.</span>
        <p className="mt-0.5 opacity-90">{message}</p>
      </div>
    </div>
  );
}
