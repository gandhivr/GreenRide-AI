import { AdminRole, UserRole } from '../models/user.model.js';

/**
 * The admin role a user actually holds. Only admins have one; an admin whose adminRole is
 * missing or null gets the least-privileged role (never an upgrade).
 */
export function effectiveAdminRole(user: { role?: string; adminRole?: AdminRole | string | null }): AdminRole | undefined {
  if (user.role !== UserRole.ADMIN) return undefined;
  return (user.adminRole as AdminRole | null | undefined) ?? AdminRole.SUPPORT_OPERATOR;
}

/** Only these admin roles may see uploaded documents, document URLs and OCR data. */
export function canViewDocuments(role: AdminRole | string | undefined): boolean {
  return role === AdminRole.SYSTEM_ADMIN || role === AdminRole.VERIFICATION_REVIEWER;
}

const PROFILE_DOC_FIELDS = ['licensePhotoFront', 'licensePhotoBack', 'studentIdCardFront', 'studentIdCardBack'];
const VEHICLE_DOC_FIELDS = ['rcDocumentFront', 'rcDocumentBack', 'vehiclePhoto', 'insuranceDocument', 'ocrData'];

function omit<T extends Record<string, any>>(obj: T | null | undefined, fields: string[]): T | null | undefined {
  if (!obj) return obj;
  const copy: Record<string, any> = { ...obj };
  for (const f of fields) delete copy[f];
  return copy as T;
}

/** Remove document URL / OCR fields from a driver profile. */
export const redactProfileDocs = <T extends Record<string, any>>(p: T | null | undefined) => omit(p, PROFILE_DOC_FIELDS);
/** Remove document URL / OCR fields from a vehicle. */
export const redactVehicleDocs = <T extends Record<string, any>>(v: T | null | undefined) => omit(v, VEHICLE_DOC_FIELDS);
