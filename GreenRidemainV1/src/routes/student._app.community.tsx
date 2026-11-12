import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { SectionPage } from "@/components/role/SectionPage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { GlassCard } from "@/components/premium/GlassCard";
import { AnimatedCounter } from "@/components/premium/AnimatedCounter";
import {
  Users, Trophy, Leaf, Wind, TreePine, Fuel, Sparkles, Crown, Award,
  Calendar, MapPin, ArrowRight, ShieldCheck, MessageSquare, Car, BarChart3
} from "lucide-react";
import { apiRequest } from "@/lib/ride-api";
import { fadeUp, stagger } from "@/components/student/motion";

export const Route = createFileRoute("/student/_app/community")({
  component: CommunityHubPage,
});

interface LeaderboardUser {
  rank: number;
  displayName: string;
  points: number;
  role: string;
}

interface CarbonStats {
  totalCarbonSavedKg: number;
  totalFuelSavedLiters: number;
  totalTreesEquivalent: number;
  recordsCount: number;
}

const CAMPUS_COMMUNITY_GROUPS = [
  {
    name: "SG Highway Corridor Carpoolers",
    members: "142 members",
    route: "SG Highway · Vaishnodevi to LJ Campus",
    time: "8:00 AM - 9:30 AM",
    badge: "Most Active",
    desc: "Daily morning commuter pool along SG Highway corridor with verified engineering students.",
  },
  {
    name: "Hostel & Satellite Express",
    members: "98 members",
    route: "Shivranjani · Satellite · LJ Main Gate",
    time: "8:30 AM & 5:00 PM",
    badge: "Daily Batch",
    desc: "Fixed scheduled shared rides for hostel residents and nearby PG clusters.",
  },
  {
    name: "Prahlad Nagar & Makarba Loop",
    members: "76 members",
    route: "Prahlad Nagar Garden · LJ Canteen",
    time: "8:45 AM - 9:15 AM",
    badge: "Zero-Cost Peer Pool",
    desc: "Peer student pool connecting South Ahmedabad to LJ campus.",
  },
  {
    name: "LJ Tech Fest 2026 Carpool Club",
    members: "210 members",
    route: "All Ahmedabad Corridors → LJ Campus",
    time: "Special Event",
    badge: "Upcoming Event",
    desc: "Coordinated green travel groups for the annual campus cultural and technical symposium.",
  },
];

