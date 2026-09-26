import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { AppLayout } from "@/components/app/AppLayout";

export const Route = createFileRoute("/app")({
  beforeLoad: () => { throw redirect({to:"/student/dashboard"}); },
  component: AppLayout,
});
