import { useEffect, useState } from "react";
import { GeoMap, type AvailableDriverMarker } from "@/components/map/GeoMap";
import { getRoadRoute, GeoRouteResult } from "@/lib/api/geo";
import { Loader2, Navigation, Clock, AlertCircle, Maximize2, Minimize2, X, ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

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
  availableDrivers?: AvailableDriverMarker[];
  onSelectDriver?: (driver: AvailableDriverMarker) => void;
  selectedDriverId?: string;
  className?: string;
}

export function RoadRoutePreview({
  source,
  destination,
  availableDrivers,
  onSelectDriver,
  selectedDriverId,
  className = "",
}: RoadRoutePreviewProps) {
  const [route, setRoute] = useState<GeoRouteResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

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
    return (
      <div className={`space-y-3 rounded-3xl border border-border/70 bg-card p-3.5 sm:p-4 shadow-sm ${className}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Campus Route Map
            </span>
            <Badge variant="secondary" className="text-[10px] px-2 py-0 bg-primary/10 text-primary border-primary/20 font-semibold">
              Live Campus View
            </Badge>
          </div>
          <span className="text-[11px] text-muted-foreground hidden sm:inline">Select pickup & destination to route</span>
        </div>
        <div className="relative group overflow-hidden rounded-2xl border border-border/60">
          <GeoMap
            className="h-56 sm:h-72 w-full rounded-2xl"
            zoom={14}
            availableDrivers={availableDrivers}
            onSelectDriver={onSelectDriver}
            selectedDriverId={selectedDriverId}
            showRecenterButton={false}
          />
          <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 rounded-xl bg-background/95 backdrop-blur-md px-3 py-2 border border-border/70 text-[11px] font-medium text-foreground flex items-center gap-2 shadow-md">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
            <span className="truncate">Select your pickup & dropoff location above to preview real-road route</span>
          </div>
        </div>
      </div>
    );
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

  const openInGoogleMaps = () => {
    window.open(
      `https://www.google.com/maps/dir/?api=1&origin=${sLat},${sLng}&destination=${dLat},${dLng}&travelmode=driving`,
      "_blank",
      "noopener,noreferrer",
    );
  };

  return (
    <>
      <div className={`space-y-3 rounded-3xl border border-border/70 bg-card p-4 shadow-sm ${className}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Road Route Preview
            </span>
            {route && (
              <Badge variant="secondary" className="text-[10px] px-2 py-0 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20 font-semibold">
                Real-Road GPS Route
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Distance & Time stats badge */}
            {loading ? (
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground animate-pulse">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                Calculating…
              </span>
            ) : route ? (
              <div className="flex items-center gap-2.5 text-xs font-semibold">
                <span className="flex items-center gap-1 text-foreground">
                  <Navigation className="h-3.5 w-3.5 text-primary" />
                  {route.distanceKm} km
                </span>
                <span className="flex items-center gap-1 text-muted-foreground">
                  <Clock className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                  ~{route.durationMinutes} min
                </span>
              </div>
            ) : error ? (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <AlertCircle className="h-3.5 w-3.5 text-amber-500" />
                Route unavailable
              </span>
            ) : null}

            {/* Expand / Full View Button */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsExpanded(true)}
              className="h-7 px-2 rounded-xl text-[11px] font-bold gap-1 border-border/80 hover:bg-secondary/80"
              title="Expand to Fullscreen Map"
            >
              <Maximize2 className="h-3 w-3 text-primary" />
              <span className="hidden sm:inline">Expand</span>
            </Button>
          </div>
        </div>

        {/* Map rendering */}
        <div className="relative group">
          <GeoMap
            source={sourceGeo}
            destination={destGeo}
            routeCoordinates={route?.geometry?.coordinates}
            availableDrivers={availableDrivers}
            onSelectDriver={onSelectDriver}
            selectedDriverId={selectedDriverId}
            className="h-64 sm:h-72 w-full rounded-2xl"
          />

          {/* Mobile Quick Tap Overlay Hint */}
          <button
            type="button"
            onClick={() => setIsExpanded(true)}
            className="absolute top-2.5 left-2.5 z-[400] flex items-center gap-1 px-2.5 py-1 rounded-full bg-background/85 hover:bg-background text-[10px] font-bold text-foreground shadow-md backdrop-blur-sm border border-border/60 transition-all sm:hidden"
          >
            <Maximize2 className="h-3 w-3 text-primary" />
            <span>Full Map View</span>
          </button>
        </div>
      </div>

      {/* Fullscreen Mobile Interactive Route Modal */}
      {isExpanded && (
        <div className="fixed inset-0 z-50 flex flex-col bg-slate-950 animate-in fade-in-0 duration-200">
          {/* Top Floating App Bar */}
          <div className="absolute top-3 left-3 right-3 z-[1000] flex items-center justify-between pointer-events-none gap-2">
            <div className="pointer-events-auto flex items-center gap-2 bg-slate-950/90 text-white px-3.5 py-2 rounded-full border border-slate-800 shadow-2xl backdrop-blur-md max-w-[calc(100vw-110px)] truncate">
              <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0"></span>
              <div className="text-xs font-bold truncate">
                <span className="text-emerald-400">{sourceGeo.label}</span>
                <span className="text-slate-400 mx-1.5">→</span>
                <span>{destGeo.label}</span>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => setIsExpanded(false)}
              className="pointer-events-auto h-10 w-10 rounded-full bg-slate-950/90 text-white border-slate-800 shadow-2xl hover:bg-slate-900 backdrop-blur-md shrink-0"
              aria-label="Close full view"
            >
              <X className="h-5 w-5" />
            </Button>
          </div>

          {/* Full-Height Base Map */}
          <div className="flex-1 w-full h-full relative z-0">
            <GeoMap
              source={sourceGeo}
              destination={destGeo}
              routeCoordinates={route?.geometry?.coordinates}
              availableDrivers={availableDrivers}
              onSelectDriver={onSelectDriver}
              selectedDriverId={selectedDriverId}
              className="h-full w-full rounded-none border-0"
            />
          </div>

          {/* Bottom Floating Control Bar */}
          <div className="absolute bottom-4 left-3 right-3 z-[1000] max-w-md mx-auto">
            <div className="rounded-3xl border border-slate-800 bg-slate-950/95 backdrop-blur-xl p-4 shadow-2xl space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-200">
                <div className="flex items-center gap-2">
                  <Badge className="bg-emerald-500/20 text-emerald-400 border-emerald-500/30 text-[10px] uppercase font-bold">
                    Real-Road GPS
                  </Badge>
                  {route && (
                    <span className="font-semibold text-white">
                      {route.distanceKm} km · ~{route.durationMinutes} min drive
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setIsExpanded(false)}
                  className="text-xs font-semibold text-slate-400 hover:text-white"
                >
                  Close
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  onClick={openInGoogleMaps}
                  className="h-10 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold gap-1.5 shadow-md"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  Google Maps
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsExpanded(false)}
                  className="h-10 rounded-2xl bg-slate-900 border-slate-800 text-slate-200 hover:bg-slate-800 text-xs font-bold"
                >
                  Back to Form
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
