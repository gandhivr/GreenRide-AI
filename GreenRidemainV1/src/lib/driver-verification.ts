/** Where a driver application stands, from the server's VerificationLifecycleStatus. */
export type VerificationStage = "verified" | "waiting" | "unfinished" | "fix" | "closed";

/**
 * - verified: may offer rides
 * - waiting: submitted, a reviewer has it
 * - unfinished: not submitted yet (or a reviewer asked for a correction), so nobody is checking it
 * - fix: the automatic check refused it; no reviewer will see it until the driver submits again
 * - closed: a reviewer rejected it or access was revoked; only support can reopen it
 */
export function verificationStage(
  status: string | undefined,
  mayResubmit = true,
): VerificationStage {
  switch (status) {
    case "VERIFIED":
      return "verified";
    case "MANUAL_REVIEW":
    case "UNDER_REVIEW":
      return "waiting";
    case "REJECTED":
    case "LICENSE_EXPIRED":
    case "STUDENT_VERIFICATION_FAILED":
    case "DOCUMENT_VERIFICATION_FAILED":
      return mayResubmit ? "fix" : "closed";
    default:
      return "unfinished";
  }
}

export interface DriverDetails {
  driverProfile?: {
    verificationStatus?: string;
    studentIdCardFront?: string;
    studentId?: string;
    studentName?: string;
    college?: string;
    course?: string;
    academicYear?: string;
    licensePhotoFront?: string;
    licenseName?: string;
    drivingLicenseNumber?: string;
    validFrom?: string;
    validUntil?: string;
    vehicleClass?: string;
  } | null;
  vehicle?: {
    verificationStatus?: string;
    rcDocumentFront?: string;
    ownerName?: string;
    registrationNumber?: string;
    company?: string;
    model?: string;
    vehicleType?: string;
    fuelType?: string;
    color?: string;
    seatCapacity?: number;
  } | null;
}

export interface DocumentStep {
  title: string;
  to: "/driver/student-id" | "/driver/license" | "/driver/vehicle";
  /** The server has the photo and the details. */
  saved: boolean;
  /** Already approved: the server refuses a new photo or other details. */
  locked?: boolean;
  fields: Array<[label: string, value: string]>;
}

/**
 * The server stores markers (PENDING_…, DL_…, UNREAD-…) until a number is known; never show them.
 * Older markers are DL and a time. A real Delhi licence is as long, but has its year after two digits.
 */
function realNumber(value?: string): string {
  const number = value ?? "";
  const marker =
    /^(PENDING_|DL_|UNREAD-)/i.test(number) ||
    (/^DL\d{12,}$/i.test(number) && !/^DL\d{2}(19|20)\d{9}$/i.test(number));
  return marker ? "" : number;
}

const day = (date?: string) => date?.split("T")[0];
/** Stored until the driver types the real make and model. */
const known = (value?: string) => (value === "Not read from RC" ? undefined : value);

/** What the server has of each document, in the fields of its form. */
export function savedForms({ driverProfile: p, vehicle: v }: DriverDetails) {
  return {
    studentId: {
      studentId: p?.studentId,
      studentName: p?.studentName,
      college: p?.college,
      course: p?.course,
      academicYear: p?.academicYear,
    },
    licence: {
      licenseName: p?.licenseName,
      drivingLicenseNumber: realNumber(p?.drivingLicenseNumber),
      validFrom: day(p?.validFrom),
      validUntil: day(p?.validUntil),
      vehicleClass: p?.vehicleClass,
    },
    vehicle: {
      ownerName: v?.ownerName,
      registrationNumber: realNumber(v?.registrationNumber),
      company: known(v?.company),
      model: known(v?.model),
      vehicleType: v?.vehicleType,
      fuelType: v?.fuelType,
      color: v?.color,
      seatCapacity: v?.seatCapacity?.toString(),
    },
  };
}

/**
 * Puts saved values into the fields that still have their start value. The server's answer can be a minute
 * late, and must not replace what was typed or read from a photo meanwhile.
 */
export function fillIn<T extends Record<string, string>>(
  form: T,
  start: T,
  saved: Record<string, string | undefined>,
): T {
  const missing = Object.entries(saved).filter(([key, value]) => value && form[key] === start[key]);
  return { ...form, ...Object.fromEntries(missing) };
}

/** Where a saved document leads: to the next one that is missing, or back to the review. */
export function stepAfter(
  current: DocumentStep["to"],
  details: DriverDetails | null,
): DocumentStep["to"] | "/driver/review" {
  const steps = documentSteps(details ?? {});
  const rest = steps.slice(steps.findIndex((s) => s.to === current) + 1);
  return rest.find((s) => !s.saved)?.to ?? "/driver/review";
}

/** The three documents as the server has them, for the review page. */
export function documentSteps({ driverProfile: p, vehicle: v }: DriverDetails): DocumentStep[] {
  const approved = p?.verificationStatus === "VERIFIED"; // photos may be gone by then
  // Stays approved when a new ID or licence photo ends the driver's own approval.
  const vehicleApproved = v?.verificationStatus === "approved";
  const licence = realNumber(p?.drivingLicenseNumber);
  const plate = realNumber(v?.registrationNumber);
  return [
    {
      title: "LJ student ID",
      to: "/driver/student-id",
      saved: approved || Boolean(p?.studentIdCardFront && p.studentId && p.studentName),
      fields: [
        ["Student name", p?.studentName || ""],
        ["Enrolment number", p?.studentId || ""],
        ["College", p?.college || ""],
        ["Course", p?.course || ""],
      ],
    },
    {
      title: "Driving licence",
      to: "/driver/license",
      saved: approved || Boolean(p?.licensePhotoFront && licence && p.licenseName && p.validUntil),
      fields: [
        ["Name on licence", p?.licenseName || ""],
        ["Licence number", licence],
        ["Valid until", p?.validUntil?.split("T")[0] || ""],
        ["Vehicle class", p?.vehicleClass || ""],
      ],
    },
    {
      title: "Vehicle RC",
      to: "/driver/vehicle",
      saved: approved || vehicleApproved || Boolean(v?.rcDocumentFront && plate && v.ownerName),
      locked: vehicleApproved,
      fields: [
        ["RC owner", v?.ownerName || ""],
        ["Vehicle number", plate],
        ["Vehicle", [v?.company, v?.model].filter(Boolean).join(" ")],
        ["Fuel", v?.fuelType || ""],
      ],
    },
  ];
}
