import { createFileRoute } from "@tanstack/react-router";
import { RoleLayout } from "@/components/role/RoleLayout";

export const Route = createFileRoute("/admin/_app")({
  component: () => <RoleLayout role="admin" />,
});
