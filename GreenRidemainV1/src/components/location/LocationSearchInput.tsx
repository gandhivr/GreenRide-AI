import React, { useState, useEffect, useRef } from "react";
import { MapPin, Navigation, Search, X, Check, Loader2, Map, AlertCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  LocationSearchResult,
  searchLocations,
  isValidCoordinate,
  snapOrFormatGpsLocation,
} from "@/lib/location-search";
import { LOCATION_PRESETS, getBrowserLocation } from "@/lib/location-presets";
import { LocationMapPicker } from "./LocationMapPicker";

export interface SelectedLocationData {
  address: string;
  latitude: number;
  longitude: number;
  name: string;
}

interface LocationSearchInputProps {
  label?: string;
  placeholder?: string;
  value: string;
  coordinates?: {
    lat?: number;
    lng?: number;
  };
  onSelectLocation: (data: SelectedLocationData) => void;
  onClear?: () => void;
  presetIds?: string[];
  enableGpsButton?: boolean;
  enableMapPicker?: boolean;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  inputClassName?: string;
  error?: string;
  accentColor?: "primary" | "emerald";
}

export const LocationSearchInput: React.FC<LocationSearchInputProps> = ({
  label,
  placeholder = "Search area or landmark in Ahmedabad...",
  value,
  coordinates,
  onSelectLocation,
  onClear,
  presetIds = [],
  enableGpsButton = true,
  enableMapPicker = true,
  required = false,
  disabled = false,
  className = "",
  inputClassName = "",
  error: externalError,
  accentColor = "primary",
}) => {
  const [query, setQuery] = useState(value || "");
  const [isOpen, setIsOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<LocationSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number>(-1);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [mapPickerOpen, setMapPickerOpen] = useState(false);
  const [localError, setLocalError] = useState<string>("");

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Sync internal text with incoming value prop
  useEffect(() => {
    setQuery(value || "");
  }, [value]);

  // Click outside listener
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        // If user typed something but coordinates aren't valid
        if (query.trim() && (!coordinates?.lat || !coordinates?.lng)) {
          setLocalError("Please select a location from suggestions so we can get coordinates.");
        }
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [query, coordinates]);

  // Debounced search with quota protection (350ms debounce)
  useEffect(() => {
    if (!isOpen) return;

    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const results = await searchLocations(query, { enableOnline: true, limit: 8 });
        if (active) {
          setSuggestions(results);
          setSelectedIndex(-1);
        }
      } finally {
        if (active) setLoading(false);
      }
    }, 350);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, isOpen]);

  const handleSelect = (loc: LocationSearchResult) => {
    const address = loc.fullAddress || `${loc.name}, ${loc.area ? loc.area + ", " : ""}${loc.city}`;
    setQuery(address);
    setIsOpen(false);
    setLocalError("");
    onSelectLocation({
      address,
      name: loc.name,
      latitude: loc.latitude,
      longitude: loc.longitude,
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || suggestions.length === 0) {
      if (e.key === "ArrowDown") {
        setIsOpen(true);
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev < suggestions.length - 1 ? prev + 1 : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : suggestions.length - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (selectedIndex >= 0 && selectedIndex < suggestions.length) {
        handleSelect(suggestions[selectedIndex]);
      } else if (suggestions.length > 0) {
        handleSelect(suggestions[0]);
      }
    } else if (e.key === "Escape") {
      setIsOpen(false);
    }
  };

  const handleClear = () => {
    setQuery("");
    setIsOpen(false);
    setLocalError("");
    setSelectedIndex(-1);
    onClear?.();
    inputRef.current?.focus();
  };

  const handleGps = async () => {
    setGpsLoading(true);
    setLocalError("");
    try {
      const pos = await getBrowserLocation();
      const snapped = snapOrFormatGpsLocation(pos.lat, pos.lng);
      setQuery(snapped.label);
      onSelectLocation({
        address: snapped.label,
        name: snapped.label,
        latitude: snapped.latitude,
        longitude: snapped.longitude,
      });
    } catch (err: any) {
      setLocalError(err.message || "Unable to acquire GPS coordinates.");
    } finally {
      setGpsLoading(false);
    }
  };

  const handleMapPickerConfirm = (loc: { address: string; latitude: number; longitude: number; name: string }) => {
    setQuery(loc.address);
    setIsOpen(false);
    setLocalError("");
    setMapPickerOpen(false);
    onSelectLocation({
      address: loc.address,
      name: loc.name,
      latitude: loc.latitude,
      longitude: loc.longitude,
    });
  };

  const handlePresetClick = (presetId: string) => {
    const preset = LOCATION_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const cleanName = preset.name.replace("📍 ", "");
    const address = `${cleanName}, Ahmedabad`;
    setQuery(address);
    setIsOpen(false);
    setLocalError("");
    onSelectLocation({
      address,
      name: cleanName,
      latitude: preset.lat,
      longitude: preset.lng,
    });
  };

  const displayError = externalError || localError;
  const hasCoordinates = isValidCoordinate(coordinates?.lat, coordinates?.lng);
  const pinColor = accentColor === "emerald" ? "text-emerald-600" : "text-primary";

  return (
    <div ref={containerRef} className={`space-y-1.5 relative ${className}`}>
      {/* Header with Label and Action Buttons (GPS & Choose on Map) */}
      {(label || enableGpsButton || enableMapPicker) && (
        <div className="flex items-center justify-between text-sm">
          {label && (
            <label className="font-semibold flex items-center gap-1.5 text-foreground">
              <MapPin className={`h-4 w-4 ${pinColor}`} />
              {label}
              {required && <span className="text-destructive">*</span>}
            </label>
          )}
          <div className="flex items-center gap-2.5 ml-auto">
            {enableGpsButton && (
              <button
                type="button"
                disabled={disabled || gpsLoading}
                onClick={handleGps}
                className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 transition-colors disabled:opacity-50"
              >
                <Navigation className={`h-3 w-3 ${gpsLoading ? "animate-spin" : ""}`} />
                {gpsLoading ? "Locating..." : "Use My GPS"}
              </button>
            )}
            {enableMapPicker && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => setMapPickerOpen(true)}
                className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1 transition-colors disabled:opacity-50"
              >
                <Map className="h-3 w-3" />
                Choose on Map
              </button>
            )}
          </div>
        </div>
      )}

      {/* Search Input Box */}
      <div className="relative">
        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
          <Search className="h-4 w-4 text-muted-foreground" />
        </div>

        <Input
          ref={inputRef}
          type="text"
          value={query}
          disabled={disabled}
          placeholder={placeholder}
          className={`pl-9 pr-16 h-11 text-sm bg-background transition-all ${
            hasCoordinates ? "border-emerald-500/50 focus-visible:ring-emerald-500/30" : ""
          } ${displayError ? "border-destructive focus-visible:ring-destructive/30" : ""} ${inputClassName}`}
          onChange={(e) => {
            const val = e.target.value;
            setQuery(val);
            setIsOpen(true);
            setLocalError("");
          }}
          onFocus={() => {
            setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          autoComplete="off"
        />

        {/* Right Action Icons (Clear / Coordinate Indicator) */}
        <div className="absolute inset-y-0 right-0 pr-2.5 flex items-center gap-1">
          {loading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
          {hasCoordinates && !loading && (
            <span
              title={`Coordinates set: ${coordinates?.lat?.toFixed(4)}, ${coordinates?.lng?.toFixed(4)}`}
              className="flex items-center justify-center h-5 w-5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400"
            >
              <Check className="h-3 w-3" />
            </span>
          )}
          {query && !disabled && (
            <button
              type="button"
              onClick={handleClear}
              className="p-1 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors"
              title="Clear location"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Autocomplete Dropdown */}
      {isOpen && (
        <div className="absolute z-50 left-0 right-0 mt-1 max-h-72 overflow-y-auto rounded-xl border border-border bg-popover text-popover-foreground shadow-2xl animate-in fade-in-0 zoom-in-95">
          <div className="p-1.5 space-y-0.5">
            <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
              <span>Ahmedabad Suggestions</span>
              {loading && <span className="text-[10px] normal-case opacity-70">Searching locations…</span>}
            </div>

            {suggestions.map((loc, idx) => {
              const isSelected = selectedIndex === idx;
              return (
                <div
                  key={loc.id}
                  onMouseDown={(e) => {
                    e.preventDefault(); // Prevents blur before click registers
                    handleSelect(loc);
                  }}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`flex items-start gap-2.5 px-3 py-2 rounded-lg cursor-pointer transition-colors ${
                    isSelected ? "bg-accent text-accent-foreground" : "hover:bg-muted/60"
                  }`}
                >
                  <div className="mt-0.5 flex-shrink-0">
                    <MapPin
                      className={`h-4 w-4 ${
                        loc.isCampusPreset
                          ? "text-primary"
                          : loc.source === "geoapify"
                            ? "text-sky-600 dark:text-sky-400"
                            : "text-muted-foreground"
                      }`}
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-sm font-semibold truncate text-foreground">{loc.name}</span>
                      {loc.isCampusPreset ? (
                        <Badge
                          variant="secondary"
                          className="text-[10px] px-1.5 py-0 h-4 bg-primary/10 text-primary border-primary/20"
                        >
                          Campus preset
                        </Badge>
                      ) : loc.source === "geoapify" ? (
                        <Badge
                          variant="secondary"
                          className="text-[10px] px-1.5 py-0 h-4 bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20"
                        >
                          Geoapify
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 text-muted-foreground border-border">
                          Local
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground truncate">
                      {loc.fullAddress || `${loc.area ? loc.area + ", " : ""}${loc.city}`}
                    </p>
                  </div>
                </div>
              );
            })}

            {suggestions.length === 0 && !loading && (
              <div className="px-3 py-4 text-center text-xs text-muted-foreground">
                No matching locations found in Ahmedabad. Try typing an area like{" "}
                <span className="font-semibold text-foreground">Bapunagar</span>,{" "}
                <span className="font-semibold text-foreground">Maninagar</span>, or{" "}
                <span className="font-semibold text-foreground">Vastrapur</span>, or use{" "}
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    setMapPickerOpen(true);
                  }}
                  className="font-semibold text-primary underline"
                >
                  Choose on Map
                </button>
                .
              </div>
            )}
          </div>
        </div>
      )}

      {/* Preset Quick Chips */}
      {presetIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-[10px] font-semibold text-muted-foreground uppercase mr-0.5">Quick:</span>
          {presetIds.map((id) => {
            const p = LOCATION_PRESETS.find((x) => x.id === id);
            if (!p) return null;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => handlePresetClick(p.id)}
                className="rounded-full border border-border bg-muted/40 px-2.5 py-0.5 text-[11px] font-medium text-foreground hover:border-primary hover:bg-primary/5 hover:text-primary transition-all active:scale-95"
              >
                {p.name}
              </button>
            );
          })}
        </div>
      )}

      {/* User-friendly Validation Notice */}
      {displayError && (
        <p className="text-xs font-medium text-destructive flex items-center gap-1.5 pt-0.5 animate-in fade-in-50">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {displayError}
        </p>
      )}

      {/* Interactive Map Picker Modal */}
      <LocationMapPicker
        isOpen={mapPickerOpen}
        title={`Choose ${label || "Location"} on Map`}
        initialLat={coordinates?.lat}
        initialLng={coordinates?.lng}
        onConfirm={handleMapPickerConfirm}
        onCancel={() => setMapPickerOpen(false)}
      />
    </div>
  );
};
