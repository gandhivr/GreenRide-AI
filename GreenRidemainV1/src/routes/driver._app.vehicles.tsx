import {LiveVehicles} from '@/components/role/LiveDataPages';
import { createFileRoute } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { SectionPage } from "@/components/role/SectionPage";
import { Button } from "@/components/ui/button";
import { VehicleCard, type VehicleItem } from "@/components/driver/VehicleCard";
import { stagger } from "@/components/student/motion";
import { Plus } from "lucide-react";

const VEHICLES: VehicleItem[] = [
  { id: "v1", name: "Tesla Model 3", plate: "KA 05 GR 4421", type: "EV Car", status: "Verified", primary: true, insurance: "Valid · exp Mar '27", helmet: false, registration: "Mar 2023", hue: 200 },
  { id: "v2", name: "Ather 450X", plate: "KA 03 EV 8812", type: "E-scooter", status: "Verified", insurance: "Valid · exp Jun '26", helmet: true, registration: "Jul 2024", hue: 158 },
  { id: "v3", name: "Bajaj Chetak", plate: "KA 02 EC 9911", type: "E-scooter", status: "Under review", insurance: "Pending upload", helmet: true, registration: "Jan 2025", hue: 290 },
];

export const Route = createFileRoute("/driver/_app/vehicles")({
  component: () => true ? <LiveVehicles/> : (
    <SectionPage
      title="Vehicle management"
      subtitle="Register, verify, and switch between vehicles you drive."
      action={<Button className="bg-brand-gradient text-brand-foreground shadow-glow"><Plus className="mr-1 h-4 w-4" /> Add vehicle</Button>}
    >
      <motion.div variants={stagger()} initial="hidden" animate="show" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {VEHICLES.map((v) => <VehicleCard key={v.id} v={v} />)}
      </motion.div>
    </SectionPage>
  ),
});