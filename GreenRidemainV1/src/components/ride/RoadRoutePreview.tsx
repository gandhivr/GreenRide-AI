import { useEffect, useState } from "react";
import { GeoMap } from "@/components/map/GeoMap";
import { getRoadRoute, GeoRouteResult } from "@/lib/api/geo";
import { Loader2, Navigation, Clock, AlertCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface RoadRoutePreviewProps {
  source?: {
    lat?: number | string;
    lng?: number | string;
    address?: string;
  };
  destination?: {
    lat?: number | string;
    lng?: number | string;
    address?: string;
  };
  className?: string;
}

export function RoadRoutePreview({ source, destination, className = "" }: RoadRoutePreviewProps) {
  const [route, setRoute] = useState<GeoRouteResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const sLat = source?.lat !== undefined && source.lat !== "" ? Number(source.lat) : NaN;
  const sLng = source?.lng !== undefined && source.lng !== "" ? Number(source.lng) : NaN;
  const dLat = destination?.lat !== undefined && destination.lat !== "" ? Number(destination.lat) : NaN;
  const dLng = destination?.lng !== undefined && destination.lng !== "" ? Number(destination.lng) : NaN;

  const hasValidPoints =
    Number.isFinite(sLat) &&
    Number.isFinite(sLng) &&
    Number.isFinite(dLat) &&
    Number.isFinite(dLng) &&
    (Math.abs(sLat - dLat) > 0.0001 || Math.abs(sLng - dLng) > 0.0001);

  useEffect(() => {
    if (!hasValidPoints) {
      setRoute(null);
      setError(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError(false);

    getRoadRoute(sLat, sLng, dLat, dLng)
      .then((data) => {
        if (!active) return;
        if (data) {
          setRoute(data);
          setError(false);
        } else {
          setRoute(null);
          setError(true);
        }
      })
      .catch(() => {
        if (active) {
          setRoute(null);
          setError(true);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [sLat, sLng, dLat, dLng, hasValidPoints]);

  if (!hasValidPoints) {
    return null;
  }

  const sourceGeo = {
    lat: sLat,
    lng: sLng,
    label: source?.address || "Pickup",
  };

  const destGeo = {
    lat: dLat,
    lng: dLng,
    label: destination?.address || "Destination",
  };

  return (
    <div className={`space-y-3 rounded-3xl border border-border/70 bg-card p-4 shadow-sm ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Road Route Preview
          </span>
          {route && (
            <Badge variant="secondary" className="text-[10px] px-2 py-0 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20 font-semibold">
              Live Geoapify Route
            </Badge>
          )}
        </div>

        {/* Distance & Time stats badge */}
        {loading ? (
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground animate-pulse">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
            Calculating route…
          </span>
        ) : route ? (
          <div className="flex items-center gap-3 text-xs font-semibold">
            <span className="flex items-center gap-1 text-foreground">
              <Navigation className="h-3.5 w-3.5 text-primary" />
              {route.distanceKm} km
            </span>
            <span className="flex items-center gap-1 text-muted-foreground">
              <Clock className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              Est. {route.durationMinutes} min
            </span>
          </div>
        ) : error ? (
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <AlertCircle className="h-3.5 w-3.5 text-amber-500" />
            Route estimate temporarily unavailable
          </span>
        ) : null}
      </div>

      {/* Map rendering */}
      <GeoMap
        source={sourceGeo}
        destination={destGeo}
        routeCoordinates={route?.geometry?.coordinates}
        className="h-56 sm:h-64 w-full rounded-2xl"
      />
    </div>
  );
}
