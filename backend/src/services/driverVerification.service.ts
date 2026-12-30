import mongoose from 'mongoose';
import {
  DriverProfile,
  IDriverProfile,
  DriverStudentVerificationStatus,
  LicenseVerificationStatus,
  VerificationLifecycleStatus,
} from '../models/driverProfile.model.js';
import { Vehicle, VehicleVerificationStatus, type IVehicle } from '../models/vehicle.model.js';
import { User, IUser, UserRole } from '../models/user.model.js';
import { StudentMaster } from '../models/studentMaster.model.js';
import { logger } from '../config/logger.js';
import { ApiError } from '../utils/ApiError.util.js';
import { AdminService } from './admin.service.js';

export interface VerificationResultSummary {
  verificationStatus: VerificationLifecycleStatus;
  verificationScore: number;
  verificationChecks: Record<string, boolean>;
  mismatchReasons: string[];
  studentVerificationStatus: DriverStudentVerificationStatus;
  licenseVerificationStatus: LicenseVerificationStatus;
}

/**
 * Outcomes that close the case (re-review of #7): the documents' 30-day clock starts. Only
 * MANUAL_REVIEW / UNDER_REVIEW wait for a reviewer (getPendingDriverVerifications), and the admin
 * directory files LICENSE_EXPIRED, STUDENT_VERIFICATION_FAILED and DOCUMENT_VERIFICATION_FAILED under
 * "rejected" (adminDrivers.service statusFilter) with no approve/reject action. The driver may still
 * resubmit after an automatic outcome (only revokedAt/adminRejectedAt block it, see assertMayResubmit);
 * that resubmission re-opens the case (upload -> reopen, MANUAL_REVIEW -> reopen) and stops the clock.
 */
export const DRIVER_DECIDED_STATUSES: readonly VerificationLifecycleStatus[] = [
  VerificationLifecycleStatus.VERIFIED,
  VerificationLifecycleStatus.REJECTED,
  VerificationLifecycleStatus.LICENSE_EXPIRED,
  VerificationLifecycleStatus.STUDENT_VERIFICATION_FAILED,
  VerificationLifecycleStatus.DOCUMENT_VERIFICATION_FAILED,
];

export class DriverVerificationService {
  /**
   * An admin decision stands until an admin reopens it: a revoked driver, or one a reviewer rejected,
   * cannot re-verify themselves by submitting again, nor re-open the case by uploading a document
   * ("request correction" / reinstatement reopens it).
   */
  static assertMayResubmit(profile: { revokedAt?: Date | null; adminRejectedAt?: Date | null; rejectionReason?: string | null } | null): void {
    if (!profile) return;
    if (profile.revokedAt) {
      throw new ApiError(403, 'Your driver access was revoked by the GreenRide team. Contact support to request a review.');
    }
    if (profile.adminRejectedAt) {
      throw new ApiError(
        403,
        `A reviewer rejected this driver application${profile.rejectionReason ? ` (${profile.rejectionReason})` : ''}. Contact support to request a review.`,
      );
    }
  }

