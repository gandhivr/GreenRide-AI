import { test } from "node:test";
import assert from "node:assert/strict";
import {
  formFromSettings,
  settingsPatch,
  validateSettings,
  type ServerSettings,
} from "./settings-form.ts";

const server: ServerSettings = {
  profile: { fullName: "Demo Rider One", email: "demo.rider1@greenride.test", phone: "" },
  emergencyContact: { name: "", phone: "", relationship: "" },
  notificationPreferences: {
    channels: { inApp: true, email: true, sms: false },
    categories: {
      rideUpdates: true,
      commuteAlerts: true,
      safetyAlerts: true,
      systemAnnouncements: true,
    },
  },
};

test("an unchanged form sends nothing", () => {
  const f = formFromSettings(server);
  assert.deepEqual(settingsPatch(f, { ...f }, false), {});
});

test("only changed fields are sent; never verified, sms or safety", () => {
  const f = formFromSettings(server);
  const patch = settingsPatch(
    f,
    { ...f, contactName: "Parent", contactPhone: "+91 98765 43210", commuteAlerts: false },
    false,
  );
  assert.deepEqual(patch, {
    emergencyContact: { name: "Parent", phone: "+919876543210", relationship: "" },
    notificationPreferences: { categories: { commuteAlerts: false } },
  });
  assert.ok(!JSON.stringify(patch).includes("verified"));
  assert.ok(!JSON.stringify(patch).includes("sms"));
});

test("a locked name is never sent", () => {
  const f = formFromSettings(server);
  assert.deepEqual(settingsPatch(f, { ...f, fullName: "Someone Else" }, true), {});
});

test("validation: bad phone, half-filled contact", () => {
  const f = formFromSettings(server);
  assert.ok(validateSettings({ ...f, phone: "12ab" }, f).phone);
  assert.ok(validateSettings({ ...f, contactName: "Parent" }, f).contactPhone);
  assert.ok(validateSettings({ ...f, contactPhone: "+919876543210" }, f).contactName);
  assert.deepEqual(
    validateSettings({ ...f, contactName: "Parent", contactPhone: "+919876543210" }, f),
    {},
  );
});
