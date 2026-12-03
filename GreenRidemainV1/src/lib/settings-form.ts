/**
 * M7 / F4: the settings form shared by the student and driver settings pages.
 * Pure (no React, no fetch) so the rules are unit-tested.
 */

export interface ServerSettings {
  profile: { fullName: string; email: string; phone: string; nameLocked?: boolean };
  emergencyContact: { name: string; phone: string; relationship: string };
  notificationPreferences: {
    channels: { inApp: boolean; email: boolean; sms: boolean };
    categories: {
      rideUpdates: boolean;
      commuteAlerts: boolean;
      safetyAlerts: boolean;
      systemAnnouncements: boolean;
    };
  };
}

export interface SettingsForm {
  fullName: string;
  phone: string;
  contactName: string;
  contactPhone: string;
  contactRelationship: string;
  commuteAlerts: boolean;
  systemAnnouncements: boolean;
  emailNotifications: boolean;
}

export const formFromSettings = (s: ServerSettings): SettingsForm => ({
  fullName: s.profile.fullName || "",
  phone: s.profile.phone || "",
  contactName: s.emergencyContact?.name || "",
  contactPhone: s.emergencyContact?.phone || "",
  contactRelationship: s.emergencyContact?.relationship || "",
  commuteAlerts: s.notificationPreferences?.categories?.commuteAlerts !== false,
  systemAnnouncements: s.notificationPreferences?.categories?.systemAnnouncements !== false,
  emailNotifications: s.notificationPreferences?.channels?.email !== false,
});

export const normalisePhone = (raw: string) =>
  String(raw || "")
    .trim()
    .replace(/[\s\-().]/g, "");
const PHONE = /^\+?\d{10,15}$/;
const PHONE_HINT = "Enter the number with country code, e.g. +91 98765 43210.";

export type SettingsErrors = Partial<Record<keyof SettingsForm, string>>;

/** Field errors shown next to the inputs before anything is sent (the server checks the same rules). */
export function validateSettings(form: SettingsForm, original: SettingsForm): SettingsErrors {
  const errors: SettingsErrors = {};
  const phone = normalisePhone(form.phone);
  if (phone && phone !== normalisePhone(original.phone) && !PHONE.test(phone)) {
    errors.phone = PHONE_HINT;
  }
  const cName = form.contactName.trim();
  const cPhone = normalisePhone(form.contactPhone);
  if (cName && !cPhone) errors.contactPhone = "Add their phone number, or clear the name.";
  if (!cName && cPhone) errors.contactName = "Add their name, or clear the number.";
  if (cPhone && cPhone !== normalisePhone(original.contactPhone) && !PHONE.test(cPhone)) {
    errors.contactPhone = PHONE_HINT;
  }
  if (form.fullName.trim().length < 2) errors.fullName = "Enter your name.";
  return errors;
}

/** Only the changed fields. Never sends `verified`, `sms` or anything the page does not show. */
export function settingsPatch(
  original: SettingsForm,
  form: SettingsForm,
  nameLocked: boolean,
): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  if (!nameLocked && form.fullName.trim() !== original.fullName.trim()) {
    patch.fullName = form.fullName.trim();
  }
  if (normalisePhone(form.phone) !== normalisePhone(original.phone)) {
    patch.phone = normalisePhone(form.phone);
  }
  if (
    form.contactName.trim() !== original.contactName.trim() ||
    normalisePhone(form.contactPhone) !== normalisePhone(original.contactPhone) ||
    form.contactRelationship.trim() !== original.contactRelationship.trim()
  ) {
    patch.emergencyContact = {
      name: form.contactName.trim(),
      phone: normalisePhone(form.contactPhone),
      relationship: form.contactRelationship.trim(),
    };
  }
  const categories: Record<string, boolean> = {};
  if (form.commuteAlerts !== original.commuteAlerts) categories.commuteAlerts = form.commuteAlerts;
  if (form.systemAnnouncements !== original.systemAnnouncements) {
    categories.systemAnnouncements = form.systemAnnouncements;
  }
  const channels: Record<string, boolean> = {};
  if (form.emailNotifications !== original.emailNotifications) {
    channels.email = form.emailNotifications;
  }
  if (Object.keys(categories).length || Object.keys(channels).length) {
    patch.notificationPreferences = {
      ...(Object.keys(categories).length ? { categories } : {}),
      ...(Object.keys(channels).length ? { channels } : {}),
    };
  }
  return patch;
}
