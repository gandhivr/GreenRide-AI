/**
 * M7 / F11: what the "ID review" page says for each real studentVerification status.
 * Pure so it is unit-tested; no invented progress, times or checks.
 */
export type IdReviewView = {
  tone: "info" | "success" | "warning";
  title: string;
  body: string;
  action: { label: string; to: string } | null;
};

export const RIDE_ACCESS_NOTE = "You can already find and request rides with your verified LJ email.";

export function idReviewView(status?: string | null, reason?: string | null): IdReviewView {
  switch (status) {
    case "roster_verified":
    case "admin_verified":
      return {
        tone: "success",
        title: "ID verified",
        body: "Your student ID has been checked. Drivers see an \"ID verified\" badge next to your name.",
        action: null,
      };
    case "pending":
      return {
        tone: "info",
        title: "A reviewer will check your card",
        body: "Your card did not match the LJ roster automatically, so a verification reviewer will look at it. There is no fixed time.",
        action: null,
      };
    case "rejected":
      return {
        tone: "warning",
        title: "Your ID was not accepted",
        body: reason ? `Reviewer's reason: ${reason}` : "The reviewer did not give a reason.",
        action: { label: "Upload again", to: "/student/id-upload" },
      };
    default:
      return {
        tone: "info",
        title: "No ID submitted yet",
        body: "Upload your LJ student ID card to get the \"ID verified\" badge.",
        action: { label: "Upload ID card", to: "/student/id-upload" },
      };
  }
}
