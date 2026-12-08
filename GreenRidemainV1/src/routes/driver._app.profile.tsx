import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { SectionPage } from "@/components/role/SectionPage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fadeUp, stagger } from "@/components/student/motion";
import { ShieldCheck, Car, Leaf, CheckCircle, BarChart3, ChevronRight, TrendingUp, Users, MessageSquare, Bell, Settings, History } from "lucide-react";
import { apiRequest } from "@/lib/ride-api";
import { useNotifications } from "@/lib/useNotifications";

export const Route = createFileRoute("/driver/_app/profile")({
  component: DriverProfilePage,
});

export interface DriverProfileData {
  user: { fullName: string; email: string; phone: string; role: string };
  vehicleStr: string;
  totalRidesCount: number;
  completedRidesCount: number;
  greenPoints: number;
  verificationStatus: string;
}

function DriverProfilePage() {
  const { unreadCount } = useNotifications();
  const [profile, setProfile] = useState<DriverProfileData>({
    user: { fullName: "Driver", email: "", phone: "", role: "driver" },
    vehicleStr: "No Vehicle Registered",
    totalRidesCount: 0,
    completedRidesCount: 0,
    greenPoints: 0,
    verificationStatus: "Not loaded",
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadDriverProfile() {
      const token = localStorage.getItem("accessToken");
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        const [meRes, statusRes, ridesRes, gpRes] = await Promise.allSettled([
          apiRequest<{ user: any }>("/auth/me"),
          apiRequest<any>("/driver/verification/details"),
          apiRequest<any>("/rides/my"),
          apiRequest<{ currentBalance?: number; totalPoints?: number }>("/green-points/my"),
        ]);
        setError([meRes,statusRes,ridesRes,gpRes].some(r=>r.status==='rejected') ? "Some profile data is unavailable. Refresh to retry." : "");

        const user = meRes.status === "fulfilled" && meRes.value?.user ? meRes.value.user : { fullName: "Driver", email: "", phone: "", role: "driver" };
        const greenPoints = gpRes.status === "fulfilled" ? (gpRes.value?.currentBalance ?? gpRes.value?.totalPoints ?? 0) : 0;

        let vehicleStr = "No vehicle registered";
        let verificationStatus = "Unavailable";
        if (statusRes.status === "fulfilled" && statusRes.value) {
          const val = statusRes.value;
          if (val.vehicle) {
            vehicleStr = `${val.vehicle.company || ""} ${val.vehicle.model || ""} (${val.vehicle.registrationNumber || ""})`.trim();
          }
          if (val.driverProfile?.verificationStatus) {
            verificationStatus = val.driverProfile.verificationStatus;
          }
        }

        let myRides: any[] = [];
        if (ridesRes.status === "fulfilled") {
          const raw = ridesRes.value;
          myRides = Array.isArray(raw) ? raw : Array.isArray(raw?.rides) ? raw.rides : [];
        }

        const completed = myRides.filter((r: any) => r.rideStatus === "completed");

        setProfile({
          user,
          vehicleStr,
          totalRidesCount: myRides.length,
          completedRidesCount: completed.length,
          greenPoints,
          verificationStatus,
        });
      } catch (err) {
        setError("Unable to load profile. Refresh to retry.");
      } finally {
        setLoading(false);
      }
    }

    loadDriverProfile()
  }, []);

  const name = profile.user.fullName || "Campus Driver";
  const cleanName = name.replace(/\(.*?\)/g, "").replace(/[^a-zA-Z\s]/g, "").trim();
  const initials = (cleanName.split(/\s+/).map((n) => n[0]).join("").slice(0, 2) || "DR").toUpperCase();

  return (
    <SectionPage title="Driver Profile" subtitle="Your identity, verified vehicle, and ride reputation.">
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <motion.div variants={stagger()} initial="hidden" animate="show" className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <motion.div variants={fadeUp} className="space-y-4">
          <div className="overflow-hidden rounded-3xl border border-border/60 bg-card shadow-elegant">
            <div className="h-24 bg-gradient-to-br from-sky-500 via-primary to-emerald-500" />
            <div className="relative -mt-12 px-6 pb-6">
              <div className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-brand-gradient text-2xl font-black text-white shadow-glow ring-4 ring-card">
                {initials}
              </div>
              <div className="mt-3 text-center">
                <div className="text-lg font-bold">{name}</div>
                <div className="text-xs text-muted-foreground">{profile.user.email}</div>
                <Badge className="mt-2 bg-emerald-soft text-primary hover:bg-emerald-soft capitalize">
                  <ShieldCheck className="mr-1 h-3 w-3" /> {profile.verificationStatus} Driver
                </Badge>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 text-center text-xs">
                <div className="rounded-xl bg-secondary/40 p-2">
                  <Car className="mx-auto h-4 w-4 text-primary" />
                  <div className="mt-1 font-bold">{profile.totalRidesCount}</div>
                  <div className="text-muted-foreground">Rides Offered</div>
                </div>
                <div className="rounded-xl bg-secondary/40 p-2">
                  <CheckCircle className="mx-auto h-4 w-4 text-primary" />
                  <div className="mt-1 font-bold">{profile.completedRidesCount}</div>
                  <div className="text-muted-foreground">Completed</div>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-border/60 bg-brand-gradient p-6 text-brand-foreground shadow-glow">
            <div className="flex items-center gap-2 text-xs text-white/80"><Leaf className="h-3 w-3" /> Green Points</div>
            <div className="mt-2 text-4xl font-black">{profile.greenPoints}</div>
            <div className="text-sm text-white/85">Real balance from completed rides</div>
          </div>
        </motion.div>

        <motion.div variants={fadeUp} className="space-y-6">
          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="text-sm font-semibold">Verified Vehicle Details</div>
            <div className="mt-4 rounded-2xl border border-border/60 bg-secondary/30 p-4">
              <div className="text-xs text-muted-foreground">Registered Vehicle</div>
              <div className="mt-1 text-base font-bold text-foreground">{profile.vehicleStr}</div>
              <div className="mt-2 text-xs text-emerald-500 flex items-center gap-1">
                <CheckCircle className="h-3.5 w-3.5" /> Approved for campus ride sharing
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="text-sm font-semibold">Account Credentials</div>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <div className="rounded-2xl border border-border/60 bg-secondary/40 p-3">
                <div className="text-xs text-muted-foreground">Full Name</div>
                <div className="text-sm font-semibold">{profile.user.fullName || "Not provided"}</div>
              </div>
              <div className="rounded-2xl border border-border/60 bg-secondary/40 p-3">
                <div className="text-xs text-muted-foreground">Email</div>
                <div className="text-sm font-semibold">{profile.user.email || "Not provided"}</div>
              </div>
            </div>
          </div>

          {/* Driver Analytics & Hub Matrix */}
          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-semibold">Driver Analytics & Performance</div>
                <div className="text-xs text-muted-foreground">Detailed metrics on carpooled students, ride success & emissions avoided</div>
              </div>
              <Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary gap-1">
                <TrendingUp className="h-3 w-3" /> From your rides
              </Badge>
            </div>

            <div className="divide-y divide-border/60 rounded-2xl border border-border/60 overflow-hidden bg-secondary/20">
              <Link to="/driver/analytics" className="flex items-center justify-between p-4 hover:bg-secondary/40 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand-gradient text-white shadow-glow">
                    <BarChart3 className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-foreground flex items-center gap-2">
                      Full Driver Analytics
                      <span className="text-[10px] font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full">Interactive Charts</span>
                    </div>
                    <div className="text-xs text-muted-foreground">Your trips, completion rate and estimated CO₂</div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </Link>

              <Link to="/driver/notifications" className="flex items-center justify-between p-4 hover:bg-secondary/40 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-info/10 text-info">
                    <Bell className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-foreground">Driver Alerts & Notifications</span>
                      {unreadCount > 0 && (
                        <Badge className="h-5 px-1.5 text-[10px] bg-rose-500 text-white font-bold">
                          {unreadCount} new
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground">Booking requests, route match pings, eco milestones</div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </Link>

              <Link to="/driver/messages" className="flex items-center justify-between p-4 hover:bg-secondary/40 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary">
                    <MessageSquare className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-foreground">Passenger Messages & Chat</div>
                    <div className="text-xs text-muted-foreground">Direct coordination with accepted student riders</div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </Link>

              <Link to="/driver/requests" className="flex items-center justify-between p-4 hover:bg-secondary/40 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-secondary text-foreground">
                    <Users className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-foreground">Ride requests</div>
                    <div className="text-xs text-muted-foreground">Accept or decline passengers who asked for a seat</div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </Link>
              <Link to="/driver/history" className="flex items-center justify-between p-4 hover:bg-secondary/40 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-secondary text-foreground">
                    <History className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-foreground">Ride history</div>
                    <div className="text-xs text-muted-foreground">Your past trips</div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </Link>
              <Link to="/driver/vehicles" className="flex items-center justify-between p-4 hover:bg-secondary/40 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-secondary text-foreground">
                    <Car className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-foreground">Your vehicle</div>
                    <div className="text-xs text-muted-foreground">Vehicle details and approval status</div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </Link>
              <Link to="/driver/settings" className="flex items-center justify-between p-4 hover:bg-secondary/40 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-secondary text-foreground">
                    <Settings className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-foreground">Settings</div>
                    <div className="text-xs text-muted-foreground">Profile, emergency contact and notifications</div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </Link>
              <Link to="/driver/manage" className="flex items-center justify-between p-4 hover:bg-secondary/40 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-secondary text-foreground">
                    <Settings className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-foreground">Manage Hosted Rides</div>
                    <div className="text-xs text-muted-foreground">Modify departure schedules, available seats, and pickup points</div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </Link>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </SectionPage>
  );
}
