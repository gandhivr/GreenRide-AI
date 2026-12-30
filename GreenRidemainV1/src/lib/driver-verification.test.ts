import assert from "node:assert/strict";
import { test } from "node:test";
import {
  documentSteps,
  fillIn,
  savedForms,
  stepAfter,
  verificationStage,
} from "./driver-verification.ts";

test("only a submitted application is shown as waiting for a reviewer", () => {
  assert.equal(verificationStage("MANUAL_REVIEW"), "waiting");
  assert.equal(verificationStage("UNDER_REVIEW"), "waiting");
  for (const s of ["PENDING_DOCUMENTS", "OCR_PROCESSING", "DETAILS_CONFIRMATION", undefined])
    assert.equal(verificationStage(s), "unfinished", String(s));
});

test("a failed automatic check asks the driver to fix it, unless a reviewer closed the case", () => {
  for (const s of [
    "REJECTED",
    "LICENSE_EXPIRED",
    "STUDENT_VERIFICATION_FAILED",
    "DOCUMENT_VERIFICATION_FAILED",
  ]) {
    assert.equal(verificationStage(s), "fix", s);
    assert.equal(verificationStage(s, false), "closed", s);
  }
  assert.equal(verificationStage("VERIFIED"), "verified");
});

test("a document counts as saved only when the server has its photo and its details", () => {
  assert.deepEqual(
    documentSteps({ driverProfile: null, vehicle: null }).map((s) => s.saved),
    [false, false, false],
  );
  const steps = documentSteps({
    driverProfile: {
      studentIdCardFront: "ref",
      studentId: "TEST-1",
      studentName: "Test Driver",
      licenseName: "Test Driver",
      drivingLicenseNumber: "GJ0120200000001",
      validUntil: "2035-01-31T00:00:00.000Z",
    },
    vehicle: { rcDocumentFront: "ref", registrationNumber: "GJ01ZZ0001", ownerName: "Test Driver" },
  });
  assert.deepEqual(
    steps.map((s) => s.saved),
    [true, false, true],
    "typed licence details without a photo are not enough",
  );
  assert.deepEqual(steps[1].fields[2], ["Valid until", "2035-01-31"]);
});

test("server markers for unread numbers are never shown as real numbers", () => {
  const steps = documentSteps({
    driverProfile: { drivingLicenseNumber: "PENDING_1735460000000" },
    vehicle: { registrationNumber: "UNREAD-1735460000000", rcDocumentFront: "ref", ownerName: "X" },
  });
  assert.doesNotMatch(JSON.stringify(steps), /PENDING_|UNREAD-/);
  assert.equal(steps[2].saved, false);
});

test("a Delhi licence number without spaces is a real number, not a server marker", () => {
  const licence = (drivingLicenseNumber: string) =>
    documentSteps({
      driverProfile: {
        drivingLicenseNumber,
        licensePhotoFront: "ref",
        licenseName: "Test Driver",
        validUntil: "2035-01-31T00:00:00.000Z",
      },
    })[1];
  for (const real of ["DL0420110012345", "DL1319990012345", "DL-0420110012345"]) {
    assert.equal(licence(real).saved, true, real);
    assert.deepEqual(licence(real).fields[1], ["Licence number", real]);
  }
  for (const marker of ["DL1735460000000", "DL1798500000000", "DL_1798500000000", ""]) {
    assert.equal(licence(marker).saved, false, marker);
    assert.deepEqual(licence(marker).fields[1], ["Licence number", ""]);
  }
});

test("an approved vehicle is saved and locked, whatever else has to be sent again", () => {
  // The driver sent a new licence photo: he is no longer verified, his vehicle still is.
  const driverProfile = { verificationStatus: "OCR_PROCESSING" };
  const vehicle = { verificationStatus: "approved", registrationNumber: "GJ01ZZ0001" }; // no owner name
  const steps = documentSteps({ driverProfile, vehicle });
  assert.deepEqual(
    steps.map((s) => [s.saved, Boolean(s.locked)]),
    [
      [false, false],
      [false, false],
      [true, true],
    ],
  );
  for (const verificationStatus of ["pending", "rejected"]) {
    const rc = documentSteps({ driverProfile, vehicle: { ...vehicle, verificationStatus } })[2];
    assert.deepEqual([rc.saved, rc.locked], [false, false], verificationStatus);
  }
});

test("a form that is opened again has the saved values, not the start values", () => {
  const start = { ownerName: "", company: "", model: "", vehicleType: "ev_car", seatCapacity: "4" };
  const saved = savedForms({
    vehicle: { ownerName: "Test Driver", company: "Not read from RC", model: "Splendor", vehicleType: "two_wheeler", seatCapacity: 1 },
  }).vehicle;
  assert.deepEqual(fillIn(start, start, saved), {
    ...start,
    ownerName: "Test Driver",
    model: "Splendor",
    vehicleType: "two_wheeler",
    seatCapacity: "1",
  });
});

test("a late answer does not replace what was typed or read from a photo meanwhile", () => {
  const start = { licenseName: "", validUntil: "", vehicleClass: "LMV" };
  const typed = { ...start, licenseName: "New Name" };
  const { licence } = savedForms({
    driverProfile: { licenseName: "Old Name", validUntil: "2035-01-31T00:00:00.000Z", drivingLicenseNumber: "PENDING_1" },
  });
  const form = fillIn(typed, start, licence);
  assert.deepEqual([form.licenseName, form.validUntil, form.vehicleClass], ["New Name", "2035-01-31", "LMV"]);
  assert.doesNotMatch(JSON.stringify(form), /PENDING_/);
});

test("after one document comes the next missing one, or the review", () => {
  const id = { studentIdCardFront: "ref", studentId: "TEST-1", studentName: "Test Driver" };
  const licence = { licensePhotoFront: "ref", drivingLicenseNumber: "GJ0120200000001", licenseName: "Test Driver", validUntil: "2035-01-31" };
  const vehicle = { rcDocumentFront: "ref", registrationNumber: "GJ01ZZ0001", ownerName: "Test Driver" };
  assert.equal(stepAfter("/driver/student-id", null), "/driver/license");
  assert.equal(stepAfter("/driver/license", {}), "/driver/vehicle");
  assert.equal(stepAfter("/driver/vehicle", {}), "/driver/review");
  assert.equal(stepAfter("/driver/student-id", { driverProfile: licence }), "/driver/vehicle");
  assert.equal(stepAfter("/driver/student-id", { driverProfile: { ...id, ...licence }, vehicle }), "/driver/review");
});

test("an approved driver has nothing missing, even after the photos were deleted", () => {
  const steps = documentSteps({ driverProfile: { verificationStatus: "VERIFIED" }, vehicle: null });
  assert.ok(steps.every((s) => s.saved));
});
