import { useEffect, useState } from "react";
import { fillIn, savedForms, type DriverDetails } from "./driver-verification";
import { apiRequest } from "./ride-api";

/**
 * The form of one driver document, filled with what the server has of it, so that a driver who corrects one
 * thing does not type the rest again. `details` is null until the server has answered; the form works without.
 */
export function useDocumentForm<T extends Record<string, string>>(
  document: keyof ReturnType<typeof savedForms>,
  start: T,
) {
  const [form, setForm] = useState(start);
  const [details, setDetails] = useState<DriverDetails | null>(null);
  useEffect(() => {
    let live = true;
    apiRequest<DriverDetails>("/driver/verification/details")
      .then((saved) => {
        if (!live) return;
        setDetails(saved);
        setForm((now) => fillIn(now, start, savedForms(saved)[document]));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [document, start]);
  return { form, setForm, details };
}
