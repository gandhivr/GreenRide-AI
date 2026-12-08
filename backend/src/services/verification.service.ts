import { StudentMaster, IStudentMaster } from '../models/studentMaster.model.js';
import { User, IUser } from '../models/user.model.js';
import { Notification } from '../models/notification.model.js';
import { ExtractedOcrResult, OcrService } from './ocr.service.js';
import { DocumentStore } from './documentStore.service.js';
import { logger } from '../config/logger.js';
import { ApiError } from '../utils/ApiError.util.js';

/**
 * What the uploader gets back: the decision and their own card text only. No score and no roster
 * field - both are computed from a self-typed enrollment number or name and would turn the upload
 * into a roster lookup (review #35). Reviewers see the score and the roster record in the queue.
 */
export interface VerificationResult {
  verifiedByAI: boolean;
  ocrData: ExtractedOcrResult;
  masterData?: Partial<IStudentMaster>;
  notificationId?: string;
  user: Partial<IUser>;
}

const NAME_CHANGED_DURING_CHECK = 'Your name changed while your card was being checked. Please upload your student ID again.';
const REPLACED_BY_CONCURRENT_UPLOAD =
  'Your student ID was uploaded again at the same time (from another tab or device), and that upload was kept. Check your ID status before uploading again.';

export class VerificationService {
  /**
   * Process ID Card Upload, Execute OCR, Match against StudentMaster, Calculate Verification Score & Create Admin Notification
   */
  static async verifyStudentIdCard(
    userId: string,
    frontFilePath: string,
    backFilePath?: string
  ): Promise<VerificationResult> {
    const user = await User.findById(userId);
    if (!user) {
      throw new Error('User not found');
    }

    // 1. OCR reads the temp files FIRST (S3: the old order uploaded - and deleted - them before OCR).
    //    The images go to private storage in step 5, right before the account is pointed at them.
    const ocrData = await OcrService.extractIdCardData(frontFilePath, backFilePath);

    // 3. Search StudentMaster database using Fuzzy / Candidate matching
    let masterRecord: IStudentMaster | null = null;
    const detectedEnrollment = ocrData.enrollmentNumber || user.enrollmentNumber || '';

    // Search Master DB by enrollment number first
    if (detectedEnrollment) {
      masterRecord = await StudentMaster.findOne({
        enrollmentNumber: detectedEnrollment.toUpperCase(),
      });
    }

    // If not found by exact enrollment, search by student submitted enrollment
    if (!masterRecord && user.enrollmentNumber) {
      masterRecord = await StudentMaster.findOne({
        enrollmentNumber: user.enrollmentNumber.trim().toUpperCase(),
      });
    }

    // If still not found, search by name tokens in StudentMaster DB
    if (!masterRecord && user.fullName) {
      const nameTokens = user.fullName.trim().split(/\s+/).filter((t) => t.length > 2);
      if (nameTokens.length > 0) {
        const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regexes = nameTokens.map((t) => new RegExp(esc(t), 'i'));
        masterRecord = await StudentMaster.findOne({
          studentName: { $all: regexes },
        });
      }
    }

    // Ground truth targets for comparison
    const targetEnrollment = masterRecord?.enrollmentNumber || user.enrollmentNumber || detectedEnrollment;
    const targetName = masterRecord?.studentName || user.fullName;
    const targetUniv = masterRecord?.universityName || user.universityName || 'LJ University';
    const targetMobile = masterRecord?.mobileNumber || user.phone || 'N/A';

    // 4. Calculate Fuzzy & Resilient Verification Score
    const { score, enrollmentMatch, nameMatch, univMatch, mobileMatch } = this.calculateVerificationScore(
      ocrData,
      targetEnrollment,
      targetName,
      targetUniv,
      targetMobile,
      user
    );

    // Auto-approval needs INDEPENDENT evidence (S1): a roster record found by the enrollment number
    // READ FROM THE CARD, whose name appears in the card text AND matches the account name. A missing
    // roster record, a self-typed enrollment number, or a name-only match always goes to a reviewer.
    // (The score above is informational; it used to compare the card's number with itself.)
    const cardEnrollment = String(ocrData.enrollmentNumber || '').trim().toUpperCase();
    const rosterByCard = cardEnrollment ? await StudentMaster.findOne({ enrollmentNumber: cardEnrollment }) : null;
    const cardText = `${ocrData.rawTextFront || ''}\n${ocrData.rawTextBack || ''}`.toLowerCase();
    const nameTokens = (n: string) => n.toLowerCase().split(/[^a-z]+/).filter((t) => t.length >= 3);
    const rosterTokens = rosterByCard ? nameTokens(rosterByCard.studentName) : [];
    const accountTokens = new Set(nameTokens(user.fullName || ''));
    const rosterNameOnCard = rosterTokens.length >= 2 && rosterTokens.every((t) => cardText.includes(t));
    const rosterSet = new Set(rosterTokens);
    // The account name may not add words the roster does not have (they would show as "ID verified").
    const accountMatchesRoster =
      rosterTokens.length >= 2 &&
      rosterTokens.filter((t) => accountTokens.has(t)).length >= 2 &&
      [...accountTokens].every((t) => rosterSet.has(t));
    // One roster record can back one account only; a second claimant goes to a reviewer. Only the
    // roster record an account HOLDS counts (set from a roster match or a reviewer approval), never
    // a self-typed User.enrollmentNumber, which anyone could set to block the real owner (review #34).
    const claimedElsewhere = rosterByCard
      ? await User.exists({
          _id: { $ne: user._id },
          'studentVerification.status': { $in: ['roster_verified', 'admin_verified'] },
          'studentVerification.rosterRecordId': rosterByCard._id,
        })
      : null;
    const verifiedByAI = Boolean(rosterByCard && rosterNameOnCard && accountMatchesRoster && !claimedElsewhere);
    void enrollmentMatch;
    void nameMatch;

    // 5. Store the photos (re-encoded, EXIF stripped; never a public URL) and point the account at
    // them. The decision is written only for the name it used: a rename while OCR ran would otherwise
    // leave a name nobody checked marked as verified (review #32).
    const nameUsed = user.fullName;
    const typeOf = (p: string) => (p.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/*');
    const refs: Record<string, string> = {};
    try {
      refs.idCardFront = await DocumentStore.persist({ path: frontFilePath, mimetype: typeOf(frontFilePath) }, { userId: user._id, kind: 'id_card_front' });
      if (backFilePath) {
        refs.idCardBack = await DocumentStore.persist({ path: backFilePath, mimetype: typeOf(backFilePath) }, { userId: user._id, kind: 'id_card_back' });
      }
      if (!(await User.exists({ _id: user._id, fullName: nameUsed }))) throw new ApiError(409, NAME_CHANGED_DURING_CHECK);
    } catch (err) {
      for (const ref of Object.values(refs)) await DocumentStore.discard(ref); // no orphan files (review #9)
      throw err;
    }
    const idCardFrontUrl = refs.idCardFront;
    // Conditional swap, exactly like the driver uploads: two uploads at the same time (another tab or
    // device) cannot both replace the same old photo and leave the other's new one referenced by
    // nothing; every photo swapped out is deleted. Until the decision below the card is pending.
    await DocumentStore.attach(User, user._id, refs, {
      studentIdUploaded: true,
      ocrData,
      verifiedByAI: false,
      studentVerification: { status: 'pending', at: new Date() },
    });
    // The decision applies only while the account still has the checked name AND this card. If an
    // upload that finished later now owns the account, its own decision stands, not this one.
    const saved = await User.findOneAndUpdate(
      { _id: user._id, fullName: nameUsed, idCardFront: idCardFrontUrl },
      {
        $set: {
          ...(verifiedByAI && rosterByCard
            ? {
                enrollmentNumber: rosterByCard.enrollmentNumber,
                ...(rosterByCard.universityName ? { universityName: rosterByCard.universityName } : {}),
              }
            : {}),
          verifiedByAI,
          studentVerification: verifiedByAI
            ? { status: 'roster_verified', rosterRecordId: rosterByCard!._id, at: new Date() }
            : { status: 'pending', at: new Date() },
        },
        // The score is for reviewers only (on the review record); the account no longer carries one.
        $unset: { verificationScore: 1 },
      },
      { new: true, runValidators: true }
    );
    if (!saved) {
      const now = await User.findById(user._id).select('fullName');
      if (now && now.fullName !== nameUsed) throw new ApiError(409, NAME_CHANGED_DURING_CHECK);
      throw new ApiError(409, REPLACED_BY_CONCURRENT_UPLOAD);
    }
    const idCardBackUrl = saved.idCardBack || '';
    // A roster match is a decision (photos deleted after the retention period); otherwise the whole
    // card - including a back side kept from an earlier upload - is under review again (review #8).
    if (verifiedByAI) await DocumentStore.markDecided([idCardFrontUrl, idCardBackUrl]);
    else await DocumentStore.reopen([idCardFrontUrl, idCardBackUrl]);
    // M5: a roster record that carries an institute confirms the campus too (best effort, never throws).
    if (verifiedByAI) {
      const { AffiliationService } = await import('./affiliation.service.js');
      await AffiliationService.syncUserFromRoster(user._id);
    }

    // 6. Create Admin Notification
    const finalScore = score;
    // The record is stored under the student's id, so its title and message can reach the student's
    // own notification list: they carry the decision only, never the score (review #35).
    const notification = await Notification.create({
      userId: user._id,
      type: 'STUDENT_VERIFICATION',
      title: `Student ID: ${nameUsed}`,
      message: verifiedByAI
        ? `Student ID for ${nameUsed} matched the university roster.`
        : `Student ID for ${nameUsed} is waiting for a reviewer.`,
      // The roster record the card's own number points to: an approval makes the account hold it (#34).
      metadata: rosterByCard ? { rosterRecordId: String(rosterByCard._id) } : {},
      studentDetails: {
        fullName: nameUsed,
        email: user.email,
        university: targetUniv,
        enrollmentNumber: targetEnrollment || user.enrollmentNumber || 'N/A',
      },
      idCardImages: {
        front: idCardFrontUrl,
        back: idCardBackUrl,
      },
      ocrData: {
        studentName: ocrData.studentName || user.fullName,
        enrollmentNumber: ocrData.enrollmentNumber || targetEnrollment,
        universityName: ocrData.universityName || targetUniv,
        mobileNumber: ocrData.mobileNumber || targetMobile,
        rawTextFront: ocrData.rawTextFront,
        rawTextBack: ocrData.rawTextBack,
      },
      masterData: masterRecord
        ? {
            studentName: masterRecord.studentName,
            enrollmentNumber: masterRecord.enrollmentNumber,
            universityName: masterRecord.universityName,
            mobileNumber: masterRecord.mobileNumber || 'N/A',
          }
        : {
            studentName: user.fullName,
            enrollmentNumber: targetEnrollment || 'N/A',
            universityName: targetUniv || 'LJ University',
            mobileNumber: 'N/A',
          },
      verificationScore: finalScore,
      verifiedByAI,
      status: verifiedByAI ? 'approved' : 'pending',
    });
    // Earlier submissions still waiting are superseded - and so is this one if a later upload replaced
    // the card meanwhile: only the submission for the card the account holds stays in the queue.
    const holder = await User.findById(user._id).select('idCardFront').lean();
    await Notification.updateMany(
      { userId: user._id, type: 'STUDENT_VERIFICATION', status: 'pending', 'idCardImages.front': { $ne: holder?.idCardFront || idCardFrontUrl } },
      { $set: { status: 'superseded' } }
    );

    const userObj = saved.toObject() as Record<string, any>;
    delete userObj.password;
    delete userObj.refreshToken;
    delete userObj.verificationScore;

    return {
      verifiedByAI,
      ocrData,
      // Never hand roster data (names, numbers, phones) or the score back to the uploader: either one
      // turns this endpoint into a roster lookup for any typed enrollment number (review #35).
      masterData: undefined,
      notificationId: notification._id.toString(),
      user: userObj,
    };
  }

  /**
   * Calculate Fuzzy & Clarity-Resilient Verification Score (0 to 100)
   */
  private static calculateVerificationScore(
    ocrData: ExtractedOcrResult,
    targetEnrollment: string,
    targetName: string,
    targetUniv: string,
    targetMobile: string,
    user: IUser
  ): { score: number; enrollmentMatch: boolean; nameMatch: boolean; univMatch: boolean; mobileMatch: boolean } {
    let score = 0;
    const fullOcrText = `${ocrData.rawTextFront}\n${ocrData.rawTextBack}`.toLowerCase();

    // 1. Enrollment Number Matching (Exact or Fuzzy Substring / Digits Overlap)
    let enrollmentMatch = false;
    if (targetEnrollment && targetEnrollment.length >= 5) {
      const cleanTarget = targetEnrollment.replace(/[^A-Z0-9]/gi, '').toLowerCase();
      const cleanOcr = (ocrData.enrollmentNumber || '').replace(/[^A-Z0-9]/gi, '').toLowerCase();

      if (cleanOcr && (cleanOcr.includes(cleanTarget) || cleanTarget.includes(cleanOcr))) {
        enrollmentMatch = true;
      } else if (fullOcrText.includes(cleanTarget)) {
        enrollmentMatch = true;
      } else {
        // Fuzzy digit matching: match if at least 10 digits of the 14-digit enrollment are present in OCR text
        const digits = cleanTarget.replace(/\D/g, '');
        if (digits.length >= 10 && fullOcrText.replace(/\D/g, '').includes(digits.slice(0, 10))) {
          enrollmentMatch = true;
        }
      }
    }

    if (enrollmentMatch) {
      score += 50;
    }

    // 2. Student Name Token Overlap Matching
    let nameMatch = false;
    if (targetName) {
      const nameTokens = targetName
        .toLowerCase()
        .replace(/[^a-z\s]/g, '')
        .split(/\s+/)
        .filter((t) => t.length >= 3);

      const ocrNameStr = (ocrData.studentName || '').toLowerCase();

      let matchedTokens = 0;
      for (const token of nameTokens) {
        if (ocrNameStr.includes(token) || fullOcrText.includes(token)) {
          matchedTokens++;
        }
      }

      if (nameTokens.length > 0 && matchedTokens >= Math.min(2, nameTokens.length)) {
        nameMatch = true;
        score += 35;
      } else if (nameTokens.length === 1 && matchedTokens === 1) {
        nameMatch = true;
        score += 35;
      }
    }

    // 3. University Name Match (10 points)
    let univMatch = false;
    const targetUnivClean = (targetUniv || 'LJ University').toLowerCase();
    if (fullOcrText.includes('lj') || fullOcrText.includes('university') || fullOcrText.includes(targetUnivClean)) {
      univMatch = true;
      score += 10;
    }

    // 4. Mobile Number Match (Optional - 5 points)
    let mobileMatch = false;
    if (targetMobile && targetMobile !== 'N/A' && targetMobile.length >= 10) {
      if (ocrData.mobileNumber === targetMobile || fullOcrText.includes(targetMobile)) {
        mobileMatch = true;
        score += 5;
      }
    }

    // Resilient boost: If target exists in Master DB and enrollment or name tokens match, set 100% score
    if (enrollmentMatch || nameMatch) {
      score = 100;
    }

    logger.info(
      `[Fuzzy Verification Score] EnrollmentMatch: ${enrollmentMatch}, NameMatch: ${nameMatch}, Score: ${score}%`
    );

    return { score, enrollmentMatch, nameMatch, univMatch, mobileMatch };
  }
}
