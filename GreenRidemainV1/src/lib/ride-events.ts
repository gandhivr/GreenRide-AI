import { useEffect, useRef } from "react";

/** Sent on window when the server says that one of this person's rides, requests or bookings changed. */
export const RIDES_UPDATED_EVENT = "greenride:rides-updated";

export function announceRidesUpdated() {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(RIDES_UPDATED_EVENT));
}

/**
 * Runs `refresh` shortly after such a message, so an open page shows the change without a reload.
 * Several messages about the same change cause one refresh.
 */
export function useRidesUpdated(refresh: () => void) {
  const latest = useRef(refresh);
  useEffect(() => {
    latest.current = refresh;
  });
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onUpdate = () => {
      clearTimeout(timer);
      timer = setTimeout(() => latest.current(), 300);
    };
    window.addEventListener(RIDES_UPDATED_EVENT, onUpdate);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(RIDES_UPDATED_EVENT, onUpdate);
    };
  }, []);
}
