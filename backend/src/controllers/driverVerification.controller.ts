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
import { DocumentStore, driverDocumentRefs, removeRequestUploads } from '../services/documentStore.service.js';

export class DriverVerificationController {
  /**
   * POST /api/driver/verification/student-id
   * Upload LJ Student ID Card (Front & optional Back) & extract OCR data
   */
  static uploadStudentId = catchAsync(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new ApiError(401, 'Unauthorized');
    res.on('close', () => void removeRequestUploads(req));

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

    const replacedStudentId = [driverProfile.studentIdCardFront, backFile ? driverProfile.studentIdCardBack : undefined];
    const created: string[] = [];
    try {
      driverProfile.studentIdCardFront = await DocumentStore.persist(frontFile, { userId: req.user._id, kind: 'student_id_front' });
      created.push(driverProfile.studentIdCardFront);
      if (backFile) {
        driverProfile.studentIdCardBack = await DocumentStore.persist(backFile, { userId: req.user._id, kind: 'student_id_back' });
        created.push(driverProfile.studentIdCardBack);
      }
    } catch (err) {
      for (const ref of created) await DocumentStore.discard(ref);
      throw err;
    }
    if (ocrResult.enrollmentNumber) driverProfile.studentId = ocrResult.enrollmentNumber;
    if (ocrResult.studentName) driverProfile.studentName = ocrResult.studentName;
    if (ocrResult.universityName) driverProfile.college = ocrResult.universityName;
    driverProfile.verificationStatus = VerificationLifecycleStatus.OCR_PROCESSING;
    try {
      await driverProfile.save();
    } catch (err) {
      for (const ref of created) await DocumentStore.discard(ref);
      throw err;
    }
    for (const ref of replacedStudentId) await DocumentStore.discard(ref);
    await DocumentStore.reopen(await driverDocumentRefs(req.user._id));

    sendResponse(res, 200, 'Student ID card uploaded and parsed successfully', {
      extracted: ocrResult,
      studentIdCardFront: driverProfile.studentIdCardFront,
      studentIdCardBack: driverProfile.studentIdCardBack,
    });
  });

  /**
   * POST /api/driver/verification/student-id/confirm
   * Driver confirms/edits extracted LJ Student ID details
   */
  static confirmStudentId = catchAsync(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new ApiError(401, 'Unauthorized');
    const { studentId, studentName, college, course, academicYear } = req.body;

    let driverProfile = await DriverProfile.findOne({ userId: req.user._id });
    if (!driverProfile) throw new ApiError(404, 'Driver profile not found');

    if (studentId) driverProfile.studentId = studentId.trim();
    if (studentName) driverProfile.studentName = studentName.trim();
    if (college) driverProfile.college = college.trim();
    if (course) driverProfile.course = course.trim();
    if (academicYear) driverProfile.academicYear = academicYear.trim();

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

    const replacedLicence = [driverProfile.licensePhotoFront, backFile ? driverProfile.licensePhotoBack : undefined];
    const created: string[] = [];
    try {
      driverProfile.licensePhotoFront = await DocumentStore.persist(frontFile, { userId: req.user._id, kind: 'license_front' });
      created.push(driverProfile.licensePhotoFront);
      if (backFile) {
        driverProfile.licensePhotoBack = await DocumentStore.persist(backFile, { userId: req.user._id, kind: 'license_back' });
        created.push(driverProfile.licensePhotoBack);
      }
    } catch (err) {
      for (const ref of created) await DocumentStore.discard(ref);
      throw err;
    }
    if (ocrResult.licenseNumber) driverProfile.drivingLicenseNumber = ocrResult.licenseNumber;
    if (ocrResult.licenseName) driverProfile.licenseName = ocrResult.licenseName;
    if (ocrResult.validFrom) driverProfile.validFrom = ocrResult.validFrom;
    if (ocrResult.validUntil) {
      driverProfile.validUntil = ocrResult.validUntil;
      driverProfile.licenseExpiry = ocrResult.validUntil;
    }
    if (ocrResult.vehicleClass) driverProfile.vehicleClass = ocrResult.vehicleClass;
    driverProfile.verificationStatus = VerificationLifecycleStatus.OCR_PROCESSING;
    try {
      await driverProfile.save();
    } catch (err) {
      for (const ref of created) await DocumentStore.discard(ref);
      throw err;
    }
    for (const ref of replacedLicence) await DocumentStore.discard(ref);
    await DocumentStore.reopen(await driverDocumentRefs(req.user._id));

    sendResponse(res, 200, 'Driving License uploaded and parsed successfully', {
      extracted: ocrResult,
      licensePhotoFront: driverProfile.licensePhotoFront,
      licensePhotoBack: driverProfile.licensePhotoBack,
    });
  });

  /**
   * POST /api/driver/verification/license/confirm
   * Driver confirms/edits extracted Driving License details
   */
  static confirmLicense = catchAsync(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new ApiError(401, 'Unauthorized');
    const { licenseName, drivingLicenseNumber, validFrom, validUntil, vehicleClass } = req.body;

    let driverProfile = await DriverProfile.findOne({ userId: req.user._id });
    if (!driverProfile) throw new ApiError(404, 'Driver profile not found');

    if (licenseName) driverProfile.licenseName = licenseName.trim();
    if (drivingLicenseNumber) driverProfile.drivingLicenseNumber = drivingLicenseNumber.trim().toUpperCase();
    if (validFrom) driverProfile.validFrom = new Date(validFrom);
    if (validUntil) {
      driverProfile.validUntil = new Date(validUntil);
      driverProfile.licenseExpiry = new Date(validUntil);
    }
    if (vehicleClass) driverProfile.vehicleClass = vehicleClass.trim().toUpperCase();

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
    // OCR could not read the plate: store an explicit marker (never an invented registration number).
    const regNo = ocrResult.registrationNumber || `UNREAD-${Date.now()}`;

    if (!vehicle) {
      vehicle = await Vehicle.create({
        driverProfileId: driverProfile._id,
        userId: req.user._id,
        vehicleType: (ocrResult.vehicleType as VehicleType) || VehicleType.EV_CAR,
        company: 'Tata Motors',
        model: ocrResult.vehicleModel || 'Nexon EV',
        registrationNumber: regNo,
        seatCapacity: 4,
        fuelType: (ocrResult.fuelType as FuelType) || FuelType.ELECTRIC,
        verificationStatus: VehicleVerificationStatus.PENDING,
      });
    }

    const replacedRc = [vehicle.rcDocumentFront, backFile ? vehicle.rcDocumentBack : undefined];
    const created: string[] = [];
    try {
      vehicle.rcDocumentFront = await DocumentStore.persist(frontFile, { userId: req.user._id, kind: 'rc_front' });
      created.push(vehicle.rcDocumentFront);
      if (backFile) {
        vehicle.rcDocumentBack = await DocumentStore.persist(backFile, { userId: req.user._id, kind: 'rc_back' });
        created.push(vehicle.rcDocumentBack);
      }
    } catch (err) {
      for (const ref of created) await DocumentStore.discard(ref);
      throw err;
    }
    if (ocrResult.ownerName) vehicle.ownerName = ocrResult.ownerName;
    if (ocrResult.registrationNumber) vehicle.registrationNumber = ocrResult.registrationNumber;
    if (ocrResult.vehicleModel) (vehicle as any).model = ocrResult.vehicleModel;
    vehicle.ocrData = ocrResult;
    try {
      await vehicle.save();
    } catch (err) {
      for (const ref of created) await DocumentStore.discard(ref);
      throw err;
    }
    for (const ref of replacedRc) await DocumentStore.discard(ref);
    await DocumentStore.reopen(await driverDocumentRefs(req.user._id));

    sendResponse(res, 200, 'Vehicle RC uploaded and parsed successfully', {
      extracted: ocrResult,
      vehicle,
    });
  });

  /**
   * POST /api/driver/verification/rc/confirm
   * Driver confirms/edits extracted Vehicle RC details
   */
  static confirmRc = catchAsync(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new ApiError(401, 'Unauthorized');
    const { ownerName, registrationNumber, company, model, vehicleType, fuelType, color, seatCapacity } = req.body;

    const driverProfile = await DriverProfile.findOne({ userId: req.user._id });
    if (!driverProfile) throw new ApiError(404, 'Driver profile not found');

    let vehicle = await Vehicle.findOne({ driverProfileId: driverProfile._id });
    if (!vehicle) throw new ApiError(404, 'Vehicle profile not found');

    if (ownerName) vehicle.ownerName = ownerName.trim();
    if (registrationNumber) vehicle.registrationNumber = registrationNumber.trim().toUpperCase();
    if (company) vehicle.company = company.trim();
    if (model) (vehicle as any).model = model.trim();
    if (vehicleType) vehicle.vehicleType = vehicleType;
    if (fuelType) vehicle.fuelType = fuelType;
    if (color) vehicle.color = color.trim();
    if (seatCapacity) vehicle.seatCapacity = Number(seatCapacity);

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