  /**
   * Name Normalization: Strips honorifics, extra whitespace, and converts to UPPERCASE
   */
  static normalizeName(name: string): string {
    if (!name) return '';
    return name
      .toUpperCase()
      .replace(/\b(MR|MRS|MS|DR|PROF|SHREE|KUMAR|KUMARI)\b/g, '')
      .replace(/[^A-Z0-9\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Compare two names using token-set overlap ratio
   */
  static calculateNameSimilarity(name1: string, name2: string): number {
    const n1 = this.normalizeName(name1);
    const n2 = this.normalizeName(name2);
    if (!n1 || !n2) return 0;
    if (n1 === n2) return 1.0;

    const tokens1 = new Set(n1.split(' ').filter((t) => t.length > 1));
    const tokens2 = new Set(n2.split(' ').filter((t) => t.length > 1));

    if (tokens1.size === 0 || tokens2.size === 0) return 0;

    let matchCount = 0;
    for (const t of tokens1) {
      if (tokens2.has(t)) matchCount++;
    }

    const maxTokens = Math.max(tokens1.size, tokens2.size);
    return matchCount / maxTokens;
  }

  /**
   * True when `name` has every word of `wanted`, and those are at least two. Relatives share a surname and
   * often the father's name, so half of the words (calculateNameSimilarity) does not show it is one person.
   */
  static hasEveryWord(name?: string, wanted?: string): boolean {
    // "Kumar" is a word here (normalizeName drops it), or "Amit Kumar" would have only one.
    const words = (n?: string) => new Set(String(n || '').toUpperCase().replace(/[^A-Z0-9\s]/g, '').split(/\s+/).filter((t) => t.length > 1));
    const has = words(name);
    const needed = [...words(wanted)];
    return needed.length >= 2 && needed.every((t) => has.has(t));
  }

  /**
   * R1: approving without a reviewer needs evidence read from the uploaded photos. Returns the confirmed
   * details that do not match what OCR read (typed in, corrected, or not readable), and the names that do
   * not show one person (`accountName`, the LJ record, the licence): a reviewer has to compare those with
   * the photos. `rosterNumber` is the enrolment number of the matched roster record.
   */
  static detailsNotReadFromPhotos(profile: IDriverProfile, vehicle: IVehicle | null, rosterNumber: string, accountName: string): string[] {
    const plain = (value?: string) => String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const sameNumber = (a?: string, b?: string) => plain(a) !== '' && plain(a) === plain(b);
    const sameName = (a?: string, b?: string) => this.calculateNameSimilarity(a || '', b || '') >= 0.5;
    const samePerson = (a?: string, b?: string) => this.hasEveryWord(a, b) || this.hasEveryWord(b, a);
    const day = (value?: Date) => (value ? new Date(value).toISOString().slice(0, 10) : '');
    const licence = profile.licenseReading;
    const ljName = profile.studentMasterMatchedName;
    const rc = vehicle?.ocrData;
    const matches: Array<[string, boolean]> = [
      ['student ID number', sameNumber(profile.studentIdReading?.number, rosterNumber)],
      ['driving licence number', sameNumber(licence?.number, profile.drivingLicenseNumber)],
      ['name on the driving licence', sameName(licence?.name, profile.licenseName)],
      ['licence expiry date', day(licence?.validUntil) !== '' && day(licence?.validUntil) === day(profile.validUntil)],
      ['vehicle number', sameNumber(rc?.registrationNumber, vehicle?.registrationNumber)],
      ['owner name on the RC', sameName(rc?.ownerName, vehicle?.ownerName)],
      ['account name against the LJ record', samePerson(accountName, ljName)],
      // The name read from the photo, as the confirmed one can be corrected by hand. A shorter name than the
      // LJ record's is not enough: "Ramesh Patel" is the father of "Amit Ramesh Patel".
      ['name on the licence against the account and the LJ record', samePerson(accountName, licence?.name) && this.hasEveryWord(licence?.name, ljName)],
    ];
    return matches.filter(([, same]) => !same).map(([what]) => what);
  }

  /**
   * Evaluate full Driver Identity & Vehicle Verification across Student ID, DL, and RC
   */
  static async evaluateDriverVerification(
    driverUserId: string
  ): Promise<VerificationResultSummary> {
    const user = await User.findById(driverUserId);
    if (!user) throw new ApiError(404, 'Driver User record not found');

    const driverProfile = await DriverProfile.findOne({ userId: driverUserId }).select('+studentIdReading +licenseReading');
    if (!driverProfile) throw new ApiError(404, 'Please upload your student ID, driving licence and vehicle RC first.');

    this.assertMayResubmit(driverProfile);
    const vehicle = await Vehicle.findOne({ driverProfileId: driverProfile._id });
    // Details cannot change while the driver is VERIFIED and the vehicle approved, so that approval's
    // evidence stands. A verified driver can still upload the RC of a vehicle that is not approved.
    const alreadyApproved =
      driverProfile.verificationStatus === VerificationLifecycleStatus.VERIFIED &&
      vehicle?.verificationStatus === VehicleVerificationStatus.APPROVED;
    const userFullName = user.fullName || '';

    const checks: Record<string, boolean> = {
      studentIdPresent: false,
      studentMasterVerified: false,
      licensePresent: false,
      licenseFormatValid: false,
      licenseNotExpired: false,
      rcPresent: false,
      rcFormatValid: false,
      identityConsistent: false,
    };

    const mismatchReasons: string[] = [];
    let score = 0;

    // ----------------------------------------------------
    // 1. LJ STUDENT ID VERIFICATION (30 PTS MAX)
    // ----------------------------------------------------
    let studentStatus = DriverStudentVerificationStatus.STUDENT_PENDING;
    let rosterNumber = '';
    const studentId = driverProfile.studentId || user.enrollmentNumber || '';
    const studentName = driverProfile.studentName || user.fullName || '';

    if (studentId || studentName) {
      checks.studentIdPresent = true;

      // Query StudentMaster DB for exact or fuzzy match
      let masterRecord = null;
      if (studentId) {
        masterRecord = await StudentMaster.findOne({
          // Escape user input: an unescaped value allowed regex injection / ReDoS (e.g. "(a+)+$").
          enrollmentNumber: new RegExp(`^${studentId.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
        });
      }

      if (!masterRecord && studentName) {
        const nameTokens = this.normalizeName(studentName).split(' ').filter((t) => t.length > 2);
        if (nameTokens.length > 0) {
          const regexes = nameTokens.map((t) => new RegExp(t, 'i'));
          masterRecord = await StudentMaster.findOne({ studentName: { $all: regexes } });
        }
      }

      if (masterRecord) {
        // Authoritative Student Identity Binding Check:
        // Compare authenticated user's account signup identity (userFullName)
        // against authoritative StudentMaster DB record name (masterRecord.studentName)
        const simUserMaster = this.calculateNameSimilarity(userFullName, masterRecord.studentName);

        if (simUserMaster >= 0.5) {
          checks.studentMasterVerified = true;
          studentStatus = DriverStudentVerificationStatus.STUDENT_VERIFIED;
          rosterNumber = masterRecord.enrollmentNumber;
          score += 30; // Full 30 pts for master DB match & identity binding
          driverProfile.studentMasterMatchedName = masterRecord.studentName;
          driverProfile.studentMasterRecordId = masterRecord._id as mongoose.Types.ObjectId;
        } else {
          // SECURITY FAILURE: Account User Name (e.g. Amit Shah) does NOT match StudentMaster Record Name (e.g. Rahul Patel)
          // The driver reads this text: never put the roster's name in it (roster lookup, review #35).
          checks.studentMasterVerified = false;
          studentStatus = DriverStudentVerificationStatus.STUDENT_MANUAL_REVIEW;
          mismatchReasons.push(`The account name "${userFullName}" does not match the LJ record for enrolment number "${studentId}".`);
        }
      } else {
        // Multi-course extensibility: If enrollment/ID is present and from LJ University,
        // flag for admin manual review instead of rejecting non-MSc(IT) LJ students!
        const isLJUniversity = (driverProfile.college || '').toLowerCase().includes('lj') || (user.universityName || '').toLowerCase().includes('lj');
        if (isLJUniversity || studentId.length >= 8) {
          studentStatus = DriverStudentVerificationStatus.STUDENT_MANUAL_REVIEW;
          score += 20; // Award 20 partial pts
          mismatchReasons.push('LJ Student ID not in pre-seeded database. Flagged for Admin Manual Review.');
        } else {
          studentStatus = DriverStudentVerificationStatus.STUDENT_REJECTED;
          mismatchReasons.push('Student identity details could not be matched with LJ University records.');
        }
      }
    } else {
      mismatchReasons.push('LJ Student ID document or enrollment number missing.');
    }

    // ----------------------------------------------------
    // 2. DRIVING LICENSE VERIFICATION (40 PTS MAX)
    // ----------------------------------------------------
    let licenseStatus = LicenseVerificationStatus.PENDING;
    // Upload handlers store placeholders (PENDING_<ts>, DL_<ts>, in older records DL<ts>) when no licence was
    // read; those are not licence numbers and earn nothing. DL + office + year + 7 digits is a real Delhi
    // number (no older DL<ts> has 19 or 20 in the place of the year).
    const rawDl = driverProfile.drivingLicenseNumber || '';
    const isPlaceholder = /^(PENDING_|DL_)/i.test(rawDl) || (/^DL\d{12,}$/i.test(rawDl) && !/^DL\d{2}(?:19|20)\d{9}$/i.test(rawDl));
    const dlNumber = isPlaceholder ? '' : rawDl;
    // Only an expiry date read from / confirmed for the licence counts (no default expiry).
    const validUntil = driverProfile.validUntil;

    if (dlNumber) {
      checks.licensePresent = true;
      // Indian DL format (e.g. GJ01 2020 0012345, spaces and hyphens anywhere); any other string earns nothing.
      const dlFormatValid = /^[A-Z]{2}\d{2}(?:19|20)?\d{7,11}$/i.test(dlNumber.replace(/[-\s]/g, ''));

      if (dlFormatValid) {
        checks.licenseFormatValid = true;
        score += 25; // 25 pts for valid DL structure
      } else {
        mismatchReasons.push(`Invalid Driving License format: "${dlNumber}".`);
      }

      // Validate DL Expiry
      const now = new Date();
      if (validUntil && new Date(validUntil) > now) {
        checks.licenseNotExpired = true;
        licenseStatus = LicenseVerificationStatus.VALID;
        score += 15; // 15 pts for active unexpired license
      } else if (validUntil) {
        licenseStatus = LicenseVerificationStatus.EXPIRED;
        const expiredOn = new Date(validUntil).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
        mismatchReasons.push(`CRITICAL: Driving License expired on ${expiredOn}.`);
      } else {
        // No expiry date read or confirmed: a reviewer must check it (no points by default).
        mismatchReasons.push('Driving License expiry date was not read or confirmed.');
      }
    } else {
      mismatchReasons.push('Driving License document or number missing.');
    }

    // ----------------------------------------------------
    // 3. VEHICLE RC VERIFICATION (20 PTS MAX)
    // ----------------------------------------------------
    if (vehicle) {
      // "UNREAD-<ts>" marks an RC whose number OCR could not read (never an invented plate).
      const regNo = /^UNREAD-/i.test(vehicle.registrationNumber || '') ? '' : vehicle.registrationNumber || '';
      if (regNo) {
        checks.rcPresent = true;
        const regNoValid = /^[A-Z]{2}[-\s]?\d{2}[-\s]?[A-Z]{1,3}[-\s]?\d{4}$/i.test(regNo);
        if (regNoValid) {
          checks.rcFormatValid = true;
          score += 20; // 20 pts for valid RC format
        } else {
          mismatchReasons.push(`Invalid Vehicle Registration format: "${regNo}".`);
        }
      } else {
        mismatchReasons.push('Vehicle RC registration number missing.');
      }
    } else {
      mismatchReasons.push('Vehicle registration record missing.');
    }

    // ----------------------------------------------------
    // 4. CROSS-DOCUMENT IDENTITY CONSISTENCY (10 PTS MAX)
    // ----------------------------------------------------
    // Names must actually be read from the documents: defaulting a missing name to the account's own
    // name made every application look "consistent". Missing names leave the check to a reviewer.
    const dlName = (driverProfile.licenseName || '').trim();
    const rcOwnerName = (vehicle?.ownerName || '').trim();
    if (!dlName) mismatchReasons.push('Name on the Driving License was not read or confirmed.');
    if (!rcOwnerName) mismatchReasons.push('Owner name on the vehicle RC was not read or confirmed.');

    const simUserDL = dlName ? this.calculateNameSimilarity(userFullName, dlName) : 0;
    const simDLRC = dlName && rcOwnerName ? this.calculateNameSimilarity(dlName, rcOwnerName) : 0;

    if (!dlName || !rcOwnerName) {
      // reasons recorded above; identity stays unconfirmed (manual review at best)
    } else if (simUserDL >= 0.5 && simDLRC >= 0.5) {
      checks.identityConsistent = true;
      score += 10; // 10 pts for clean cross-document name consistency
    } else {
      if (simUserDL < 0.5) {
        mismatchReasons.push(`Name mismatch between User Profile ("${userFullName}") and Driving License ("${dlName}").`);
      }
      if (simDLRC < 0.5) {
        mismatchReasons.push(`Name mismatch between Driving License ("${dlName}") and RC Owner ("${rcOwnerName}").`);
      }
    }

    // ----------------------------------------------------
    // 5. FINAL STATUS LIFECYCLE EVALUATION & HARD OVERRIDES
    // ----------------------------------------------------
    let overallStatus: VerificationLifecycleStatus = VerificationLifecycleStatus.PENDING_DOCUMENTS;

    // Hard Override 1: Expired License
    if (licenseStatus === LicenseVerificationStatus.EXPIRED) {
      overallStatus = VerificationLifecycleStatus.LICENSE_EXPIRED;
    }
    // Hard Override 2: Missing Required Documents
    else if (!checks.licensePresent || !checks.rcPresent) {
      overallStatus = VerificationLifecycleStatus.DOCUMENT_VERIFICATION_FAILED;
    }
    // Hard Override 3: Student Rejected
    else if (studentStatus === DriverStudentVerificationStatus.STUDENT_REJECTED) {
      overallStatus = VerificationLifecycleStatus.STUDENT_VERIFICATION_FAILED;
    }
    // Score Threshold Outcomes:
    else if (score >= 90 && studentStatus === DriverStudentVerificationStatus.STUDENT_VERIFIED && checks.identityConsistent) {
      const toCompare = alreadyApproved ? [] : this.detailsNotReadFromPhotos(driverProfile, vehicle, rosterNumber, userFullName);
      if (toCompare.length) {
        overallStatus = VerificationLifecycleStatus.MANUAL_REVIEW;
        mismatchReasons.push(`A reviewer needs to compare these with the photos: ${toCompare.join(', ')}.`);
      } else {
        overallStatus = VerificationLifecycleStatus.VERIFIED;
      }
    } else if (score >= 70 || studentStatus === DriverStudentVerificationStatus.STUDENT_MANUAL_REVIEW) {
      overallStatus = VerificationLifecycleStatus.MANUAL_REVIEW;
    } else {
      overallStatus = VerificationLifecycleStatus.REJECTED;
    }

    // Save evaluated verification fields to DriverProfile
    driverProfile.studentVerificationStatus = studentStatus;
    driverProfile.licenseVerificationStatus = licenseStatus;
    driverProfile.verificationStatus = overallStatus;
    driverProfile.verificationScore = score;
    driverProfile.verificationChecks = checks;
    driverProfile.mismatchReasons = mismatchReasons;
    if (overallStatus === VerificationLifecycleStatus.VERIFIED) {
      // Becoming VERIFIED by any path ends a previous revocation.
      driverProfile.revokedAt = undefined;
      driverProfile.revokedBy = undefined;
    }
    await driverProfile.save();

    // Driver verification is intentionally independent from account access.
    if (overallStatus === VerificationLifecycleStatus.VERIFIED) {
      user.vehicleUploaded = true;
      user.role = UserRole.DRIVER;
    } else {
      user.vehicleUploaded = true;
      user.role = UserRole.DRIVER;
    }
    await user.save();

    // Update Vehicle verificationStatus
    if (vehicle) {
      if (overallStatus === VerificationLifecycleStatus.VERIFIED) {
        vehicle.verificationStatus = VehicleVerificationStatus.APPROVED;
        vehicle.rcVerificationStatus = VehicleVerificationStatus.APPROVED;
      } else if (overallStatus === VerificationLifecycleStatus.REJECTED) {
        vehicle.verificationStatus = VehicleVerificationStatus.REJECTED;
        vehicle.rcVerificationStatus = VehicleVerificationStatus.REJECTED;
      }
      await vehicle.save();
    }

    {
      const { DocumentStore, driverDocumentRefs } = await import('./documentStore.service.js');
      const refs = await driverDocumentRefs(user._id);
      if (DRIVER_DECIDED_STATUSES.includes(overallStatus)) await DocumentStore.markDecided(refs);
      else await DocumentStore.reopen(refs); // MANUAL_REVIEW: waiting for a reviewer, keep the photos
    }

    logger.info(`[Driver Verification Evaluated] User: ${user.email} | Score: ${score}/100 | Status: ${overallStatus}`);

    return {
      verificationStatus: overallStatus,
      verificationScore: score,
      verificationChecks: checks,
      mismatchReasons,
      studentVerificationStatus: studentStatus,
      licenseVerificationStatus: licenseStatus,
    };
  }

  /**
   * Admin: Fetch all drivers pending manual review
   */
  static async getPendingDriverVerifications() {
    const profiles = await DriverProfile.find({
      verificationStatus: {
        $in: [
          VerificationLifecycleStatus.MANUAL_REVIEW,
          VerificationLifecycleStatus.UNDER_REVIEW,
        ],
      },
    })
      .populate<{ userId: IUser }>('userId', 'fullName email phone profileImage accountStatus')
      .sort({ updatedAt: -1 });

    const driverDetails = await Promise.all(
      profiles.map(async (dp) => {
        const vehicle = await Vehicle.findOne({ driverProfileId: dp._id });
        return {
          driverProfile: dp,
          vehicle,
        };
      })
    );

    return driverDetails;
  }

  /**
   * Admin: Approve, Reject, or Request Correction for a Driver Verification.
   * `seenAt` is driverProfile.updatedAt as the reviewer had it on screen. A driver can change a case in review
   * only by uploading a photo, and every upload moves updatedAt: a decision on an old page is refused.
   */
  static async reviewDriverVerification(
    driverProfileId: string,
    adminUserId: string,
    action: 'approve' | 'reject' | 'request_correction',
    reason?: string,
    ipAddress?: string,
    seenAt?: string
  ) {
    if (!mongoose.isValidObjectId(driverProfileId)) throw new ApiError(404, 'DriverProfile not found');
    const dp = await DriverProfile.findById(driverProfileId);
    if (!dp) throw new ApiError(404, 'DriverProfile not found');
    if (seenAt && new Date(seenAt).getTime() !== dp.updatedAt.getTime()) {
      throw new ApiError(409, 'This driver changed something after you opened the page. Check the documents again before you decide.');
    }

    const user = await User.findById(dp.userId);
    if (!user) throw new ApiError(404, 'Associated User not found');

    const vehicle = await Vehicle.findOne({ driverProfileId: dp._id });

    dp.reviewedBy = new mongoose.Types.ObjectId(adminUserId);
    dp.reviewedAt = new Date();

    const previousStatus = dp.verificationStatus;
    // Approving a revoked profile is a reinstatement: the vehicle is reviewed separately.
    // A normal reject -> resubmit -> approve is NOT a reinstatement.
    const isReinstatement = !!dp.revokedAt;

    if (action === 'approve') {
      dp.verificationStatus = VerificationLifecycleStatus.VERIFIED;
      dp.revokedAt = undefined;
      dp.revokedBy = undefined;
      dp.studentVerificationStatus = DriverStudentVerificationStatus.STUDENT_VERIFIED;
      dp.licenseVerificationStatus = LicenseVerificationStatus.VALID;
      dp.vehicleVerified = true;
      dp.rejectionReason = '';
      dp.adminRejectedAt = undefined;

      user.vehicleUploaded = true;

      if (vehicle && !isReinstatement) {
        vehicle.verificationStatus = VehicleVerificationStatus.APPROVED;
        vehicle.rcVerificationStatus = VehicleVerificationStatus.APPROVED;
        await vehicle.save();
      }
    } else if (action === 'reject') {
      dp.verificationStatus = VerificationLifecycleStatus.REJECTED;
      dp.studentVerificationStatus = DriverStudentVerificationStatus.STUDENT_REJECTED;
      dp.rejectionReason = reason || 'Driver verification rejected by Administrator.';
      dp.adminRejectedAt = new Date();

      if (vehicle) {
        vehicle.verificationStatus = VehicleVerificationStatus.REJECTED;
        vehicle.rcVerificationStatus = VehicleVerificationStatus.REJECTED;
        await vehicle.save();
      }
    } else if (action === 'request_correction') {
      dp.verificationStatus = VerificationLifecycleStatus.DETAILS_CONFIRMATION;
      dp.rejectionReason = reason || 'Please correct and resubmit document details.';
      dp.adminRejectedAt = undefined; // reopened by a reviewer: the driver may resubmit
    }

    await dp.save();
    await user.save();
    if (action !== 'approve') {
      // M6 6g: no longer a verified driver, so no more live offers. Booked passengers keep their ride.
      const { CommuteSessionService } = await import('./commuteSession.service.js');
      await CommuteSessionService.endForUser(user._id.toString(), 'driver_revoked');
    }
    {
      const { DocumentStore, driverDocumentRefs } = await import('./documentStore.service.js');
      const refs = await driverDocumentRefs(user._id);
      if (action === 'approve' || action === 'reject') await DocumentStore.markDecided(refs);
      else await DocumentStore.reopen(refs); // correction requested: the case is open again
    }

    await AdminService.logAction({
      adminId: adminUserId,
      action: `DRIVER_REVIEW_${action.toUpperCase()}`,
      targetType: 'DRIVER',
      targetId: user._id.toString(),
      reason: reason || '',
      metadata: { previousStatus, newStatus: dp.verificationStatus, driverProfileId: dp._id.toString(), reinstatement: action === 'approve' && isReinstatement },
      ipAddress,
    });

    if (action === 'approve') {
      // M5: a reviewer-approved profile linked to a roster record with an institute confirms the campus.
      const { AffiliationService } = await import('./affiliation.service.js');
      await AffiliationService.syncUserFromRoster(user._id);
    }

    logger.info(`[Admin Review Complete] Driver: ${user.email} | Action: ${action}`);
    return { driverProfile: dp, user };
  }
}
