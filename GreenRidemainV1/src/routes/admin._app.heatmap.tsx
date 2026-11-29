import { createFileRoute } from "@tanstack/react-router";
import { LiveHeatmap } from "@/components/role/LiveDataPages";

export const Route = createFileRoute("/admin/_app/heatmap")({
  component: LiveHeatmap,
});
