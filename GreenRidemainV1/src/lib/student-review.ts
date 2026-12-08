/**
 * Review #33: Accept/Reject on the student-ID queue names the submission the reviewer opened (its
 * notification id) as well as the student. The server decides only that submission, and only while
 * it is the student's newest one and still waiting, so a stale queue item or an older dialog cannot
 * decide a newer card nobody has seen.
 */
export type StudentDecisionRequest = {
  path: string;
  body: { notificationId: string; reason?: string };
};

export function studentDecisionRequest(
  item: { _id?: unknown; userId?: unknown } | null | undefined,
  kind: "approve" | "reject",
  reason?: string,
): StudentDecisionRequest | null {
  const user = item?.userId as { _id?: unknown } | string | undefined;
  const userId = typeof user === "object" && user !== null ? user._id : user;
  const notificationId = item?._id;
  if (!userId || !notificationId) return null;
  return {
    path: `/verification/${kind}/${encodeURIComponent(String(userId))}`,
    body: {
      notificationId: String(notificationId),
      ...(kind === "reject" && reason !== undefined ? { reason } : {}),
    },
  };
}
