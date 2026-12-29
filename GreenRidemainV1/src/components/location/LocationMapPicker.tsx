import React, { useState, useEffect, useRef, useMemo } from 'react';
import { MapPin, Navigation, Check, X, Loader2, Compass } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { reverseGeocode } from '@/lib/api/geo';
import { getBrowserLocation } from '@/lib/location-presets';
import { toast } from 'sonner';
import 'leaflet/dist/leaflet.css';

export interface LocationMapPickerProps {
  isOpen: boolean;
  title?: string;
  initialLat?: number;
  initialLng?: number;
  onConfirm: (location: { address: string; latitude: number; longitude: number; name: string }) => void;
  onCancel: () => void;
}

export function LocationMapPicker({
  isOpen,
  title = 'Choose on Map',
  initialLat,
  initialLng,
  onConfirm,
  onCancel,
}: LocationMapPickerProps) {
  const [mounted, setMounted] = useState(false);
  const [LInstance, setLInstance] = useState<any>(null);
  const [ReactLeaflet, setReactLeaflet] = useState<any>(null);

  // Default to Ahmedabad LJ Campus or provided coords
  const defaultLat = initialLat && Number.isFinite(initialLat) ? initialLat : 22.9975;
  const defaultLng = initialLng && Number.isFinite(initialLng) ? initialLng : 72.4888;

  const [position, setPosition] = useState<[number, number]>([defaultLat, defaultLng]);
  const [address, setAddress] = useState<string>('');
  const [area, setArea] = useState<string>('Ahmedabad');
  const [loadingAddress, setLoadingAddress] = useState(false);
  const [gpsLocating, setGpsLocating] = useState(false);
  const markerRef = useRef<any>(null);
  const lookup = useRef(0);

  // Lazy load leaflet in browser
  useEffect(() => {
    let live = true;
    setMounted(true);
    Promise.all([import('leaflet'), import('react-leaflet')])
      .then(([leafletModule, reactLeafletModule]) => {
        if (!live) return;
        delete (leafletModule.default.Icon.Default.prototype as any)._getIconUrl;
        leafletModule.default.Icon.Default.mergeOptions({
          iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
          iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
          shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
        });
        setLInstance(leafletModule.default);
        setReactLeaflet(reactLeafletModule);
      })
      .catch((err) => console.error('Failed to load Leaflet:', err));
    return () => {
      live = false;
    };
  }, []);

  // Update position when modal opens with initial coordinates
  useEffect(() => {
    if (isOpen) {
      const lat = initialLat && Number.isFinite(initialLat) ? initialLat : 22.9975;
      const lng = initialLng && Number.isFinite(initialLng) ? initialLng : 72.4888;
      setPosition([lat, lng]);
      fetchAddress(lat, lng);
    }
  }, [isOpen, initialLat, initialLng]);

  const fetchAddress = async (lat: number, lng: number) => {
    // The address shown always belongs to the pin: the last place's address goes at once, and a late
    // answer for an earlier place is ignored.
    const id = ++lookup.current;
    setAddress('');
    setArea('');
    setLoadingAddress(true);
    const res = await reverseGeocode(lat, lng); // has a fallback, never fails
    if (id !== lookup.current) return;
    setAddress(res.formattedAddress);
    setArea(res.area || res.city || 'Ahmedabad');
    setLoadingAddress(false);
  };

  const handleUseGps = async () => {
    setGpsLocating(true);
    try {
      const browserPos = await getBrowserLocation();
      const newPos: [number, number] = [browserPos.lat, browserPos.lng];
      setPosition(newPos);
      await fetchAddress(browserPos.lat, browserPos.lng);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Your location could not be found.');
    } finally {
      setGpsLocating(false);
    }
  };

  const handleConfirm = () => {
    onConfirm({
      address: address || `Selected Location (${position[0].toFixed(4)}, ${position[1].toFixed(4)})`,
      name: area || address || 'Pinned Location',
      latitude: Number(position[0].toFixed(6)),
      longitude: Number(position[1].toFixed(6)),
    });
  };

  if (!isOpen) return null;

  const { MapContainer, TileLayer, Marker, useMapEvents } = ReactLeaflet || {};

  // Child component to listen for map clicks and flyTo
  function MapEventsHandler() {
    const map = useMapEvents({
      click(e: any) {
        const newPos: [number, number] = [e.latlng.lat, e.latlng.lng];
        setPosition(newPos);
        fetchAddress(e.latlng.lat, e.latlng.lng);
      },
    });

    useEffect(() => {
      if (map) {
        map.flyTo(position, map.getZoom() || 15, { animate: true });
      }
    }, [position, map]);

    return null;
  }

  const eventHandlers = {
    dragend() {
      const marker = markerRef.current;
      if (marker != null) {
        const latlng = marker.getLatLng();
        const newPos: [number, number] = [latlng.lat, latlng.lng];
        setPosition(newPos);
        fetchAddress(latlng.lat, latlng.lng);
      }
    },
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-in fade-in-0 duration-200">
      <div className="relative flex flex-col w-full max-w-2xl max-h-[92vh] rounded-3xl border border-border/80 bg-card text-card-foreground shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-muted/20">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-primary/10 text-primary">
              <MapPin className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground">{title}</h2>
              <p className="text-xs text-muted-foreground">Click map or drag the pin to set your exact location</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-2 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Map Container */}
        <div className="relative flex-1 w-full min-h-[320px] sm:min-h-[400px] bg-muted/40">
          {(!mounted || !LInstance || !ReactLeaflet) ? (
            <div className="h-full w-full flex flex-col items-center justify-center gap-2 text-xs text-muted-foreground animate-pulse">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
              <span>Loading Ahmedabad Map…</span>
            </div>
          ) : (
            <MapContainer
              center={position}
              zoom={15}
              scrollWheelZoom={true}
              style={{ height: '100%', width: '100%', minHeight: '320px', zIndex: 1 }}
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png"
                maxZoom={19}
              />
              <Marker
                draggable={true}
                eventHandlers={eventHandlers}
                position={position}
                ref={markerRef}
                icon={LInstance.divIcon({
                  className: "custom-picker-pin",
                  html: `
                    <div style="display:flex;flex-direction:column;align-items:center;user-select:none;cursor:grab;">
                      <div style="background:#059669;color:#ffffff;padding:3px 9px;border-radius:9999px;font-size:10px;font-weight:800;letter-spacing:0.04em;display:flex;align-items:center;gap:4px;box-shadow:0 4px 14px rgba(5,150,105,0.45);border:1.5px solid #ffffff;white-space:nowrap;">
                        <span style="width:6px;height:6px;border-radius:50%;background:#6ee7b7;display:inline-block;"></span>
                        PIN LOCATION
                      </div>
                      <div style="width:12px;height:12px;border-radius:50%;background:#059669;border:2.5px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.3);margin-top:-2px;"></div>
                      <div style="width:2px;height:7px;background:#059669;"></div>
                    </div>
                  `,
                  iconSize: [100, 46],
                  iconAnchor: [50, 44],
                })}
              />
              <MapEventsHandler />
            </MapContainer>
          )}

          {/* Floating GPS button on map */}
          <button
            type="button"
            onClick={handleUseGps}
            disabled={gpsLocating}
            className="absolute top-4 right-4 z-[400] flex items-center gap-1.5 px-3 py-2 rounded-xl bg-background/95 hover:bg-background border border-border shadow-lg text-xs font-semibold text-primary transition-all active:scale-95 disabled:opacity-50"
          >
            <Navigation className={`h-3.5 w-3.5 ${gpsLocating ? 'animate-spin' : ''}`} />
            <span>{gpsLocating ? 'Locating…' : 'Locate Me'}</span>
          </button>

          {/* Pin Drag Hint */}
          <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-[400] px-3 py-1 rounded-full bg-background/90 border border-border/80 shadow-md text-[11px] font-medium text-foreground backdrop-blur flex items-center gap-1.5">
            <Compass className="h-3 w-3 text-primary" />
            <span>Drag pin or click map to move</span>
          </div>
        </div>

        {/* Selected Location Information Card */}
        <div className="p-4 bg-card border-t border-border space-y-3">
          <div className="rounded-2xl border border-border/60 bg-muted/30 p-3 flex items-start gap-3">
            <div className="mt-0.5 p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600">
              <MapPin className="h-4 w-4" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Selected Address
                </span>
                {loadingAddress && (
                  <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                    <Loader2 className="h-3 w-3 animate-spin" /> Finding address…
                  </span>
                )}
              </div>
              <p className="text-sm font-semibold text-foreground truncate mt-0.5">
                {address || 'Fetching address details…'}
              </p>
              <p className="text-xs font-mono text-muted-foreground mt-0.5">
                Lat: {position[0].toFixed(5)}, Lng: {position[1].toFixed(5)}
              </p>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-1">
            <Button type="button" variant="outline" onClick={onCancel} className="rounded-xl text-xs h-10 px-4">
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleConfirm}
              className="rounded-xl text-xs h-10 px-5 gap-1.5 bg-primary text-primary-foreground font-semibold shadow-md hover:opacity-90 active:scale-95"
            >
              <Check className="h-4 w-4" />
              Confirm Location
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
