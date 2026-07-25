import 'multer';
import { Request, Response } from 'express';
import { VerificationService } from '../services/verification.service.js';
import { EmailService } from '../services/email.service.js';
import { User } from '../models/user.model.js';
import { Notification } from '../models/notification.model.js';
import { catchAsync } from '../utils/catchAsync.util.js';
import { sendResponse } from '../utils/response.util.js';
import { ApiError } from '../utils/ApiError.util.js';

export class VerificationController {
  /**
   * POST /api/verification/upload-id
   * Upload Student ID Card (Front & Back), Execute OCR & Match against StudentMaster
   */
  static uploadIdCard = catchAsync(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new ApiError(401, 'User is not authenticated');
    }

    const { fullName, enrollmentNumber } = req.body;

    // Update user submitted name and enrollment number if provided
    if (fullName || enrollmentNumber) {
      const u = await User.findById(req.user._id);
      if (u) {
        if (fullName && fullName.trim().length > 0) u.fullName = fullName.trim();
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

    const result = await VerificationService.verifyStudentIdCard(
      req.user._id.toString(),
      frontFile.path,
      backFile ? backFile.path : undefined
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
    })
      .populate('userId', 'fullName email role isVerified studentIdUploaded approvalStatus verificationScore verifiedByAI idCardFront idCardBack enrollmentNumber universityName phone')
      .sort({ createdAt: -1 });

    // 2. Fetch pending student users directly from User collection
    const pendingUsers = await User.find({
      role: 'Student',
      approvalStatus: 'pending',
    }).sort({ createdAt: -1 });

    // 3. Merge: convert any pending user that doesn't have a notification into notification format
    const notifiedUserIds = new Set(
      notifications.map((n) => (n.userId?._id ? n.userId._id.toString() : n.userId?.toString())).filter(Boolean)
    );

    const mergedList: any[] = notifications.map((n) => n.toObject());

    for (const u of pendingUsers) {
      if (!notifiedUserIds.has(u._id.toString())) {
        mergedList.push({
          _id: `user_pending_${u._id}`,
          userId: u,
          type: 'STUDENT_VERIFICATION',
          title: `Student Verification: ${u.fullName}`,
          message: `Student registered and awaiting approval.`,
          studentDetails: {
            fullName: u.fullName,
            email: u.email,
            university: u.universityName || 'LJ University',
            enrollmentNumber: u.enrollmentNumber || 'N/A',
          },
          idCardImages: {
            front: u.idCardFront || 'https://images.unsplash.com/photo-1544717305-2782549b5136?w=600&auto=format&fit=crop&q=60',
            back: u.idCardBack || 'https://images.unsplash.com/photo-1544717305-2782549b5136?w=600&auto=format&fit=crop&q=60',
          },
          ocrData: u.ocrData || {
            studentName: u.fullName,
            enrollmentNumber: u.enrollmentNumber || 'N/A',
            universityName: u.universityName || 'LJ University',
            mobileNumber: u.phone || 'N/A',
          },
          masterData: {
            studentName: u.fullName,
            enrollmentNumber: u.enrollmentNumber || 'N/A',
            universityName: u.universityName || 'LJ University',
            mobileNumber: 'N/A',
          },
          verificationScore: u.verificationScore || 0,
          verifiedByAI: u.verifiedByAI || false,
          status: 'pending',
          createdAt: u.createdAt,
          updatedAt: u.updatedAt,
        });
      }
    }

    sendResponse(res, 200, 'Pending student verification requests fetched successfully', {
      notifications: mergedList,
    });
  });

  /**
   * POST /api/verification/approve/:userId
   * Admin approves a student -> approvalStatus = 'approved', onboardingCompleted = true, sends Approval Email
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

    user.isVerified = true;
    user.approvalStatus = 'approved';
    user.onboardingCompleted = true;
    await user.save();

    // Mark notifications as approved
    await Notification.updateMany(
      { $or: [{ userId: user._id }, { _id: idStr }] },
      { status: 'approved' }
    );

    // Send Approval Email to Student
    await EmailService.sendApprovalEmail(user.email, user.fullName, user.universityName || 'LJ University');

    const userObj = user.toObject();
    delete userObj.password;
    delete userObj.refreshToken;

    sendResponse(res, 200, `Student ${user.fullName} has been approved successfully & notification email sent!`, {
      user: userObj,
    });
  });

  /**
   * POST /api/verification/reject/:userId
   * Admin rejects a student -> approvalStatus = 'rejected', sends Rejection Email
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

    user.approvalStatus = 'rejected';
    await user.save();

    // Mark notifications as rejected
    await Notification.updateMany(
      { $or: [{ userId: user._id }, { _id: idStr }] },
      { status: 'rejected', rejectionReason: reason }
    );

    // Send Rejection Email to Student
    await EmailService.sendRejectionEmail(user.email, user.fullName, reason);

    const userObj = user.toObject();
    delete userObj.password;
    delete userObj.refreshToken;

    sendResponse(res, 200, `Student ${user.fullName} has been rejected & notification email sent`, {
      user: userObj,
      reason,
    });
  });
}
