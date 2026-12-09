/**
 * Feature switches compiled into the web app.
 *
 * SOS is switched off by college decision (9 Dec 2026). Nobody at the college can watch for alerts around
 * the clock, an alert nobody answers is worse than none, and an accidental tap could lead staff to act
 * when nothing is wrong. So the app shows no SOS anywhere and, in an emergency, offers only the phone's
 * own call to 112, which sends nothing to GreenRide or the college.
 *
 * `VITE_SOS_ENABLED=true` at build time (together with `SOS_ENABLED=true` on the API) brings the old SOS
 * screens back, should the college decide otherwise later.
 */
export const SOS_ENABLED = import.meta.env.VITE_SOS_ENABLED === "true";

/** India's single emergency number (police, fire, ambulance). */
export const EMERGENCY_NUMBER = "112";
