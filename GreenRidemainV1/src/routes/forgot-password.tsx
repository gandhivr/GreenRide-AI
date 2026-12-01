import { createFileRoute, redirect } from "@tanstack/react-router";

// The single real password-reset flow lives at /student/forgot and works for every role.
// This older address used to show a form that did nothing; it now forwards there.
export const Route = createFileRoute("/forgot-password")({
  beforeLoad: () => {
    throw redirect({ to: "/student/forgot" });
  },
});
