import { createContext, useContext } from "react";
import type { DriverLiveState, LiveDirection } from "@/lib/api/live";
import type { QueuedOffer } from "@/lib/live/offers";

export interface GoOnlineOptions {
  direction: LiveDirection;
  seats?: number;
  departInMin?: number;
  rideId?: string;
  confirmReuse?: string;
}

export interface DriverLive {
  state: DriverLiveState | null;
  offers: QueuedOffer[];
  /** offerId → why it closed ("Taken by another driver", …), shown for 2 s. */
  closing: Record<string, string>;
  geoError: string | null;
  busy: boolean;
  refresh: () => Promise<void>;
  goOnline: (o: GoOnlineOptions) => Promise<void>;
  goOffline: () => Promise<{ cancelled: boolean } | null>;
  accept: (offer: QueuedOffer) => Promise<{ rideId: string } | null>;
  decline: (offer: QueuedOffer) => Promise<void>;
}

export const DriverLiveContext = createContext<DriverLive | null>(null);

/** The live session for the signed-in driver (null outside the driver layout). */
export function useDriverLive(): DriverLive | null {
  return useContext(DriverLiveContext);
}
