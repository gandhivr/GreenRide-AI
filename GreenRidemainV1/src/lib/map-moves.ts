/**
 * For every map move the app makes itself: Leaflet then sends no "movestart". So a "movestart" is always
 * the person's own move (drag, pinch, wheel, double tap), and the view they chose is left alone.
 * No zoom animation, because Leaflet ignores the next view while one is running.
 */
export const OWN_MOVE = {
  pan: { noMoveStart: true },
  zoom: { noMoveStart: true, animate: false },
};
