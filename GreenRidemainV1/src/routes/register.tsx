import { createFileRoute } from "@tanstack/react-router";
import { RoleSelect } from "@/components/role/RoleSelect";

export const Route = createFileRoute("/register")({
  component: () => <RoleSelect mode="register" />,
});
