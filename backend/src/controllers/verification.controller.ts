import fs from 'fs';
import 'multer';
import { Request, Response } from 'express';
import { VerificationService } from '../services/verification.service.js';
import { EmailService } from '../services/email.service.js';
import { User } from '../models/user.model.js';
import { Notification } from '../models/notification.model.js';
import { catchAsync } from '../utils/catchAsync.util.js';
import { sendResponse } from '../utils/response.util.js';
import { ApiError } from '../utils/ApiError.util.js';
import { validateMagicBytes } from '../middleware/upload.middleware.js';
import { DocumentStore, removeRequestUploads } from '../services/documentStore.service.js';

export class VerificationController {
  /**
   * POST /api/verification/upload-id
   * Upload Student ID Card (Front & Back), Execute OCR & Match against StudentMaster
   */
  static uploadIdCard = catchAsync(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new ApiError(401, 'User is not authenticated');
    }

    const { enrollmentNumber } = req.body;

    // The authenticated account name is immutable here because Phase 2B binds it
    // to StudentMaster. OCR confirmation may retain a submitted enrollment only.
    if (enrollmentNumber) {
      const u = await User.findById(req.user._id);
      if (u) {
        if (enrollmentNumber && enrollmentNumber.trim().length > 0) u.enrollmentNumber = enrollmentNumber.trim();
        await u.save();
      }
    }

    const files = req.files as { [key: string]: Express.Multer.File[] };
    const frontFile = files?.['front']?.[0] || files?.['idCardFront']?.[0] || (req.file as Express.Multer.File);

    if (!frontFile) {
      throw new ApiError(400, 'Please upload front side of Student ID Card');
    }

    const backFile = files?.['back']?.[0] || files?.['idCardBack']?.[0];

    const frontPath = frontFile.path;
    const backPath = backFile ? backFile.path : undefined;

    if (!validateMagicBytes(frontPath) || (backPath && !validateMagicBytes(backPath))) {
      if (fs.existsSync(frontPath)) fs.unlinkSync(frontPath);
      if (backPath && fs.existsSync(backPath)) fs.unlinkSync(backPath);
      throw new ApiError(400, 'Invalid file content signature. File type spoofing detected.');
    }

    res.on('close', () => void removeRequestUploads(req));
    const result = await VerificationService.verifyStudentIdCard(
      req.user._id.toString(),
      frontPath,
      backPath
    );

    sendResponse(res, 200, 'ID Card uploaded and verified by AI', result);
  });

  /**
   * GET /api/verification/pending
   * List all pending student verification audit notifications and pending users for Admin
   */
  static getPendingVerifications = catchAsync(async (_req: Request, res: Response): Promise<void> => {
    // 1. Fetch ONLY PENDING verification notifications
    const notifications = await Notification.find({
      type: 'STUDENT_VERIFICATION',
      status: 'pending',
      verifiedByAI: false,
    })
      .populate('userId', 'fullName email role isVerified studentIdUploaded approvalStatus verificationScore verifiedByAI idCardFront idCardBack enrollmentNumber universityName phone')
      .sort({ createdAt: -1 });

    const mergedList: any[] = notifications.map((n) => n.toObject());

    sendResponse(res, 200, 'Pending student verification requests fetched successfully', {
      notifications: mergedList,
    });
  });

  /**
   * POST /api/verification/approve/:userId
   * Admin accepts an optional student-ID review without changing account access.
   */
  static approveStudent = catchAsync(async (req: Request, res: Response): Promise<void> => {
    let idStr = String(req.params.userId || '');
    if (idStr.startsWith('user_pending_')) {
      idStr = idStr.replace('user_pending_', '');
    }

    let user = await User.findById(idStr);
    if (!user) {
      const notif = await Notification.findById(idStr);
      if (notif && notif.userId) {
        user = await User.findById(notif.userId);
      }
    }

    if (!user) {
      throw new ApiError(404, 'Student user not found');
    }

    // Only an open submission can be decided (a stale queue item cannot override a newer decision).
    const open = { userId: user._id, type: 'STUDENT_VERIFICATION', status: 'pending' };
    if (!(await Notification.exists(open))) {
      throw new ApiError(409, 'This student ID has no submission waiting for review (it was already decided or replaced).');
    }
    await Notification.updateMany(open, { status: 'approved' });
    // The decision is recorded on the account itself (it used to change only the notification).
    user.studentVerification = { status: 'admin_verified', reviewedBy: req.user!._id as any, at: new Date() };
    await user.save();
    await DocumentStore.markDecided([user.idCardFront, user.idCardBack]);

    // Send Approval Email to Student
    await EmailService.sendApprovalEmail(user.email, user.fullName, user.universityName || 'LJ University');

    const userObj = user.toObject();
    delete userObj.password;
    delete userObj.refreshToken;

    sendResponse(res, 200, `Student ID for ${user.fullName} has been accepted and notification email sent`, {
      user: userObj,
    });
  });

  /**
   * POST /api/verification/reject/:userId
   * Admin rejects an optional student-ID review without blocking passenger access.
   */
  static rejectStudent = catchAsync(async (req: Request, res: Response): Promise<void> => {
    let idStr = String(req.params.userId || '');
    if (idStr.startsWith('user_pending_')) {
      idStr = idStr.replace('user_pending_', '');
    }

    const { reason = 'ID Document could not be verified' } = req.body;

    let user = await User.findById(idStr);
    if (!user) {
      const notif = await Notification.findById(idStr);
      if (notif && notif.userId) {
        user = await User.findById(notif.userId);
      }
    }

    if (!user) {
      throw new ApiError(404, 'Student user not found');
    }

    const open = { userId: user._id, type: 'STUDENT_VERIFICATION', status: 'pending' };
    if (!(await Notification.exists(open))) {
      throw new ApiError(409, 'This student ID has no submission waiting for review (it was already decided or replaced).');
    }
    await Notification.updateMany(open, { status: 'rejected', rejectionReason: reason });
    user.studentVerification = { status: 'rejected', reviewedBy: req.user!._id as any, reason: String(reason), at: new Date() };
    await user.save();
    await DocumentStore.markDecided([user.idCardFront, user.idCardBack]);

    // Send Rejection Email to Student
    await EmailService.sendRejectionEmail(user.email, user.fullName, reason);

    const userObj = user.toObject();
    delete userObj.password;
    delete userObj.refreshToken;

    sendResponse(res, 200, `Student ID for ${user.fullName} has been rejected and notification email sent`, {
      user: userObj,
      reason,
    });
  });
}