function CommunityHubPage() {
  const [activeTab, setActiveTab] = useState("leaderboard");
  const [board, setBoard] = useState<LeaderboardUser[]>([]);
  const [loadingBoard, setLoadingBoard] = useState(true);
  const [carbon, setCarbon] = useState<CarbonStats>({
    totalCarbonSavedKg: 0,
    totalFuelSavedLiters: 0,
    totalTreesEquivalent: 0,
    recordsCount: 0,
  });
  const [loadingCarbon, setLoadingCarbon] = useState(true);

  useEffect(() => {
    async function loadData() {
      try {
        setLoadingBoard(true);
        const lbRes = await apiRequest<{ leaderboard: LeaderboardUser[] }>("/leaderboard");
        if (lbRes?.leaderboard) setBoard(lbRes.leaderboard);
      } catch {
        // Fallback gracefully
      } finally {
        setLoadingBoard(false);
      }

      try {
        setLoadingCarbon(true);
        const csRes = await apiRequest<CarbonStats>("/carbon-savings/my");
        if (csRes) setCarbon(csRes);
      } catch {
        // Fallback gracefully
      } finally {
        setLoadingCarbon(false);
      }
    }

    loadData();
  }, []);

  const top3 = board.slice(0, 3);
  const rest = board.slice(3);

  return (
    <SectionPage
      title="Campus Community & Impact"
      subtitle="Connect with verified LJ University peers, track leaderboard rankings, and measure your green footprint."
      action={
        <Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary gap-1">
          <Sparkles className="h-3.5 w-3.5" /> 100% Free Campus Carpooling
        </Badge>
      }
    >
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="grid w-full grid-cols-3 rounded-2xl bg-secondary/50 p-1.5 h-12">
          <TabsTrigger value="leaderboard" className="rounded-xl font-bold text-xs gap-1.5 data-[state=active]:bg-card data-[state=active]:text-primary data-[state=active]:shadow-sm">
            <Trophy className="h-4 w-4" /> Leaderboard
          </TabsTrigger>
          <TabsTrigger value="impact" className="rounded-xl font-bold text-xs gap-1.5 data-[state=active]:bg-card data-[state=active]:text-primary data-[state=active]:shadow-sm">
            <BarChart3 className="h-4 w-4" /> Eco Analytics
          </TabsTrigger>
          <TabsTrigger value="groups" className="rounded-xl font-bold text-xs gap-1.5 data-[state=active]:bg-card data-[state=active]:text-primary data-[state=active]:shadow-sm">
            <Users className="h-4 w-4" /> Commute Groups
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: LEADERBOARD */}
        <TabsContent value="leaderboard" className="space-y-6">
          {loadingBoard ? (
            <div className="py-16 text-center text-xs text-muted-foreground animate-pulse">
              Loading verified campus rankings…
            </div>
          ) : board.length === 0 ? (
            <GlassCard className="py-16 text-center text-xs text-muted-foreground space-y-3">
              <Trophy className="mx-auto h-12 w-12 text-primary/40" />
              <div className="font-semibold text-foreground">No campus rankings recorded yet</div>
              <p className="max-w-md mx-auto">Complete rides and carpool with peers to earn Green Points and claim your spot on the campus podium!</p>
            </GlassCard>
          ) : (
            <motion.div variants={stagger(0.06)} initial="hidden" animate="show" className="space-y-6">
              {/* Podium for Top 3 */}
              {top3.length > 0 && (
                <div className="grid gap-4 sm:grid-cols-3">
                  {top3.map((u, i) => {
                    const podiumColors = [
                      "from-amber-400 to-yellow-600 border-amber-400/40 text-amber-500",
                      "from-slate-300 to-slate-500 border-slate-300/40 text-slate-400",
                      "from-amber-600 to-amber-800 border-amber-600/40 text-amber-700",
                    ];
                    const medals = ["1st", "2nd", "3rd"];
                    return (
                      <GlassCard key={u.displayName} className={`relative overflow-hidden text-center p-6 border ${i === 0 ? "border-amber-400/50 shadow-glow" : ""}`}>
                        <div className="flex justify-center mb-3">
                          <div className={`grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br ${podiumColors[i]} text-white font-black text-xl shadow-md`}>
                            {i === 0 ? <Crown className="h-7 w-7 text-white" /> : medals[i]}
                          </div>
                        </div>
                        <div className="text-base font-bold text-foreground">{u.displayName}</div>
                        <div className="text-xs text-muted-foreground capitalize mt-0.5">{u.role} · LJ Campus</div>
                        <div className="mt-3 inline-flex items-center gap-1 rounded-full bg-emerald-soft px-3 py-1 text-xs font-bold text-primary">
                          <Leaf className="h-3 w-3" /> {u.points} Green Points
                        </div>
                      </GlassCard>
                    );
                  })}
                </div>
              )}

              {/* Full Roster */}
              {rest.length > 0 && (
                <GlassCard className="divide-y divide-border/60 p-0 overflow-hidden">
                  <div className="px-5 py-3 text-xs font-bold uppercase tracking-wider text-muted-foreground bg-secondary/30">
                    Campus Honor Roll
                  </div>
                  {rest.map((u) => (
                    <div key={u.rank} className="flex items-center justify-between px-5 py-3.5 hover:bg-secondary/20 transition-colors">
                      <div className="flex items-center gap-3">
                        <span className="w-6 text-center text-xs font-bold text-muted-foreground">#{u.rank}</span>
                        <div className="grid h-9 w-9 place-items-center rounded-full bg-secondary text-xs font-bold text-foreground">
                          {u.displayName.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div className="text-sm font-semibold">{u.displayName}</div>
                          <div className="text-[10px] text-muted-foreground capitalize">{u.role} · Verified Peer</div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs font-bold text-primary">{u.points} pts</div>
                        <div className="text-[10px] text-muted-foreground">Season Score</div>
                      </div>
                    </div>
                  ))}
                </GlassCard>
              )}
            </motion.div>
          )}
        </TabsContent>

        {/* TAB 2: ECO IMPACT */}
        <TabsContent value="impact" className="space-y-6">
          <motion.div variants={stagger(0.08)} initial="hidden" animate="show" className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-3">
              <GlassCard className="relative overflow-hidden p-6">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">CO₂ Offset</span>
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-soft text-primary">
                    <Wind className="h-5 w-5" />
                  </div>
                </div>
                <div className="mt-4 text-3xl font-black text-foreground">
                  <AnimatedCounter value={carbon.totalCarbonSavedKg} decimals={1} suffix=" kg" />
                </div>
                <p className="mt-1 text-xs text-primary font-medium">Verified tailpipe emissions prevented</p>
              </GlassCard>

              <GlassCard className="relative overflow-hidden p-6">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Trees Equivalent</span>
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-soft text-primary">
                    <TreePine className="h-5 w-5" />
                  </div>
                </div>
                <div className="mt-4 text-3xl font-black text-foreground">
                  <AnimatedCounter value={carbon.totalTreesEquivalent} decimals={1} suffix=" trees" />
                </div>
                <p className="mt-1 text-xs text-primary font-medium">Urban tree absorption capacity matched</p>
              </GlassCard>

              <GlassCard className="relative overflow-hidden p-6">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Fuel Conserved</span>
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-soft text-primary">
                    <Fuel className="h-5 w-5" />
                  </div>
                </div>
                <div className="mt-4 text-3xl font-black text-foreground">
                  <AnimatedCounter value={carbon.totalFuelSavedLiters} decimals={1} suffix=" L" />
                </div>
                <p className="mt-1 text-xs text-primary font-medium">Gasoline saved across Ahmedabad roads</p>
              </GlassCard>
            </div>

            <GlassCard className="p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-full bg-brand-gradient text-white">
                  <Leaf className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="font-bold text-foreground">Campus Sustainability Pledge</h4>
                  <p className="text-xs text-muted-foreground">Every shared ride cuts congestion on SG Highway and reduces campus parking shortages.</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4 text-xs">
                <span className="text-muted-foreground">All metrics validated according to standard ARAI emission formulas.</span>
                <div className="flex items-center gap-2">
                  <Link to="/student/carbon">
                    <Button variant="outline" size="sm" className="rounded-xl border-primary/30 text-primary hover:bg-emerald-soft font-semibold">
                      Full Carbon Ledger <ArrowRight className="ml-1 h-3.5 w-3.5" />
                    </Button>
                  </Link>
                  <Link to="/student/find">
                    <Button size="sm" className="rounded-xl bg-brand-gradient text-brand-foreground font-bold shadow-glow">
                      Book a Green Commute <ArrowRight className="ml-1 h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              </div>
            </GlassCard>
          </motion.div>
        </TabsContent>

        {/* TAB 3: COMMUTE GROUPS */}
        <TabsContent value="groups" className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {CAMPUS_COMMUNITY_GROUPS.map((grp) => (
              <GlassCard key={grp.name} className="p-5 flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary text-[10px] font-semibold">
                      {grp.badge}
                    </Badge>
                    <span className="text-xs text-muted-foreground font-medium">{grp.members}</span>
                  </div>
                  <h4 className="mt-2 text-base font-bold text-foreground">{grp.name}</h4>
                  <p className="mt-1 text-xs text-muted-foreground leading-relaxed">{grp.desc}</p>
                </div>
                <div className="border-t border-border/60 pt-3 space-y-1.5 text-xs text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="truncate">{grp.route}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-info shrink-0" />
                    <span>{grp.time}</span>
                  </div>
                </div>
                <Link to="/student/find" className="w-full">
                  <Button variant="outline" size="sm" className="w-full rounded-xl border-border/80 text-xs font-semibold hover:border-primary hover:text-primary">
                    Find Rides on this Corridor <ArrowRight className="ml-1 h-3.5 w-3.5" />
                  </Button>
                </Link>
              </GlassCard>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </SectionPage>
  );
}
