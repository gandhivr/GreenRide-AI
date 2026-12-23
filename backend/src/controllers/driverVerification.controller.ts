import fs from 'fs';
import { Request, Response } from 'express';
import { catchAsync } from '../utils/catchAsync.util.js';
import { sendResponse } from '../utils/response.util.js';
import { ApiError } from '../utils/ApiError.util.js';
import { OcrService } from '../services/ocr.service.js';
import { DriverVerificationService } from '../services/driverVerification.service.js';
import { N8nWebhookService } from '../services/n8nWebhook.service.js';
import { DriverProfile, VerificationLifecycleStatus } from '../models/driverProfile.model.js';
import { Vehicle, VehicleVerificationStatus, VehicleType, FuelType } from '../models/vehicle.model.js';
import { User } from '../models/user.model.js';
import { logger } from '../config/logger.js';
import { validateMagicBytes } from '../middleware/upload.middleware.js';
import { DocumentStore, DocumentAttachRefused, driverDocumentRefs, removeRequestUploads } from '../services/documentStore.service.js';

/**
 * While a reviewer's rejection or a revocation stands, an upload cannot re-open the case (submit is
 * refused the same way), so it would only stop the deletion clock of the decided record's documents
 * for good. Refuse it before anything is read or stored.
 */
async function assertMayUpload(userId: unknown): Promise<void> {
  const profile = await DriverProfile.findOne({ userId }).select('revokedAt adminRejectedAt rejectionReason').lean();
  DriverVerificationService.assertMayResubmit(profile);
}

/** assertMayUpload's rule as a query on the driver profile: no reviewer rejection or revocation stands. */
const MAY_UPLOAD = { adminRejectedAt: null, revokedAt: null };

/**
 * A reviewer's rejection that landed during this upload: the reviewer's own "start the clock" may
 * have run before this upload re-opened the documents, or on a file this upload has since taken back,
 * so start it again on what the record points at now (at the decision time).
 */
async function keepRejectionClock(userId: unknown): Promise<void> {
  const profile = await DriverProfile.findOne({ userId }).select('adminRejectedAt').lean();
  if (profile?.adminRejectedAt) await DocumentStore.markDecided(await driverDocumentRefs(String(userId)), profile.adminRejectedAt);
}

/**
 * Attaches the stored files and re-opens the driver's documents for review, but only while the
 * application is still open: assertMayUpload ran before OCR, and a reviewer's Reject or a Revoke can
 * land while OCR reads the file. Then nothing stays attached, the new files are deleted and the same
 * 403 as assertMayUpload is returned. On the driver profile the rule is part of the conditional update
 * itself; a vehicle lives in another collection, so it is checked again right after the swap and the
 * swap is undone if it no longer holds.
 */
async function attachDriverDocuments(
  userId: unknown,
  model: typeof DriverProfile | typeof Vehicle,
  id: unknown,
  refs: Record<string, string>,
  fields: Record<string, unknown>
): Promise<void> {
  try {
    if (model === DriverProfile) await DocumentStore.attach(DriverProfile, id, refs, fields, { extraFilter: MAY_UPLOAD });
    else await DocumentStore.attach(model, id, refs, fields, { confirm: () => assertMayUpload(userId) });
  } catch (err) {
    let error = err;
    if (err instanceof DocumentAttachRefused) error = await assertMayUpload(userId).then(() => err, (refusal: unknown) => refusal);
    if (error instanceof ApiError && error.statusCode === 403) await keepRejectionClock(userId);
    throw error;
  }
  await DocumentStore.reopen(await driverDocumentRefs(String(userId)));
  await keepRejectionClock(userId);
}

/**
 * N51: an approved vehicle is locked. A new RC upload or confirm cannot silently change its registration
 * number or seat capacity; the driver must be put back through review first. Refuse the edit up front.
 */
function assertVehicleEditable(vehicle: { verificationStatus?: VehicleVerificationStatus } | null): void {
  if (vehicle && vehicle.verificationStatus === VehicleVerificationStatus.APPROVED) {
    throw ApiError.withCode(
      409,
      'This vehicle is already approved, so its registration number and seats are locked. An admin must put the driver back through review before these can change.',
      'VEHICLE_APPROVED_LOCKED'
    );
  }
}

