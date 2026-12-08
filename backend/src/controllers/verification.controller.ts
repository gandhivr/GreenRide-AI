import fs from 'fs';
import 'multer';
import mongoose from 'mongoose';
import { Request, Response } from 'express';
import { VerificationService } from '../services/verification.service.js';
import { EmailService } from '../services/email.service.js';
import { User, IUser } from '../models/user.model.js';
import { Notification } from '../models/notification.model.js';
import { catchAsync } from '../utils/catchAsync.util.js';
import { sendResponse } from '../utils/response.util.js';
import { ApiError } from '../utils/ApiError.util.js';
import { validateMagicBytes } from '../middleware/upload.middleware.js';
import { DocumentStore, removeRequestUploads } from '../services/documentStore.service.js';

const SUBMISSION = 'STUDENT_VERIFICATION';
const NOT_OPEN = 'This student ID has no submission waiting for review (it was already decided or replaced). Reload the queue.';
const NAME_CHANGED =
  'The name on this account changed after this student ID was submitted, so the card cannot be approved for the new name. Reject it instead, with a reason asking the student to upload their student ID again.';

/**
 * Review #32/#33: a reviewer decides ONE submission - the one they opened (its notification id). It must
 * belong to this user, be their newest open student-ID submission and still be pending. Approval also
 * needs the account name to still be the name on the submission; a rejection does not (after an audited
 * name correction the old submission must still be closable, so the student can upload again). The
 * submission is claimed atomically (a second reviewer, a double click or a stale queue item gets 409),
 * and the account is then updated only if its card (and, for approval, its name) is still the reviewed one.
 */
async function decideSubmission(
  req: Request,
  decision: 'approved' | 'rejected',
  reason?: string
): Promise<IUser> {
  const userId = String(req.params.userId || '').replace(/^user_pending_/, '');
  const notificationId = String(req.body?.notificationId || '');
  if (!mongoose.isValidObjectId(notificationId)) {
    throw new ApiError(400, 'Choose the submission to decide: open it from the review queue.');
  }
  const user = mongoose.isValidObjectId(userId) ? await User.findById(userId) : null;
  if (!user) throw new ApiError(404, 'Student user not found');

  const submission = await Notification.findOne({ _id: notificationId, userId: user._id, type: SUBMISSION });
  if (!submission || submission.status !== 'pending') throw new ApiError(409, NOT_OPEN);
  // Superseded items do not count: with two uploads at once, the one that lost can be created last.
  const newest = await Notification.findOne({ userId: user._id, type: SUBMISSION, status: { $ne: 'superseded' } })
    .sort({ createdAt: -1, _id: -1 })
    .select('_id');
  if (String(newest?._id) !== String(submission._id)) {
    // An older item still pending from before uploads superseded each other: take it out of the queue.
    await Notification.updateOne({ _id: submission._id, status: 'pending' }, { $set: { status: 'superseded' } });
    throw new ApiError(409, NOT_OPEN);
  }
  const reviewedName = submission.studentDetails?.fullName || user.fullName;
  // Never approve a card for a name nobody compared it with; rejecting it is always possible.
  if (decision === 'approved' && reviewedName !== user.fullName) throw new ApiError(409, NAME_CHANGED);

  const claimed = await Notification.findOneAndUpdate(
    { _id: submission._id, status: 'pending' },
    { $set: { status: decision, ...(decision === 'rejected' ? { rejectionReason: reason } : {}) } },
    { new: true }
  );
  if (!claimed) throw new ApiError(409, NOT_OPEN);

  const rosterRecordId = submission.metadata?.rosterRecordId;
  const studentVerification =
    decision === 'approved'
      ? {
          status: 'admin_verified',
          reviewedBy: req.user!._id,
          at: new Date(),
          // The approved card's own roster record is now held by this account (one record, one account).
          ...(mongoose.isValidObjectId(rosterRecordId) ? { rosterRecordId: new mongoose.Types.ObjectId(String(rosterRecordId)) } : {}),
        }
      : { status: 'rejected', reviewedBy: req.user!._id, reason: String(reason), at: new Date() };
  const reviewedCard = submission.idCardImages?.front;
  const updated = await User.findOneAndUpdate(
    {
      _id: user._id,
      ...(decision === 'approved' ? { fullName: reviewedName } : {}),
      ...(reviewedCard ? { idCardFront: reviewedCard } : {}),
    },
    { $set: { studentVerification } },
    { new: true, runValidators: true }
  );
  if (!updated) {
    // The account changed between the checks and the write (renamed by an admin before an approval, or a new card).
    await Notification.updateOne({ _id: submission._id, status: decision }, { $set: { status: 'pending' } });
    throw new ApiError(409, 'The account changed while you were deciding. Reload the queue.');
  }
  await DocumentStore.markDecided([updated.idCardFront, updated.idCardBack]);
  if (decision === 'approved') {
    // M5: the approved card's roster record may carry an institute (best effort, never throws).
    const { AffiliationService } = await import('../services/affiliation.service.js');
    await AffiliationService.syncUserFromRoster(updated._id);
  }
  return updated;
}

function withoutSecrets(user: IUser) {
  const userObj = user.toObject();
  delete userObj.password;
  delete userObj.refreshToken;
  return userObj;
}

export class VerificationController {
  /**
   * POST /api/verification/upload-id
   * Upload Student ID Card (Front & Back), Execute OCR & Match against StudentMaster
   */
  static uploadIdCard = catchAsync(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new ApiError(401, 'User is not authenticated');
    }
    // Multer's temp copies (ID photos) are removed when the response ends, on EVERY path - including
    // the early 400s below (review #10).
    res.on('close', () => void removeRequestUploads(req));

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

    // The name is never taken from this form (it is bound to the roster). A typed enrollment number
    // is only a hint for the reviewer: kept once a card passed the checks above, and never over the
    // number of an account that is already verified (review #34).
    const typed = typeof req.body?.enrollmentNumber === 'string' ? req.body.enrollmentNumber.trim() : '';
    if (typed) {
      await User.updateOne(
        { _id: req.user._id, 'studentVerification.status': { $nin: ['roster_verified', 'admin_verified'] } },
        { $set: { enrollmentNumber: typed } }
      );
    }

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
   * POST /api/verification/approve/:userId  { notificationId }
   * Admin accepts an optional student-ID review without changing account access.
   */
  static approveStudent = catchAsync(async (req: Request, res: Response): Promise<void> => {
    const user = await decideSubmission(req, 'approved');

    // Send Approval Email to Student
    await EmailService.sendApprovalEmail(user.email, user.fullName, user.universityName || 'LJ University');

    sendResponse(res, 200, `Student ID for ${user.fullName} has been accepted and notification email sent`, {
      user: withoutSecrets(user),
    });
  });

  /**
   * POST /api/verification/reject/:userId  { notificationId, reason? }
   * Admin rejects an optional student-ID review without blocking passenger access.
   */
  static rejectStudent = catchAsync(async (req: Request, res: Response): Promise<void> => {
    // The reviewer's own reason reaches the student (account record and email); a blank one gets the default.
    const typed = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 500) : '';
    const reason = typed || 'ID Document could not be verified';
    const user = await decideSubmission(req, 'rejected', reason);

    // Send Rejection Email to Student
    await EmailService.sendRejectionEmail(user.email, user.fullName, reason);

    sendResponse(res, 200, `Student ID for ${user.fullName} has been rejected and notification email sent`, {
      user: withoutSecrets(user),
      reason,
    });
  });
}
