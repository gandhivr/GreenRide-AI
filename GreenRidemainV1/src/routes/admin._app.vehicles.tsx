import {AdminDriverVerificationPage} from './admin._app.drivers';
import { createFileRoute } from "@tanstack/react-router";
import { SectionPage } from "@/components/role/SectionPage";
import { Badge } from "@/components/ui/badge";
import { Truck } from "lucide-react";
import { VerificationList } from "@/components/admin/VerificationList";

const PENDING = [
  { plate: "KA 02 EC 9911", vehicle: "Bajaj Chetak · Owner: Kabir Menon", rc: "RC · Verified", insurance: "Insurance · Expired" },
  { plate: "TN 09 CB 4412", vehicle: "Ola S1 Pro · Owner: Mira Kapoor", rc: "RC · Pending", insurance: "Insurance · Valid" },
  { plate: "MH 12 EV 7702", vehicle: "Tata Punch EV · Owner: Aarav Singh", rc: "RC · Verified", insurance: "Insurance · Valid" },
];

export const Route = createFileRoute("/admin/_app/vehicles")({
  component: () => true ? <AdminDriverVerificationPage/> : (
    <SectionPage title="Vehicle verification" subtitle="Approve vehicles once RC and insurance are validated.">
      <VerificationList
        items={PENDING.map((p) => ({
          id: p.plate,
          primary: p.vehicle,
          secondary: `${p.plate} · ${p.rc} · ${p.insurance}`,
          avatar: <Truck className="h-4 w-4" />,
          badge: <Badge variant="outline" className="gap-1"><Truck className="h-3 w-3" /> Vehicle</Badge>,
        }))}
      />
    </SectionPage>
  ),
});