export class DriverVerificationController {
  /**
   * POST /api/driver/verification/student-id
   * Upload LJ Student ID Card (Front & optional Back) & extract OCR data
   */
  static uploadStudentId = catchAsync(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new ApiError(401, 'Unauthorized');
    res.on('close', () => void removeRequestUploads(req));
    await assertMayUpload(req.user._id);

    const files = req.files as { [fieldname: string]: Express.Multer.File[] } | undefined;
    const frontFile = files?.['front']?.[0] || files?.['idCardFront']?.[0];
    const backFile = files?.['back']?.[0] || files?.['idCardBack']?.[0];

    if (!frontFile) throw new ApiError(400, 'Student ID front image file is required');

    const frontPath = frontFile.path;
    const backPath = backFile ? backFile.path : undefined;

    if (!validateMagicBytes(frontPath) || (backPath && !validateMagicBytes(backPath))) {
      if (fs.existsSync(frontPath)) fs.unlinkSync(frontPath);
      if (backPath && fs.existsSync(backPath)) fs.unlinkSync(backPath);
      throw new ApiError(400, 'Invalid file content signature. File type spoofing detected.');
    }

    // Run Provider-Agnostic OCR Engine
    const ocrResult = await OcrService.extractIdCardData(frontPath, backPath);

    let driverProfile = await DriverProfile.findOne({ userId: req.user._id });
    if (!driverProfile) {
      driverProfile = await DriverProfile.create({
        userId: req.user._id,
        drivingLicenseNumber: `PENDING_${Date.now()}`,
        licenseExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      });
    }

    const refs: Record<string, string> = {};
    const created: string[] = [];
    try {
      refs.studentIdCardFront = await DocumentStore.persist(frontFile, { userId: req.user._id, kind: 'student_id_front' });
      created.push(refs.studentIdCardFront);
      if (backFile) {
        refs.studentIdCardBack = await DocumentStore.persist(backFile, { userId: req.user._id, kind: 'student_id_back' });
        created.push(refs.studentIdCardBack);
      }
    } catch (err) {
      for (const ref of created) await DocumentStore.discard(ref);
      throw err;
    }
    const fields: Record<string, unknown> = { verificationStatus: VerificationLifecycleStatus.OCR_PROCESSING };
    if (ocrResult.enrollmentNumber) fields.studentId = ocrResult.enrollmentNumber;
    if (ocrResult.studentName) fields.studentName = ocrResult.studentName;
    if (ocrResult.universityName) fields.college = ocrResult.universityName;
    // Conditional swap: overlapping uploads leave no unreferenced file; replaced files are deleted.
    await attachDriverDocuments(req.user._id, DriverProfile, driverProfile._id, refs, fields);
    const saved = await DriverProfile.findById(driverProfile._id).select('studentIdCardFront studentIdCardBack').lean();

    sendResponse(res, 200, 'Student ID card uploaded and parsed successfully', {
      extracted: ocrResult,
      studentIdCardFront: saved?.studentIdCardFront,
      studentIdCardBack: saved?.studentIdCardBack,
    });
  });

  /**
   * POST /api/driver/verification/student-id/confirm
   * Driver confirms/edits extracted LJ Student ID details
   */
  static confirmStudentId = catchAsync(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new ApiError(401, 'Unauthorized');
    await assertMayUpload(req.user._id);
    const { studentId, studentName, college, course, academicYear } = req.body;

    let driverProfile = await DriverProfile.findOne({ userId: req.user._id });
    if (!driverProfile) throw new ApiError(404, 'Driver profile not found');
    const editableStates = [
      VerificationLifecycleStatus.PENDING_DOCUMENTS,
      VerificationLifecycleStatus.OCR_PROCESSING,
      VerificationLifecycleStatus.DETAILS_CONFIRMATION,
    ];
    if (!editableStates.includes(driverProfile.verificationStatus)) {
      throw new ApiError(409, 'Driver details cannot be modified in the current verification state.');
    }

    if (typeof studentId === 'string' && studentId.trim()) driverProfile.studentId = studentId.trim().slice(0, 64);
    if (typeof studentName === 'string' && studentName.trim()) driverProfile.studentName = studentName.trim().slice(0, 120);
    if (typeof college === 'string' && college.trim()) driverProfile.college = college.trim().slice(0, 160);
    if (typeof course === 'string' && course.trim()) driverProfile.course = course.trim().slice(0, 120);
    if (typeof academicYear === 'string' && academicYear.trim()) driverProfile.academicYear = academicYear.trim().slice(0, 40);

    driverProfile.verificationStatus = VerificationLifecycleStatus.DETAILS_CONFIRMATION;
    await driverProfile.save();

    sendResponse(res, 200, 'Student ID details confirmed successfully', { driverProfile });
  });

  /**
   * POST /api/driver/verification/license
   * Upload Driving License (Front & optional Back) & extract OCR data
   */
  static uploadLicense = catchAsync(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new ApiError(401, 'Unauthorized');
    res.on('close', () => void removeRequestUploads(req));
    await assertMayUpload(req.user._id);

    const files = req.files as { [fieldname: string]: Express.Multer.File[] } | undefined;
    const frontFile = files?.['front']?.[0] || files?.['licenseFront']?.[0];
    const backFile = files?.['back']?.[0] || files?.['licenseBack']?.[0];

    if (!frontFile) throw new ApiError(400, 'Driving license front image file is required');

    const frontPath = frontFile.path;
    const backPath = backFile ? backFile.path : undefined;

    if (!validateMagicBytes(frontPath) || (backPath && !validateMagicBytes(backPath))) {
      if (fs.existsSync(frontPath)) fs.unlinkSync(frontPath);
      if (backPath && fs.existsSync(backPath)) fs.unlinkSync(backPath);
      throw new ApiError(400, 'Invalid file content signature. File type spoofing detected.');
    }

    const ocrResult = await OcrService.extractLicenseData(frontPath, backPath);

    let driverProfile = await DriverProfile.findOne({ userId: req.user._id });
    if (!driverProfile) {
      driverProfile = await DriverProfile.create({
        userId: req.user._id,
        drivingLicenseNumber: ocrResult.licenseNumber || `DL${Date.now()}`,
        licenseExpiry: ocrResult.validUntil || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      });
    }

    const refs: Record<string, string> = {};
    const created: string[] = [];
    try {
      refs.licensePhotoFront = await DocumentStore.persist(frontFile, { userId: req.user._id, kind: 'license_front' });
      created.push(refs.licensePhotoFront);
      if (backFile) {
        refs.licensePhotoBack = await DocumentStore.persist(backFile, { userId: req.user._id, kind: 'license_back' });
        created.push(refs.licensePhotoBack);
      }
    } catch (err) {
      for (const ref of created) await DocumentStore.discard(ref);
      throw err;
    }
    const fields: Record<string, unknown> = { verificationStatus: VerificationLifecycleStatus.OCR_PROCESSING };
    if (ocrResult.licenseNumber) fields.drivingLicenseNumber = ocrResult.licenseNumber;
    if (ocrResult.licenseName) fields.licenseName = ocrResult.licenseName;
    if (ocrResult.validFrom) fields.validFrom = ocrResult.validFrom;
    if (ocrResult.validUntil) {
      fields.validUntil = ocrResult.validUntil;
      fields.licenseExpiry = ocrResult.validUntil;
    }
    if (ocrResult.vehicleClass) fields.vehicleClass = ocrResult.vehicleClass;
    // Conditional swap: overlapping uploads leave no unreferenced file; replaced files are deleted.
    await attachDriverDocuments(req.user._id, DriverProfile, driverProfile._id, refs, fields);
    const saved = await DriverProfile.findById(driverProfile._id).select('licensePhotoFront licensePhotoBack').lean();

    sendResponse(res, 200, 'Driving License uploaded and parsed successfully', {
      extracted: ocrResult,
      licensePhotoFront: saved?.licensePhotoFront,
      licensePhotoBack: saved?.licensePhotoBack,
    });
  });

  /**
   * POST /api/driver/verification/license/confirm
   * Driver confirms/edits extracted Driving License details
   */
  static confirmLicense = catchAsync(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new ApiError(401, 'Unauthorized');
    await assertMayUpload(req.user._id);
    const { licenseName, drivingLicenseNumber, validFrom, validUntil, vehicleClass } = req.body;

    let driverProfile = await DriverProfile.findOne({ userId: req.user._id });
    if (!driverProfile) throw new ApiError(404, 'Driver profile not found');
    const editableStates = [
      VerificationLifecycleStatus.PENDING_DOCUMENTS,
      VerificationLifecycleStatus.OCR_PROCESSING,
      VerificationLifecycleStatus.DETAILS_CONFIRMATION,
    ];
    if (!editableStates.includes(driverProfile.verificationStatus)) {
      throw new ApiError(409, 'License details cannot be modified in the current verification state.');
    }

    if (typeof licenseName === 'string' && licenseName.trim()) driverProfile.licenseName = licenseName.trim().slice(0, 120);
    if (typeof drivingLicenseNumber === 'string' && drivingLicenseNumber.trim()) {
      driverProfile.drivingLicenseNumber = drivingLicenseNumber.trim().toUpperCase().slice(0, 40);
    }
    if (validFrom) {
      const parsedFrom = new Date(validFrom);
      if (Number.isNaN(parsedFrom.getTime())) throw new ApiError(400, 'Invalid validFrom date');
      driverProfile.validFrom = parsedFrom;
    }
    if (validUntil) {
      const parsedUntil = new Date(validUntil);
      if (Number.isNaN(parsedUntil.getTime())) throw new ApiError(400, 'Invalid validUntil date');
      driverProfile.validUntil = parsedUntil;
      driverProfile.licenseExpiry = parsedUntil;
    }
    if (typeof vehicleClass === 'string' && vehicleClass.trim()) {
      driverProfile.vehicleClass = vehicleClass.trim().toUpperCase().slice(0, 40);
    }

    driverProfile.verificationStatus = VerificationLifecycleStatus.DETAILS_CONFIRMATION;
    await driverProfile.save();

    sendResponse(res, 200, 'Driving License details confirmed successfully', { driverProfile });
  });

  /**
   * POST /api/driver/verification/rc
   * Upload Vehicle RC (Front & optional Back) & extract OCR data
   */
  static uploadRc = catchAsync(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new ApiError(401, 'Unauthorized');
    res.on('close', () => void removeRequestUploads(req));
    await assertMayUpload(req.user._id);

    const files = req.files as { [fieldname: string]: Express.Multer.File[] } | undefined;
    const frontFile = files?.['front']?.[0] || files?.['rcFront']?.[0];
    const backFile = files?.['back']?.[0] || files?.['rcBack']?.[0];

    if (!frontFile) throw new ApiError(400, 'Vehicle RC front image file is required');

    const frontPath = frontFile.path;
    const backPath = backFile ? backFile.path : undefined;

    if (!validateMagicBytes(frontPath) || (backPath && !validateMagicBytes(backPath))) {
      if (fs.existsSync(frontPath)) fs.unlinkSync(frontPath);
      if (backPath && fs.existsSync(backPath)) fs.unlinkSync(backPath);
      throw new ApiError(400, 'Invalid file content signature. File type spoofing detected.');
    }

    const ocrResult = await OcrService.extractRCData(frontPath, backPath);

    let driverProfile = await DriverProfile.findOne({ userId: req.user._id });
    if (!driverProfile) {
      driverProfile = await DriverProfile.create({
        userId: req.user._id,
        drivingLicenseNumber: `DL_${Date.now()}`,
        licenseExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      });
    }

    let vehicle = await Vehicle.findOne({ driverProfileId: driverProfile._id });
    // A reviewer Reject or a Revoke that landed while OCR read the file wins over the N51 lock: the
    // driver gets the same 403 as before OCR, not a 409 telling a revoked driver to re-review the vehicle.
    await assertMayUpload(req.user._id).catch(async (err: unknown) => {
      if (err instanceof ApiError && err.statusCode === 403) await keepRejectionClock(req.user!._id);
      throw err;
    });
    assertVehicleEditable(vehicle); // N51: an approved vehicle cannot be re-uploaded without a new review
    // OCR could not read the plate: store an explicit marker (never an invented registration number).
    const regNo = ocrResult.registrationNumber || `UNREAD-${Date.now()}`;

    if (!vehicle) {
      vehicle = await Vehicle.create({
        driverProfileId: driverProfile._id,
        userId: req.user._id,
        vehicleType: (ocrResult.vehicleType as VehicleType) || VehicleType.EV_CAR,
        // N44: never invent a make/model. Placeholders until the driver confirms real values at /rc/confirm.
        company: 'Not read from RC',
        model: ocrResult.vehicleModel.trim() || 'Not read from RC',
        registrationNumber: regNo,
        seatCapacity: 4,
        fuelType: (ocrResult.fuelType as FuelType) || FuelType.ELECTRIC,
        verificationStatus: VehicleVerificationStatus.PENDING,
      });
    }

    const refs: Record<string, string> = {};
    const created: string[] = [];
    try {
      refs.rcDocumentFront = await DocumentStore.persist(frontFile, { userId: req.user._id, kind: 'rc_front' });
      created.push(refs.rcDocumentFront);
      if (backFile) {
        refs.rcDocumentBack = await DocumentStore.persist(backFile, { userId: req.user._id, kind: 'rc_back' });
        created.push(refs.rcDocumentBack);
      }
    } catch (err) {
      for (const ref of created) await DocumentStore.discard(ref);
      throw err;
    }
    const fields: Record<string, unknown> = { ocrData: ocrResult };
    if (ocrResult.ownerName) fields.ownerName = ocrResult.ownerName;
    if (ocrResult.registrationNumber) fields.registrationNumber = ocrResult.registrationNumber;
    if (ocrResult.vehicleModel) fields.model = ocrResult.vehicleModel;
    // Conditional swap: overlapping uploads leave no unreferenced file; replaced files are deleted.
    await attachDriverDocuments(req.user._id, Vehicle, vehicle._id, refs, fields);

    sendResponse(res, 200, 'Vehicle RC uploaded and parsed successfully', {
      extracted: ocrResult,
      vehicle: await Vehicle.findById(vehicle._id),
    });
  });

  /**
   * POST /api/driver/verification/rc/confirm
   * Driver confirms/edits extracted Vehicle RC details
   */
  static confirmRc = catchAsync(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new ApiError(401, 'Unauthorized');
    await assertMayUpload(req.user._id);
    const { ownerName, registrationNumber, company, model, vehicleType, fuelType, color, seatCapacity } = req.body;

    const driverProfile = await DriverProfile.findOne({ userId: req.user._id });
    if (!driverProfile) throw new ApiError(404, 'Driver profile not found');
    const editableStates = [
      VerificationLifecycleStatus.PENDING_DOCUMENTS,
      VerificationLifecycleStatus.OCR_PROCESSING,
      VerificationLifecycleStatus.DETAILS_CONFIRMATION,
    ];
    if (!editableStates.includes(driverProfile.verificationStatus)) {
      throw new ApiError(409, 'Vehicle details cannot be modified in the current verification state.');
    }

    let vehicle = await Vehicle.findOne({ driverProfileId: driverProfile._id });
    if (!vehicle) throw new ApiError(404, 'Vehicle profile not found');
    assertVehicleEditable(vehicle); // N51: an approved vehicle's details are locked pending re-review

    if (typeof ownerName === 'string' && ownerName.trim()) vehicle.ownerName = ownerName.trim().slice(0, 120);
    if (typeof registrationNumber === 'string' && registrationNumber.trim()) {
      vehicle.registrationNumber = registrationNumber.trim().toUpperCase().slice(0, 32);
    }
    if (typeof company === 'string' && company.trim()) vehicle.company = company.trim().slice(0, 80);
    if (typeof model === 'string' && model.trim()) (vehicle as any).model = model.trim().slice(0, 80);
    if (vehicleType) vehicle.vehicleType = vehicleType;
    if (fuelType) vehicle.fuelType = fuelType;
    if (typeof color === 'string' && color.trim()) vehicle.color = color.trim().slice(0, 40);
    if (seatCapacity !== undefined && seatCapacity !== null && seatCapacity !== '') {
      const cap = Number(seatCapacity);
      if (!Number.isInteger(cap) || cap < 1 || cap > 8) {
        throw new ApiError(400, 'seatCapacity must be an integer between 1 and 8.');
      }
      vehicle.seatCapacity = cap;
    }

    await vehicle.save();

    sendResponse(res, 200, 'Vehicle RC details confirmed successfully', { vehicle });
  });

  /**
   * POST /api/driver/verification/submit
   * Trigger cross-document verification evaluation, risk score, & status lifecycle update
   */
  static submitVerification = catchAsync(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new ApiError(401, 'Unauthorized');

    const result = await DriverVerificationService.evaluateDriverVerification(req.user._id.toString());

    // Trigger optional background n8n webhook (non-blocking)
    N8nWebhookService.triggerWebhook({
      event: result.verificationStatus === VerificationLifecycleStatus.VERIFIED ? 'driver.verification_submitted' : 'driver.manual_review_required',
      driverUserId: req.user._id.toString(),
      email: req.user.email,
      fullName: req.user.fullName,
      verificationStatus: result.verificationStatus,
      verificationScore: result.verificationScore,
      mismatchReasons: result.mismatchReasons,
      timestamp: new Date().toISOString(),
    });

    sendResponse(res, 200, 'Driver verification submitted and evaluated', result);
  });

  /**
   * GET /api/driver/verification/status
   * Fetch current driver verification status & score
   */
  static getStatus = catchAsync(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new ApiError(401, 'Unauthorized');

    const driverProfile = await DriverProfile.findOne({ userId: req.user._id });
    const vehicle = driverProfile ? await Vehicle.findOne({ driverProfileId: driverProfile._id }) : null;

    sendResponse(res, 200, 'Driver verification status fetched successfully', {
      user: req.user,
      verificationStatus: driverProfile?.verificationStatus || VerificationLifecycleStatus.PENDING_DOCUMENTS,
      verificationScore: driverProfile?.verificationScore || 0,
      verificationChecks: driverProfile?.verificationChecks || {},
      mismatchReasons: driverProfile?.mismatchReasons || [],
      studentVerificationStatus: driverProfile?.studentVerificationStatus,
      licenseVerificationStatus: driverProfile?.licenseVerificationStatus,
      vehicleVerified: driverProfile?.vehicleVerified || false,
      rejectionReason: driverProfile?.rejectionReason || '',
    });
  });

  /**
   * GET /api/driver/verification/details
   * Fetch full driver verification data breakdown
   */
  static getDetails = catchAsync(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new ApiError(401, 'Unauthorized');

    const driverProfile = await DriverProfile.findOne({ userId: req.user._id });
    const vehicle = driverProfile ? await Vehicle.findOne({ driverProfileId: driverProfile._id }) : null;

    sendResponse(res, 200, 'Driver verification details fetched successfully', {
      user: req.user,
      driverProfile,
      vehicle,
    });
  });

  /**
   * GET /api/driver/verification/admin/pending
   * Admin: Fetch list of driver verification requests needing review
   */
  static getAdminPendingVerifications = catchAsync(async (_req: Request, res: Response): Promise<void> => {
    const list = await DriverVerificationService.getPendingDriverVerifications();
    sendResponse(res, 200, 'Pending driver verifications retrieved', { count: list.length, list });
  });

  /**
   * POST /api/driver/verification/admin/review
   * Admin: Approve, Reject, or Request Correction for a driver
   */
  static reviewDriverVerification = catchAsync(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new ApiError(401, 'Unauthorized');
    const { driverProfileId, action, reason } = req.body;

    if (!driverProfileId || !action) throw new ApiError(400, 'driverProfileId and action are required');
    if (typeof driverProfileId !== 'string' || !['approve', 'reject', 'request_correction'].includes(action)) {
      throw new ApiError(400, 'action must be one of: approve, reject, request_correction');
    }
    if (action !== 'approve' && (typeof reason !== 'string' || reason.trim().length < 5)) {
      throw new ApiError(400, 'A reason of at least 5 characters is required');
    }

    const result = await DriverVerificationService.reviewDriverVerification(
      driverProfileId,
      req.user._id.toString(),
      action,
      typeof reason === 'string' ? reason.trim() : undefined,
      req.ip
    );

    sendResponse(res, 200, `Driver verification ${action} completed successfully`, result);
  });
}
