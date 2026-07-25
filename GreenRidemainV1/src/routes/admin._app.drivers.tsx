import { createFileRoute } from "@tanstack/react-router";
import { SectionPage } from "@/components/role/SectionPage";
import { Badge } from "@/components/ui/badge";
import { Car } from "lucide-react";
import { VerificationList } from "@/components/admin/VerificationList";

const PENDING = [
  { name: "Rohan Verma", college: "IIT · ME '26", dl: "DL-2024-11902", vehicle: "Ather 450X · KA 03 EV 8812" },
  { name: "Priya Nair", college: "MIT · EE '25", dl: "DL-2023-77219", vehicle: "Hyundai Ioniq · KA 01 EV 2201" },
  { name: "Vihaan Patel", college: "BITS · ME '25", dl: "DL-2024-88712", vehicle: "Tata Nexon EV · KA 05 GR 1123" },
];

export const Route = createFileRoute("/admin/_app/drivers")({
  component: () => (
    <SectionPage title="Driver verification" subtitle="Review driving licenses and driver documents.">
      <VerificationList
        items={PENDING.map((p) => ({
          id: p.dl,
          primary: p.name,
          secondary: `${p.college} · DL ${p.dl} · ${p.vehicle}`,
          avatar: p.name.split(" ").map((n) => n[0]).join(""),
          badge: <Badge variant="outline" className="gap-1"><Car className="h-3 w-3" /> Driver</Badge>,
        }))}
      />
    </SectionPage>
  ),
});
