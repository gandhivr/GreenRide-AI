import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { SectionPage } from "@/components/role/SectionPage";
import { SOS_ENABLED, EMERGENCY_NUMBER } from "@/lib/features";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ShieldCheck, Leaf, Star, Wind, Car, ShieldAlert,
  MessageSquare, Bell, Settings, LogOut, ArrowRight, ChevronRight,
  Sparkles, Lock, BarChart3
} from "lucide-react";
import { fadeUp, stagger } from "@/components/student/motion";
import { apiRequest, serverLogout } from "@/lib/ride-api";
import { useNotifications } from "@/lib/useNotifications";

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
  const { unreadCount } = useNotifications();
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
              <Badge variant="outline">{profile.user.isVerified ? "LJ email verified" : "Email not verified"}</Badge>
            </div>
          </div>
          <div className="mt-6 grid grid-cols-3 gap-2 text-center text-xs">
            <Stat icon={<ShieldCheck className="h-4 w-4 text-primary" />} value={profile.user.isVerified ? "Active" : "Pending"} label="Account" />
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
                <div className="text-xs text-muted-foreground">CO₂ saved (est.)</div>
                <div className="mt-1 text-2xl font-black">{profile.carbonSaved.toFixed(1)} kg</div>
                <div className="text-[11px] text-primary">Environmental Impact</div>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between border-t border-border/60 pt-3 gap-2 text-xs">
              <span className="text-muted-foreground flex items-center gap-1.5">
                <BarChart3 className="h-3.5 w-3.5 text-primary" /> Track detailed trees saved, fuel conserved & commute history
              </span>
              <Link to="/student/carbon">
                <Button variant="ghost" size="sm" className="h-7 text-xs font-semibold text-primary hover:bg-emerald-soft">
                  View Full Analytics <ArrowRight className="ml-1 h-3.5 w-3.5" />
                </Button>
              </Link>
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

          {/* Uber-Style Navigation & Safety Matrix */}
          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant space-y-3">
            <div className="text-sm font-semibold">Safety & System Hub</div>
            
            <div className="divide-y divide-border/60 rounded-2xl border border-border/60 overflow-hidden bg-secondary/20">
              {SOS_ENABLED ? (
                <Link to="/student/sos" className="flex items-center justify-between p-4 hover:bg-secondary/40 transition-colors">
                  <div className="flex items-center gap-3">
                    <div className="grid h-10 w-10 place-items-center rounded-xl bg-rose-500/10 text-rose-600">
                      <ShieldAlert className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-foreground flex items-center gap-2">
                        Safety Toolkit & SOS
                        <span className="text-[10px] font-semibold text-rose-600 bg-rose-500/10 px-2 py-0.5 rounded-full">Call 112 in danger</span>
                      </div>
                      <div className="text-xs text-muted-foreground">Call 112 first; SOS alerts GreenRide safety staff in the app</div>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </Link>
              ) : (
                // SOS is off (college decision, 9 Dec 2026): only the phone's own call to 112.
                <a
                  href={`tel:${EMERGENCY_NUMBER}`}
                  className="flex items-center justify-between p-4 hover:bg-secondary/40 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="grid h-10 w-10 place-items-center rounded-xl bg-rose-500/10 text-rose-600">
                      <ShieldAlert className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-foreground">Emergency: call {EMERGENCY_NUMBER}</div>
                      <div className="text-xs text-muted-foreground">
                        Opens your phone's dialer. GreenRide does not monitor emergencies.
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                </a>
              )}

              <Link to="/student/carbon" className="flex items-center justify-between p-4 hover:bg-secondary/40 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand-gradient text-white shadow-glow">
                    <BarChart3 className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-foreground flex items-center gap-2">
                      Eco Analytics & Carbon Ledger
                      <span className="text-[10px] font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full">Green Impact</span>
                    </div>
                    <div className="text-xs text-muted-foreground">Cumulative CO₂ emissions prevented, trees equivalent & ride history</div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </Link>

              <Link to="/student/messages" className="flex items-center justify-between p-4 hover:bg-secondary/40 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary">
                    <MessageSquare className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-foreground">Driver Chat & Messages</div>
                    <div className="text-xs text-muted-foreground">In-app direct messaging with matched campus commuters</div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </Link>

              <Link to="/student/notifications" className="flex items-center justify-between p-4 hover:bg-secondary/40 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-info/10 text-info">
                    <Bell className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-foreground">Notifications & Alerts</span>
                      {unreadCount > 0 && (
                        <Badge className="h-5 px-1.5 text-[10px] bg-rose-500 text-white font-bold">
                          {unreadCount} new
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground">Booking status updates, ride acceptances, announcements</div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </Link>

              <Link to="/student/settings" className="flex items-center justify-between p-4 hover:bg-secondary/40 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-secondary text-foreground">
                    <Settings className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-foreground">Account Settings</div>
                    <div className="text-xs text-muted-foreground">Dark mode, privacy preferences, contact options</div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </Link>
            </div>

            <div className="pt-2">
              <Button
                variant="outline"
                className="w-full justify-center rounded-2xl border-rose-500/30 text-rose-600 hover:bg-rose-500/10 font-bold h-11"
                onClick={async () => {
                  try {
                    await serverLogout();
                  } catch {}
                  ["accessToken", "refreshToken", "token", "authToken", "user", "userRole"].forEach((k) =>
                    localStorage.removeItem(k)
                  );
                  window.location.assign("/login");
                }}
              >
                <LogOut className="mr-2 h-4 w-4" /> Sign Out of GreenRide
              </Button>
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
