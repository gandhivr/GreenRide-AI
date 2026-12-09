import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { SectionPage } from "@/components/role/SectionPage";
import {
  Users,
  Car,
  ShieldCheck,
  MapPin,
  Leaf,
  ShieldAlert,
  Coins,
  CheckCircle,
} from "lucide-react";
import { AdminStatTile } from "@/components/admin/AdminStatTile";
import { Badge } from "@/components/ui/badge";
import { apiRequest } from "@/lib/ride-api";
import { SOS_ENABLED } from "@/lib/features";

export interface AnalyticsData {
  metrics: {
    totalStudents: number;
    totalDrivers: number;
    verifiedDrivers: number;
    totalRides: number;
    completedRides: number;
    cancelledRides: number;
    confirmedBookings: number;
    activeSOS: number;
    resolvedSOS: number;
    totalGreenPoints: number;
    totalCarbonSavedKg: number;
  };
  topSources: { location: string; count: number }[];
  topDestinations: { location: string; count: number }[];
}

export const Route = createFileRoute("/admin/_app/analytics")({
  component: AnalyticsPage,
});

export function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    async function loadAnalytics() {
      const token = localStorage.getItem("accessToken");
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        const res = await apiRequest<AnalyticsData>("/admin/analytics");
        if (res?.metrics) {
          setData(res);
        }
      } catch (err: any) {
        setErrorMsg(err.message || "Failed to load admin analytics");
      } finally {
        setLoading(false);
      }
    }

    loadAnalytics();
  }, []);

  if (loading) {
    return (
      <SectionPage title="Platform Analytics" subtitle="Authentic MongoDB Aggregations & KPIs">
        <div className="py-16 text-center text-xs text-muted-foreground animate-pulse">
          Aggregating live platform metrics from MongoDB…
        </div>
      </SectionPage>
    );
  }

  if (errorMsg) {
    return (
      <SectionPage title="Platform Analytics" subtitle="Authentic MongoDB Aggregations & KPIs">
        <div className="rounded-3xl border border-destructive/30 bg-destructive/10 p-8 text-center text-xs text-destructive">
          {errorMsg} (Requires Admin Credentials)
        </div>
      </SectionPage>
    );
  }

  const m = data?.metrics || {
    totalStudents: 0,
    totalDrivers: 0,
    verifiedDrivers: 0,
    totalRides: 0,
    completedRides: 0,
    cancelledRides: 0,
    confirmedBookings: 0,
    activeSOS: 0,
    resolvedSOS: 0,
    totalGreenPoints: 0,
    totalCarbonSavedKg: 0,
  };

  return (
    <SectionPage
      title="Platform Analytics"
      subtitle="Authentic MongoDB aggregation KPIs from GreenRide.AI live database."
    >
      {/* Top KPI tiles */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AdminStatTile
          label="Registered Students"
          value={m.totalStudents}
          delta="LJ University"
          icon={<Users className="h-4 w-4" />}
          tone="info"
        />
        <AdminStatTile
          label="Verified Drivers"
          value={m.verifiedDrivers}
          delta={`of ${m.totalDrivers} total driver accounts`}
          icon={<ShieldCheck className="h-4 w-4" />}
          tone="brand"
        />
        <AdminStatTile
          label="Completed Rides"
          value={m.completedRides}
          delta={`of ${m.totalRides} created rides`}
          icon={<Car className="h-4 w-4" />}
        />
        <AdminStatTile
          label="Confirmed Bookings"
          value={m.confirmedBookings}
          delta="Passenger seats"
          icon={<CheckCircle className="h-4 w-4" />}
        />
      </div>

      {/* Secondary Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mt-6">
        <AdminStatTile
          label="Green Points Issued"
          value={m.totalGreenPoints}
          delta="Total Rewards"
          icon={<Coins className="h-4 w-4" />}
          tone="brand"
        />
        <AdminStatTile
          label="CO₂ Saved"
          value={m.totalCarbonSavedKg}
          suffix=" kg"
          delta="Calculated Offset"
          icon={<Leaf className="h-4 w-4" />}
        />
        {/* SOS is switched off by college decision (9 Dec 2026, lib/features.ts). */}
        {SOS_ENABLED && (
          <>
            <AdminStatTile
              label="Active SOS Alerts"
              value={m.activeSOS}
              delta="Pending Resolution"
              icon={<ShieldAlert className="h-4 w-4 text-destructive" />}
            />
            <AdminStatTile
              label="Resolved SOS Alerts"
              value={m.resolvedSOS}
              delta="Handled Incidents"
              icon={<ShieldCheck className="h-4 w-4 text-emerald-500" />}
            />
          </>
        )}
      </div>

      {/* Top Source & Destination Aggregations */}
      <div className="grid gap-6 lg:grid-cols-2 mt-8">
        <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
          <div className="flex items-center justify-between mb-4">
            <div>
              <div className="text-sm font-semibold">Top Pickup Locations</div>
              <div className="text-xs text-muted-foreground">Aggregated from created rides</div>
            </div>
            <MapPin className="h-4 w-4 text-primary" />
          </div>
          {data?.topSources?.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              No pickup data available
            </div>
          ) : (
            <div className="divide-y divide-border">
              {data?.topSources.map((s, i) => (
                <div key={i} className="flex items-center justify-between py-3 text-xs">
                  <div className="font-semibold text-foreground">{s.location}</div>
                  <Badge variant="outline">{s.count} Ride(s)</Badge>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
          <div className="flex items-center justify-between mb-4">
            <div>
              <div className="text-sm font-semibold">Top Dropoff Destinations</div>
              <div className="text-xs text-muted-foreground">Aggregated from created rides</div>
            </div>
            <MapPin className="h-4 w-4 text-info" />
          </div>
          {data?.topDestinations?.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              No dropoff data available
            </div>
          ) : (
            <div className="divide-y divide-border">
              {data?.topDestinations.map((d, i) => (
                <div key={i} className="flex items-center justify-between py-3 text-xs">
                  <div className="font-semibold text-foreground">{d.location}</div>
                  <Badge variant="outline">{d.count} Ride(s)</Badge>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </SectionPage>
  );
}
