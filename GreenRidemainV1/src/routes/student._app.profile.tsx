import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { SectionPage } from "@/components/role/SectionPage";
import { Badge } from "@/components/ui/badge";
import { ShieldCheck, Leaf, Star, Wind, Car } from "lucide-react";
import { fadeUp, stagger } from "@/components/student/motion";
import { apiRequest } from "@/lib/ride-api";

export const Route = createFileRoute("/student/_app/profile")({
  component: Profile,
});

export interface UserProfileData {
  user: {
    _id: string;
    fullName: string;
    email: string;
    phone: string;
    role: string;
    isVerified: boolean;
    createdAt: string;
  };
  greenPoints: number;
  carbonSaved: number;
  totalBookings: number;
}

function Profile() {
  const [profile, setProfile] = useState<UserProfileData>({
    user: { _id: "", fullName: "Student", email: "", phone: "", role: "student", isVerified: true, createdAt: "" },
    greenPoints: 0,
    carbonSaved: 0,
    totalBookings: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadProfile() {
      try {
        setLoading(true);
        const [meRes, gpRes, csRes, bookingsRes] = await Promise.allSettled([
          apiRequest<{ user: any }>("/auth/me"),
          apiRequest<{ currentBalance?: number; totalPoints?: number }>("/green-points/my"),
          apiRequest<{ totalCarbonSavedKg?: number }>("/carbon-savings/my"),
          apiRequest<any>("/bookings/my"),
        ]);
        setError([meRes,gpRes,csRes,bookingsRes].some(r=>r.status==='rejected') ? "Some profile data is unavailable. Refresh to retry." : "");

        const user = meRes.status === "fulfilled" && meRes.value?.user ? meRes.value.user : { fullName: "Student", email: "", phone: "", role: "student", isVerified: true };
        const greenPoints = gpRes.status === "fulfilled" ? (gpRes.value?.currentBalance ?? gpRes.value?.totalPoints ?? 0) : 0;
        const carbonSaved = csRes.status === "fulfilled" ? (csRes.value?.totalCarbonSavedKg ?? 0) : 0;

        let totalBookings = 0;
        if (bookingsRes.status === "fulfilled") {
          const raw = bookingsRes.value;
          const list = Array.isArray(raw) ? raw : Array.isArray(raw?.bookings) ? raw.bookings : [];
          totalBookings = list.length;
        }

        setProfile({
          user,
          greenPoints,
          carbonSaved,
          totalBookings,
        });
      } catch (err) {
        setError("Unable to load profile. Refresh to retry.");
      } finally {
        setLoading(false);
      }
    }

    loadProfile();
  }, []);

  const name = profile.user.fullName || "GreenRide Student";
  const cleanName = name.replace(/\(.*?\)/g, "").replace(/[^a-zA-Z\s]/g, "").trim();
  const initials = (cleanName.split(/\s+/).map((n) => n[0]).join("").slice(0, 2) || "ST").toUpperCase();

  return (
    <SectionPage
      title="User Profile"
      subtitle="Authentic account credentials & campus sustainability stats."
    >
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <motion.div variants={stagger(0.06)} initial="hidden" animate="show" className="grid gap-6 lg:grid-cols-[340px_1fr]">
        {/* Identity Card */}
        <motion.div variants={fadeUp} className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
          <div className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-brand-gradient text-2xl font-black text-white shadow-glow">
            {initials}
          </div>
          <div className="mt-4 text-center">
            <div className="text-lg font-bold">{name}</div>
            <div className="text-xs text-muted-foreground">{profile.user.email}</div>
            <div className="mt-2 flex justify-center gap-1.5">
              <Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary capitalize">
                <ShieldCheck className="mr-1 h-3 w-3" /> {profile.user.role}
              </Badge>
              <Badge variant="outline">{profile.user.isVerified ? "Verified Account" : "Unverified"}</Badge>
            </div>
          </div>
          <div className="mt-6 grid grid-cols-3 gap-2 text-center text-xs">
            <Stat icon={<ShieldCheck className="h-4 w-4 text-primary" />} value={profile.user.isVerified ? "100%" : "Pending"} label="Status" />
            <Stat icon={<Leaf className="h-4 w-4 text-primary" />} value={loading ? "…" : profile.greenPoints.toString()} label="Points" />
            <Stat icon={<Car className="h-4 w-4 text-primary" />} value={loading ? "…" : profile.totalBookings.toString()} label="Rides" />
          </div>
        </motion.div>

        {/* Right Column: Stats & Identity */}
        <motion.div variants={fadeUp} className="space-y-6">
          {/* Ride Stats */}
          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="text-sm font-semibold">Real Account Statistics</div>
            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
              <div className="rounded-2xl border border-border/60 bg-secondary/40 p-3">
                <div className="text-xs text-muted-foreground">Total Bookings</div>
                <div className="mt-1 text-2xl font-black">{profile.totalBookings}</div>
                <div className="text-[11px] text-primary">Ride History</div>
              </div>
              <div className="rounded-2xl border border-border/60 bg-secondary/40 p-3">
                <div className="text-xs text-muted-foreground">Green Points</div>
                <div className="mt-1 text-2xl font-black">{profile.greenPoints}</div>
                <div className="text-[11px] text-primary">Current Ledger</div>
              </div>
              <div className="rounded-2xl border border-border/60 bg-secondary/40 p-3">
                <div className="text-xs text-muted-foreground">CO₂ Offset</div>
                <div className="mt-1 text-2xl font-black">{profile.carbonSaved.toFixed(1)} kg</div>
                <div className="text-[11px] text-primary">Environmental Impact</div>
              </div>
            </div>
          </div>

          {/* Verified Credentials */}
          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="text-sm font-semibold">Account Credentials</div>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <div className="rounded-2xl border border-border/60 bg-secondary/40 p-3">
                <div className="text-xs text-muted-foreground">Full Name</div>
                <div className="text-sm font-semibold">{profile.user.fullName || "Not provided"}</div>
              </div>
              <div className="rounded-2xl border border-border/60 bg-secondary/40 p-3">
                <div className="text-xs text-muted-foreground">College Email</div>
                <div className="text-sm font-semibold">{profile.user.email || "Not provided"}</div>
              </div>
              <div className="rounded-2xl border border-border/60 bg-secondary/40 p-3">
                <div className="text-xs text-muted-foreground">Phone Number</div>
                <div className="text-sm font-semibold">{profile.user.phone || "Not provided"}</div>
              </div>
              <div className="rounded-2xl border border-border/60 bg-secondary/40 p-3">
                <div className="text-xs text-muted-foreground">Role Policy</div>
                <div className="text-sm font-semibold capitalize">{profile.user.role}</div>
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </SectionPage>
  );
}

function Stat({ icon, value, label }: { icon: React.ReactNode; value: string; label: string }) {
  return (
    <div className="rounded-xl bg-secondary/40 p-2">
      <div className="mx-auto flex justify-center">{icon}</div>
      <div className="mt-1 font-bold">{value}</div>
      <div className="text-muted-foreground">{label}</div>
    </div>
  );
}
