import path from 'path';
import mongoose from 'mongoose';
import { DriverProfile } from '../models/driverProfile.model.js';
import { Vehicle } from '../models/vehicle.model.js';
import { User } from '../models/user.model.js';

export interface UserDocument {
  kind: string;
  label: string;
  file: string;
}

/**
 * Reduce a stored document reference to the bare file name. Handles
 * `/api/documents/serve?file=<name>` (current), `/uploads/<name>` (legacy) and bare names.
 * Returns '' for empty or unusable values.
 */
export function storedFileName(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return '';
  const raw = value.trim();
  let candidate = raw;
  try {
    const url = new URL(raw, 'http://local.invalid');
    const fileParam = url.searchParams.get('file');
    candidate = fileParam ?? url.pathname;
  } catch {
    candidate = raw.split('?')[0];
  }
  const base = path.basename(candidate.split('\\').join('/'));
  return base === '.' || base === '..' ? '' : base;
}

/** Every uploaded document that belongs to a user (driver, vehicle and identity documents). */
export async function documentsForUser(userId: string | mongoose.Types.ObjectId): Promise<UserDocument[]> {
  if (!mongoose.isValidObjectId(userId)) return [];
  const [profile, vehicles, user] = await Promise.all([
    DriverProfile.findOne({ userId }).lean(),
    Vehicle.find({ userId }).sort({ createdAt: 1 }).lean(),
    User.findById(userId).lean(),
  ]);

  const docs: UserDocument[] = [];
  const add = (kind: string, label: string, value: unknown) => {
    const file = storedFileName(value);
    if (file) docs.push({ kind, label, file });
  };

  if (profile) {
    add('license_front', 'Driving licence (front)', profile.licensePhotoFront);
    add('license_back', 'Driving licence (back)', profile.licensePhotoBack);
    add('student_id_front', 'Student ID card (front)', profile.studentIdCardFront);
    add('student_id_back', 'Student ID card (back)', profile.studentIdCardBack);
  }
  for (const v of vehicles) {
    const suffix = vehicles.length > 1 ? ` - ${v.registrationNumber}` : '';
    add('rc_front', `Vehicle RC (front)${suffix}`, v.rcDocumentFront);
    add('rc_back', `Vehicle RC (back)${suffix}`, v.rcDocumentBack);
    add('vehicle_photo', `Vehicle photo${suffix}`, v.vehiclePhoto);
    add('insurance', `Insurance${suffix}`, v.insuranceDocument);
  }
  if (user) {
    add('id_card_front', 'Identity card (front)', user.idCardFront);
    add('id_card_back', 'Identity card (back)', user.idCardBack);
    // profileImage is intentionally NOT an owned document: it is a client-supplied display URL,
    // so honouring it would let a user claim another user's private file.
  }
  return docs;
}

/** The matching document for a user and file name, or null when the file is not theirs. */
export async function findUserDocument(userId: string | mongoose.Types.ObjectId, file: string): Promise<UserDocument | null> {
  const docs = await documentsForUser(userId);
  return docs.find((d) => d.file === file) ?? null;
}

export async function documentBelongsTo(userId: string | mongoose.Types.ObjectId, file: string): Promise<boolean> {
  return (await findUserDocument(userId, file)) !== null;
}
