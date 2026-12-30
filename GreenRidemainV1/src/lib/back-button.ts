/** Anything open on top of the page: the phone's back button closes that first (via Escape). */
export const OPEN_OVERLAY =
  '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], [data-radix-popper-content-wrapper]';

const HOME_PAGES = ["/", "/student/dashboard", "/driver/dashboard", "/admin/dashboard"];

/**
 * What the phone's back button does on a page with nothing open on top. A home page puts the app in
 * the background, so a live ride keeps sharing its location. The login page goes to the start page and
 * not one step back: after signing out, that step is a page that sends you to login again.
 */
export function backAction(path: string, canGoBack: boolean): "back" | "start" | "minimize" {
  if (HOME_PAGES.includes(path)) return "minimize";
  if (path === "/login") return "start";
  return canGoBack ? "back" : "minimize";
}
