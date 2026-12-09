import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Loader2, Lock, ShieldCheck, Bell, Phone, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { SectionPage } from "@/components/role/SectionPage";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiRequest } from "@/lib/ride-api";
import { SOS_ENABLED } from "@/lib/features";
import {
  formFromSettings,
  settingsPatch,
  validateSettings,
  type ServerSettings,
  type SettingsErrors,
  type SettingsForm,
} from "@/lib/settings-form";

/**
 * M7 / F4: the real settings page for students and drivers. Everything shown here is loaded from
 * and saved to GET/PATCH /api/auth/settings; nothing is a placeholder.
 */
export function AccountSettings({ role }: { role: "student" | "driver" }) {
  const [server, setServer] = useState<ServerSettings | null>(null);
  const [original, setOriginal] = useState<SettingsForm | null>(null);
  const [form, setForm] = useState<SettingsForm | null>(null);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<SettingsErrors>({});

  const load = useCallback(async () => {
    setLoadError("");
    try {
      const s = await apiRequest<ServerSettings>("/auth/settings");
      const f = formFromSettings(s);
      setServer(s);
      setOriginal(f);
      setForm(f);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Could not load your settings.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const nameLocked = Boolean(server?.profile.nameLocked);
  const patch = useMemo(
    () => (original && form ? settingsPatch(original, form, nameLocked) : {}),
    [original, form, nameLocked],
  );
  const dirty = Object.keys(patch).length > 0;

  const set = <K extends keyof SettingsForm>(key: K, value: SettingsForm[K]) => {
    setForm((f) => (f ? { ...f, [key]: value } : f));
    setErrors((e) => ({ ...e, [key]: undefined }));
    setSaveError("");
  };

  const save = async () => {
    if (!form || !original) return;
    const found = validateSettings(form, original);
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;
    setSaving(true);
    setSaveError("");
    try {
      const s = await apiRequest<ServerSettings>("/auth/settings", "PATCH", patch);
      const f = formFromSettings(s);
      setServer(s);
      setOriginal(f);
      setForm(f);
      try {
        const stored = JSON.parse(localStorage.getItem("user") || "null");
        if (stored) {
          localStorage.setItem(
            "user",
            JSON.stringify({ ...stored, fullName: s.profile.fullName, phone: s.profile.phone }),
          );
        }
      } catch {
        /* the cached profile is a convenience only */
      }
      toast.success("Settings saved");
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Could not save your settings.");
    } finally {
      setSaving(false);
    }
  };

  const subtitle =
    "Your profile, emergency contact and notifications. Changes are saved to your account.";

  if (loadError) {
    return (
      <SectionPage title="Settings" subtitle={subtitle}>
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-3xl border border-destructive/40 bg-destructive/5 p-6 text-sm"
        >
          {loadError}
          <Button variant="outline" className="rounded-xl" onClick={() => void load()}>
            Try again
          </Button>
        </div>
      </SectionPage>
    );
  }

  if (!form || !server) {
    return (
      <SectionPage title="Settings" subtitle={subtitle}>
        <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading your settings…
        </div>
      </SectionPage>
    );
  }

  const field = (
    id: "fullName" | "phone" | "contactName" | "contactPhone" | "contactRelationship",
    label: string,
    props: { placeholder?: string; type?: string; disabled?: boolean; hint?: string } = {},
  ) => (
    <div>
      <Label
        htmlFor={`settings-${id}`}
        className="text-xs uppercase tracking-wider text-muted-foreground"
      >
        {label}
      </Label>
      <Input
        id={`settings-${id}`}
        className="mt-1.5 h-11 rounded-2xl"
        type={props.type || "text"}
        value={form[id]}
        placeholder={props.placeholder}
        disabled={props.disabled}
        aria-invalid={Boolean(errors[id])}
        aria-describedby={errors[id] || props.hint ? `settings-${id}-note` : undefined}
        onChange={(e) => set(id, e.target.value)}
      />
      {errors[id] ? (
        <p id={`settings-${id}-note`} className="mt-1 text-xs text-destructive">
          {errors[id]}
        </p>
      ) : props.hint ? (
        <p id={`settings-${id}-note`} className="mt-1 text-xs text-muted-foreground">
          {props.hint}
        </p>
      ) : null}
    </div>
  );

  const toggle = (
    key: "commuteAlerts" | "systemAnnouncements" | "emailNotifications",
    title: string,
    note: string,
  ) => (
    <div className="flex items-start justify-between gap-4 rounded-2xl border border-border/60 bg-secondary/40 p-3">
      <div>
        <div className="text-sm font-medium" id={`settings-${key}-label`}>
          {title}
        </div>
        <div className="text-xs text-muted-foreground">{note}</div>
      </div>
      <Switch
        aria-labelledby={`settings-${key}-label`}
        checked={form[key]}
        onCheckedChange={(v) => set(key, v)}
      />
    </div>
  );

  const locked = (title: string, note: string) => (
    <div className="flex items-start justify-between gap-4 rounded-2xl border border-border/60 bg-secondary/20 p-3">
      <div>
        <div className="text-sm font-medium">{title}</div>
        <div className="text-xs text-muted-foreground">{note}</div>
      </div>
      <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
        <Lock className="h-3.5 w-3.5" /> Always on
      </span>
    </div>
  );

  const card = "rounded-3xl border border-border/60 bg-card p-6 shadow-elegant";

  return (
    <SectionPage title="Settings" subtitle={subtitle}>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className={card} aria-labelledby="settings-profile">
          <h2 id="settings-profile" className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck className="h-4 w-4 text-primary" /> Profile
          </h2>
          <div className="mt-4 grid gap-4">
            {field("fullName", "Name", {
              disabled: nameLocked,
              hint: nameLocked
                ? "Your name is linked to your checked ID or driver record, so only a reviewer can correct it."
                : undefined,
            })}
            <div>
              <Label
                htmlFor="settings-email"
                className="text-xs uppercase tracking-wider text-muted-foreground"
              >
                Email
              </Label>
              <Input
                id="settings-email"
                className="mt-1.5 h-11 rounded-2xl"
                value={server.profile.email}
                disabled
              />
            </div>
            {field("phone", "Your phone", { type: "tel", placeholder: "+91 98765 43210" })}
          </div>
        </section>

        <section className={card} aria-labelledby="settings-contact">
          <h2 id="settings-contact" className="flex items-center gap-2 text-sm font-semibold">
            <Phone className="h-4 w-4 text-primary" /> Emergency contact
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            GreenRide does not contact this person automatically. In an emergency, call 112 first.
          </p>
          <div className="mt-4 grid gap-4">
            {field("contactName", "Name", { placeholder: "Someone you trust" })}
            {field("contactRelationship", "Relationship", { placeholder: "e.g. Parent" })}
            {field("contactPhone", "Phone", { type: "tel", placeholder: "+91 98765 43210" })}
          </div>
        </section>

        <section className={card} aria-labelledby="settings-notifications">
          <h2 id="settings-notifications" className="flex items-center gap-2 text-sm font-semibold">
            <Bell className="h-4 w-4 text-primary" /> Notifications
          </h2>
          <div className="mt-4 grid gap-3">
            {locked(
              role === "driver" ? "Ride requests and trip updates" : "Booking and trip updates",
              "Requests, acceptances, boarding and trip changes.",
            )}
            {locked(
              "Safety alerts",
              SOS_ENABLED ? "SOS and safety messages." : "Safety messages from GreenRide.",
            )}
            {toggle(
              "commuteAlerts",
              "Saved-ride alerts",
              "When a ride matching a saved route is published.",
            )}
            {toggle("systemAnnouncements", "Announcements", "Messages from the GreenRide team.")}
            {toggle(
              "emailNotifications",
              "Email copies",
              "Also send eligible notifications by email.",
            )}
            <p className="text-xs text-muted-foreground">
              Phone push notifications are not available yet; notifications appear in the app.
            </p>
          </div>
        </section>

        <section className={card} aria-labelledby="settings-security">
          <h2 id="settings-security" className="flex items-center gap-2 text-sm font-semibold">
            <KeyRound className="h-4 w-4 text-primary" /> Password
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            We email you a code to set a new password. Changing it signs you out on every device.
          </p>
          <Button asChild variant="outline" className="mt-4 rounded-xl">
            <Link to="/student/forgot">Change password</Link>
          </Button>
          <p className="mt-4 text-xs text-muted-foreground">
            Dark mode is on the moon button in the top bar (saved on this device).
          </p>
        </section>
      </div>

      <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-end gap-3 rounded-2xl bg-background/80 p-2 backdrop-blur">
        <div role="alert" aria-live="assertive" className="text-sm text-destructive">
          {saveError}
        </div>
        <span role="status" aria-live="polite" className="text-xs text-muted-foreground">
          {dirty ? "Unsaved changes" : "All changes saved"}
        </span>
        <Button
          variant="outline"
          className="rounded-xl"
          disabled={!dirty || saving}
          onClick={() => {
            setForm(original);
            setErrors({});
            setSaveError("");
          }}
        >
          Discard
        </Button>
        <Button className="rounded-xl" disabled={!dirty || saving} onClick={() => void save()}>
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Save changes
        </Button>
      </div>
    </SectionPage>
  );
}
