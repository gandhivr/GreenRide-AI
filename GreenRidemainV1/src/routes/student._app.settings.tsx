import { createFileRoute } from "@tanstack/react-router";
import { AccountSettings } from "@/components/settings/AccountSettings";

// M7 / F4: real settings (GET/PATCH /api/auth/settings) instead of the former placeholder page.
export const Route = createFileRoute("/student/_app/settings")({
  component: () => <AccountSettings role="student" />,
});
