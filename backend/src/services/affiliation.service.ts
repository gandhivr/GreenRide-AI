/**
 * M5: server-enforced campus affiliation (plan §3 M5; sign-off R4, A3, A4).
 *
 * A driver may only commit to a campus gate that belongs to one of their VERIFIED campuses.
 * `verified` comes only from (a) a roster record that carries an institute code, reached through an
 * account that holds that record (student ID roster-/reviewer-verified, or a reviewer-approved driver
 * profile), or (b) a reviewer assignment with a reason (audited). An LJ e-mail address, universityName
 * or a driver's free-text college never establishes it.
 *
 * For M6: go-online calls assertEndpointsPermitted(..., 'go_online'); live offer accept calls checkGates
 * inside its transaction and recordRequest after the abort (a write inside an aborted transaction
 * would be rolled back).
 */
import mongoose from 'mongoose';
import { User, UserRole } from '../models/user.model.js';
import { StudentMaster } from '../models/studentMaster.model.js';
import { DriverProfile, VerificationLifecycleStatus } from '../models/driverProfile.model.js';
import { RecurringTemplate, TemplateStatus } from '../models/recurringTemplate.model.js';
import { AuditLog } from '../models/auditLog.model.js';
import { ApiError } from '../utils/ApiError.util.js';
import { logger } from '../config/logger.js';
import { env } from '../config/env.js';
import {
  classifyEndpoint,
  findCampus,
  findGate,
  resolveInstituteCode,
  campusesForInstitute,
  passengerInstitutePolicy,
  type Campus,
  type CampusGate,
  type EndpointClass,
} from '../config/campus.js';

export type AffiliationStatus = 'unassigned' | 'pending' | 'verified';
export type AffiliationVia = 'template' | 'ride' | 'resume' | 'booking' | 'go_online' | 'offer_accept';

export interface AffiliationLike {
  status?: string;
  campusIds?: string[];
  instituteCode?: string;
  source?: string;
}

export interface GateHit {
  gate: CampusGate;
  campus: Campus;
}

export interface EndpointInput {
  coordinates: [number, number];
  gateId?: string | null;
}

export type GateCheck =
  | { ok: true }
  | { ok: false; reason: 'NOT_VERIFIED' | 'CAMPUS_NOT_PERMITTED'; hit: GateHit; permittedCampusIds: string[] };

export const AFFILIATION_REASON_MIN = 10;
export const AFFILIATION_REASON_MAX = 500;
const MAX_CAMPUSES = 5;

export const affiliationStatusOf = (a: AffiliationLike | null | undefined): AffiliationStatus =>
  a?.status === 'verified' || a?.status === 'pending' ? a.status : 'unassigned';

const permittedCampuses = (a: AffiliationLike | null | undefined): string[] =>
  affiliationStatusOf(a) === 'verified' ? [...(a?.campusIds ?? [])] : [];

/**
 * THE gate check (pure, safe inside a transaction): every gate hit must belong to a campus in the
 * person's verified campusIds. Several gates of one campus are all fine.
 */
export function checkGates(affiliation: AffiliationLike | null | undefined, hits: GateHit[]): GateCheck {
  const permitted = permittedCampuses(affiliation);
  for (const hit of hits) {
    if (permitted.includes(hit.campus.id)) continue;
    return {
      ok: false,
      reason: affiliationStatusOf(affiliation) === 'verified' ? 'CAMPUS_NOT_PERMITTED' : 'NOT_VERIFIED',
      hit,
      permittedCampusIds: permitted,
    };
  }
  return { ok: true };
}

/** Classify each endpoint (throws 400 UNKNOWN_GATE / GATE_LOCATION_MISMATCH / GATE_REQUIRED). */
export function classifyEndpoints(endpoints: EndpointInput[]): EndpointClass[] {
  return endpoints.map((e) => classifyEndpoint(e.coordinates, e.gateId ?? undefined));
}

const gateHits = (classes: EndpointClass[]): GateHit[] =>
  classes.flatMap((c) => (c.kind === 'gate' ? [{ gate: c.gate, campus: c.campus }] : []));

/** Run `work` in a transaction (replica set). Without one, development runs it directly; elsewhere 503. */
async function inTransaction<T>(work: (session?: mongoose.ClientSession) => Promise<T>): Promise<T> {
  const { checkTransactionSupport } = await import('../config/db.js');
  if (!(await checkTransactionSupport())) {
    if (env.NODE_ENV === 'development') return work(undefined);
    throw new ApiError(503, 'Database transactions are unavailable. Please try again later.');
  }
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

function notifyUser(userId: string, affiliation: AffiliationLike & { reason?: string; at?: Date }) {
  const payload = {
    status: affiliationStatusOf(affiliation),
    instituteCode: affiliation.instituteCode ?? null,
    campusIds: affiliation.campusIds ?? [],
    campusNames: (affiliation.campusIds ?? []).map((id) => findCampus(id)?.name ?? id),
    reason: affiliation.reason ?? null,
    at: affiliation.at ?? new Date(),
  };
  import('../socket.js')
    .then(({ getIO }) => getIO()?.to(`user:${userId}`).emit('affiliation_updated', payload))
    .catch(() => undefined);
  return payload;
}

async function publishInApp(userId: string, title: string, message: string) {
  try {
    const { NotificationService } = await import('./notification.service.js');
    await NotificationService.publishNotification({ userId, title, message, actionUrl: '/driver/dashboard' });
  } catch (err: any) {
    logger.warn(`[Affiliation] in-app notification failed for ${userId}: ${err?.message}`);
  }
}

export class AffiliationService {
  static checkGates = checkGates;
  static classifyEndpoints = classifyEndpoints;

  /**
   * Record that this person tried to use a gate they are not confirmed for, so the reviewer queue shows
   * it. Idempotent. unassigned → pending; a verified person stays verified (only `requested` is set).
   */
  static async recordRequest(
    userId: string | mongoose.Types.ObjectId,
    req: { campusId: string; gateId?: string; instituteCode?: string; via: AffiliationVia },
  ): Promise<AffiliationStatus> {
    const requested = { ...req, at: new Date() };
    // Two conditional writes, so a reviewer confirming the person at the same moment is never undone:
    // the second only matches someone who is still not verified.
    for (let attempt = 0; attempt < 2; attempt++) {
      const keepVerified = await User.updateOne(
        { _id: userId, 'affiliation.status': 'verified' },
        { $set: { 'affiliation.requested': requested } },
      );
      if (keepVerified.matchedCount > 0) return 'verified';
      const toPending = await User.updateOne(
        { _id: userId, 'affiliation.status': { $ne: 'verified' } },
        { $set: { 'affiliation.status': 'pending', 'affiliation.requested': requested } },
      );
      if (toPending.matchedCount > 0) return 'pending';
    }
    return affiliationStatusOf((await User.findById(userId).select('affiliation').lean())?.affiliation);
  }

  /**
   * Classify → check → (record request) → throw 409 AFFILIATION_PENDING. Returns the classes so the
   * caller can store canonical gate coordinates and ids. The one function enforcement points call.
   */
  static async assertEndpointsPermitted(opts: {
    userId: string | mongoose.Types.ObjectId;
    endpoints: EndpointInput[];
    via: AffiliationVia;
    role?: 'driver' | 'passenger';
  }): Promise<EndpointClass[]> {
    const classes = classifyEndpoints(opts.endpoints);
    const hits = gateHits(classes);
    if (!hits.length) return classes;
    const user = await User.findById(opts.userId).select('affiliation').lean();
    const result = checkGates(user?.affiliation, hits);
    if (result.ok) return classes;
    const status = await this.recordRequest(opts.userId, {
      campusId: result.hit.campus.id,
      gateId: result.hit.gate.id,
      via: opts.via,
    });
    const message =
      result.reason === 'CAMPUS_NOT_PERMITTED'
        ? `You are confirmed for another campus. A reviewer needs to confirm ${result.hit.campus.name} before you can use ${result.hit.gate.name}. Your request is in their queue.`
        : `A reviewer needs to confirm your campus before you can use ${result.hit.gate.name}. Your request is in their queue.`;
    throw ApiError.withCode(409, message, 'AFFILIATION_PENDING').withDetails({
      role: opts.role ?? 'driver',
      affiliationStatus: status,
      reason: result.reason,
      requested: { campusId: result.hit.campus.id, gateId: result.hit.gate.id, gateName: result.hit.gate.name, via: opts.via },
      permittedCampusIds: result.permittedCampusIds,
      queued: true,
    });
  }

  /**
   * Re-check a driver's saved routines against their affiliation. A routine using a gate they may not
   * use (or whose campus endpoint is not a gate) is flagged and generates no rides; one that is fine
   * again is cleared. Routines are never deleted, and rides already created are left alone.
   */
  static async reconcileTemplates(driverId: string | mongoose.Types.ObjectId, session?: mongoose.ClientSession) {
    const user = await User.findById(driverId).select('affiliation').session(session ?? null).lean();
    const templates = await RecurringTemplate.find({
      driverId,
      status: { $in: [TemplateStatus.ACTIVE, TemplateStatus.PAUSED] },
    }).session(session ?? null);
    const flagged: string[] = [];
    const cleared: string[] = [];
    for (const t of templates) {
      const reason = this.templateProblem(t, user?.affiliation);
      if (reason) {
        if (!t.needsAffiliationReview || t.affiliationReviewReason !== reason) {
          t.needsAffiliationReview = true;
          t.affiliationReviewReason = reason;
          await t.save({ session });
          flagged.push(String(t._id));
        }
      } else if (t.needsAffiliationReview) {
        t.needsAffiliationReview = false;
        t.affiliationReviewReason = undefined;
        await t.save({ session });
        cleared.push(String(t._id));
      }
    }
    return { flagged, cleared };
  }

  /** The endpoints of a saved routine (or ride), in the shape assertEndpointsPermitted takes. */
  static endpointsOf(t: any): EndpointInput[] {
    return [
      { coordinates: t.source.location.coordinates, gateId: t.source.gateId },
      { coordinates: t.destination.location.coordinates, gateId: t.destination.gateId },
      ...(t.intermediateStops || []).map((s: any) => ({ coordinates: s.location.coordinates })),
    ];
  }

  /** Whether a saved routine may run for this affiliation, and if not, why (and which gate). */
  static templateCheck(
    t: any,
    affiliation: AffiliationLike | null | undefined,
  ): { problem: null } | { problem: 'gate_unresolved' } | { problem: 'not_permitted'; hit: GateHit } {
    let classes: EndpointClass[];
    try {
      classes = classifyEndpoints(this.endpointsOf(t));
    } catch {
      return { problem: 'gate_unresolved' };
    }
    const res = checkGates(affiliation, gateHits(classes));
    return res.ok ? { problem: null } : { problem: 'not_permitted', hit: res.hit };
  }

  /** null when the routine may run; otherwise why it may not. */
  static templateProblem(t: any, affiliation: AffiliationLike | null | undefined): 'not_permitted' | 'gate_unresolved' | null {
    return this.templateCheck(t, affiliation).problem;
  }

  private static validateReason(reason: unknown): string {
    const r = typeof reason === 'string' ? reason.trim() : '';
    if (r.length < AFFILIATION_REASON_MIN || r.length > AFFILIATION_REASON_MAX) {
      throw ApiError.withCode(
        400,
        `Give a reason of ${AFFILIATION_REASON_MIN}–${AFFILIATION_REASON_MAX} characters (it is kept in the audit log).`,
        'REASON_REQUIRED',
      );
    }
    return r;
  }

  private static async loadTarget(targetId: string) {
    if (!mongoose.isValidObjectId(targetId)) throw new ApiError(404, 'User not found');
    const target = await User.findById(targetId).select('role affiliation fullName');
    if (!target) throw new ApiError(404, 'User not found');
    if (target.role === UserRole.ADMIN) {
      throw ApiError.withCode(400, 'Campus access applies to students and drivers, not admin accounts.', 'AFFILIATION_TARGET_INVALID');
    }
    return target;
  }

  /** Reviewer assignment: verified, source admin, with a reason. Audited; pushed to the person live. */
  static async assign(
    actorId: string,
    targetId: string,
    input: { campusIds?: unknown; instituteCode?: unknown; reason?: unknown },
    meta: { ipAddress?: string; userAgent?: string } = {},
  ) {
    const reason = this.validateReason(input.reason);
    const campusIds = Array.isArray(input.campusIds) ? [...new Set(input.campusIds.map(String))] : [];
    if (campusIds.length < 1 || campusIds.length > MAX_CAMPUSES) {
      throw ApiError.withCode(400, `Choose 1–${MAX_CAMPUSES} campuses.`, 'UNKNOWN_CAMPUS');
    }
    for (const id of campusIds) {
      if (!findCampus(id)) throw ApiError.withCode(400, `Unknown campus "${id}".`, 'UNKNOWN_CAMPUS');
    }
    let instituteCode: string | undefined;
    if (input.instituteCode !== undefined && input.instituteCode !== null && input.instituteCode !== '') {
      const code = resolveInstituteCode(input.instituteCode);
      if (!code) throw ApiError.withCode(400, 'Unknown institute.', 'UNKNOWN_INSTITUTE');
      const allowed = campusesForInstitute(code);
      if (!campusIds.every((id) => allowed.includes(id))) {
        throw ApiError.withCode(400, 'That campus does not belong to the chosen institute.', 'CAMPUS_NOT_IN_INSTITUTE');
      }
      instituteCode = code;
    }
    const target = await this.loadTarget(targetId);
    const previous = affiliationStatusOf(target.affiliation);
    const affiliation = {
      status: 'verified' as const,
      campusIds,
      ...(instituteCode ? { instituteCode } : {}),
      source: 'admin' as const,
      reviewedBy: new mongoose.Types.ObjectId(actorId),
      reason,
      at: new Date(),
    };
    const templates = await inTransaction(async (session) => {
      await User.updateOne({ _id: target._id }, { $set: { affiliation } }, { session });
      const res = await this.reconcileTemplates(target._id, session);
      await AuditLog.create(
        [
          {
            adminId: new mongoose.Types.ObjectId(actorId),
            action: 'AFFILIATION_ASSIGNED',
            targetType: 'USER',
            targetId: String(target._id),
            reason,
            metadata: { campusIds, instituteCode: instituteCode ?? null, previousStatus: previous, ...res },
            ipAddress: meta.ipAddress || '',
            userAgent: meta.userAgent || '',
          },
        ],
        { session },
      );
      return res;
    });
    const payload = notifyUser(String(target._id), affiliation);
    const names = payload.campusNames.join(', ');
    await publishInApp(String(target._id), 'Campus access confirmed', `A reviewer confirmed you for ${names}. You can now use its gates.`);
    await this.generateCleared(templates.cleared);
    return { affiliation: payload, templates };
  }

  /**
   * Reviewer decision against: a pending request is rejected, or a verified affiliation is revoked.
   * Becomes unassigned with source 'admin', so a later roster sync cannot silently undo it.
   * scope 'request' on a verified person rejects only their request for another campus: what they
   * are confirmed for stays.
   */
  static async clear(
    actorId: string,
    targetId: string,
    input: { reason?: unknown; scope?: unknown },
    meta: { ipAddress?: string; userAgent?: string } = {},
  ) {
    const reason = this.validateReason(input.reason);
    if (input.scope !== undefined && input.scope !== 'request' && input.scope !== 'affiliation') {
      throw new ApiError(400, "scope must be 'request' or 'affiliation'");
    }
    const target = await this.loadTarget(targetId);
    const previous = affiliationStatusOf(target.affiliation);
    if (input.scope === 'request' && previous === 'verified') {
      return this.rejectRequestOnly(actorId, target, reason, meta);
    }
    const action = previous === 'verified' ? 'AFFILIATION_REVOKED' : 'AFFILIATION_REQUEST_REJECTED';
    const affiliation = {
      status: 'unassigned' as const,
      campusIds: [] as string[],
      source: 'admin' as const,
      reviewedBy: new mongoose.Types.ObjectId(actorId),
      reason,
      at: new Date(),
    };
    const templates = await inTransaction(async (session) => {
      await User.updateOne({ _id: target._id }, { $set: { affiliation } }, { session });
      const res = await this.reconcileTemplates(target._id, session);
      await AuditLog.create(
        [
          {
            adminId: new mongoose.Types.ObjectId(actorId),
            action,
            targetType: 'USER',
            targetId: String(target._id),
            reason,
            metadata: { previousStatus: previous, previousCampusIds: target.affiliation?.campusIds ?? [], ...res },
            ipAddress: meta.ipAddress || '',
            userAgent: meta.userAgent || '',
          },
        ],
        { session },
      );
      return res;
    });
    const payload = notifyUser(String(target._id), affiliation);
    await publishInApp(
      String(target._id),
      previous === 'verified' ? 'Campus access withdrawn' : 'Campus access not confirmed',
      `A reviewer did not confirm your campus access: ${reason}`,
    );
    return { affiliation: payload, templates, action };
  }

  /** A verified person's request for another campus is rejected; their confirmed campuses stay. */
  private static async rejectRequestOnly(
    actorId: string,
    target: { _id: mongoose.Types.ObjectId; affiliation?: any },
    reason: string,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const requested = target.affiliation?.requested;
    if (!requested?.at) {
      throw ApiError.withCode(400, 'This person has no campus request waiting.', 'NO_PENDING_REQUEST');
    }
    await inTransaction(async (session) => {
      await User.updateOne({ _id: target._id, 'affiliation.status': 'verified' }, { $unset: { 'affiliation.requested': 1 } }, { session });
      await AuditLog.create(
        [
          {
            adminId: new mongoose.Types.ObjectId(actorId),
            action: 'AFFILIATION_REQUEST_REJECTED',
            targetType: 'USER',
            targetId: String(target._id),
            reason,
            metadata: {
              scope: 'request',
              previousStatus: 'verified',
              campusIds: target.affiliation?.campusIds ?? [],
              requested: { campusId: requested.campusId ?? null, gateId: requested.gateId ?? null, via: requested.via ?? null },
            },
            ipAddress: meta.ipAddress || '',
            userAgent: meta.userAgent || '',
          },
        ],
        { session },
      );
    });
    const current = (await User.findById(target._id).select('affiliation').lean())?.affiliation;
    const payload = notifyUser(String(target._id), current ?? {});
    const campus = requested.campusId ? findCampus(requested.campusId)?.name ?? requested.campusId : 'that campus';
    await publishInApp(
      String(target._id),
      'Campus request not approved',
      `A reviewer did not approve your request for ${campus}: ${reason}. Your confirmed campus is unchanged.`,
    );
    return { affiliation: payload, templates: { flagged: [] as string[], cleared: [] as string[] }, action: 'AFFILIATION_REQUEST_REJECTED' as const };
  }

  /** Routines that became valid again: catch up their rolling window (best effort, after commit). */
  private static async generateCleared(templateIds: string[]) {
    if (!templateIds.length) return;
    try {
      const { RecurringTemplateService } = await import('./recurringTemplate.service.js');
      for (const id of templateIds) {
        const t = await RecurringTemplate.findById(id);
        if (t) await RecurringTemplateService.generateOccurrencesForTemplate(t);
      }
    } catch (err: any) {
      logger.warn(`[Affiliation] catch-up generation failed: ${err?.message}`);
    }
  }

  /**
   * Roster → affiliation. For every account that HOLDS a roster record (student ID roster-/reviewer-
   * verified, or a reviewer-approved driver profile) whose record carries a known institute: verified,
   * source roster. Never overwrites a reviewer decision (source admin). Returns how many changed.
   */
  static async syncFromRoster(scope: { rosterIds?: mongoose.Types.ObjectId[]; userIds?: (string | mongoose.Types.ObjectId)[] } = {}) {
    const holds = new Map<string, mongoose.Types.ObjectId>();
    const userFilter: Record<string, any> = {
      'studentVerification.status': { $in: ['roster_verified', 'admin_verified'] },
      'studentVerification.rosterRecordId': scope.rosterIds ? { $in: scope.rosterIds } : { $exists: true },
    };
    if (scope.userIds) userFilter._id = { $in: scope.userIds };
    for (const u of await User.find(userFilter).select('studentVerification.rosterRecordId').lean()) {
      if (u.studentVerification?.rosterRecordId) holds.set(String(u._id), u.studentVerification.rosterRecordId);
    }
    const profileFilter: Record<string, any> = {
      verificationStatus: VerificationLifecycleStatus.VERIFIED,
      reviewedBy: { $exists: true, $ne: null },
      studentMasterRecordId: scope.rosterIds ? { $in: scope.rosterIds } : { $exists: true, $ne: null },
    };
    if (scope.userIds) profileFilter.userId = { $in: scope.userIds };
    for (const p of await DriverProfile.find(profileFilter).select('userId studentMasterRecordId').lean()) {
      const key = String(p.userId);
      if (!holds.has(key) && p.studentMasterRecordId) holds.set(key, p.studentMasterRecordId);
    }
    if (!holds.size) return 0;

    const records = await StudentMaster.find({ _id: { $in: [...holds.values()] } }).select('instituteCode').lean();
    const byId = new Map(records.map((r) => [String(r._id), r]));
    let updated = 0;
    for (const [userId, rosterId] of holds) {
      const code = resolveInstituteCode(byId.get(String(rosterId))?.instituteCode);
      const campusIds = code ? campusesForInstitute(code) : [];
      if (!code || !campusIds.length) continue;
      const affiliation = { status: 'verified' as const, source: 'roster' as const, instituteCode: code, campusIds, rosterRecordId: rosterId, at: new Date() };
      const res = await User.updateOne(
        {
          _id: userId,
          'affiliation.source': { $ne: 'admin' },
          $nor: [{ 'affiliation.status': 'verified', 'affiliation.source': 'roster', 'affiliation.instituteCode': code, 'affiliation.campusIds': campusIds }],
        },
        { $set: { affiliation } },
      );
      if (res.modifiedCount > 0) {
        updated++;
        const templates = await this.reconcileTemplates(userId).catch((err) => {
          logger.warn(`[Affiliation] reconcile after roster sync: ${err?.message}`);
          return null;
        });
        notifyUser(userId, affiliation);
        if (templates) await this.generateCleared(templates.cleared);
      }
    }
    return updated;
  }

  /** Best-effort roster sync for one account (after an ID or driver approval). Never throws. */
  static async syncUserFromRoster(userId: string | mongoose.Types.ObjectId): Promise<void> {
    try {
      await this.syncFromRoster({ userIds: [userId] });
    } catch (err: any) {
      logger.warn(`[Affiliation] roster sync for ${userId} failed: ${err?.message}`);
    }
  }

  /**
   * M6 will call this for passengers. any_lj (default) admits everyone; same_campus / same_institute
   * need a verified passenger whose campus / institute matches the ride's.
   */
  static passengerPolicyDecision(
    passenger: AffiliationLike | null | undefined,
    ride: { campusId?: string; instituteCode?: string },
  ): { ok: true } | { ok: false; code: 'AFFILIATION_PENDING' | 'INSTITUTE_POLICY_MISMATCH' } {
    const policy = passengerInstitutePolicy();
    if (policy === 'any_lj') return { ok: true };
    if (affiliationStatusOf(passenger) !== 'verified') return { ok: false, code: 'AFFILIATION_PENDING' };
    if (policy === 'same_campus') {
      return ride.campusId && (passenger?.campusIds ?? []).includes(ride.campusId) ? { ok: true } : { ok: false, code: 'INSTITUTE_POLICY_MISMATCH' };
    }
    return ride.instituteCode && passenger?.instituteCode === ride.instituteCode ? { ok: true } : { ok: false, code: 'INSTITUTE_POLICY_MISMATCH' };
  }

  /**
   * The reviewer "exceptions" queue (A4): derived from the records themselves, so repeated 409s cannot
   * create duplicates. No document URLs and no OCR data.
   */
  static async listExceptions(params: { kind?: unknown; page?: unknown; limit?: unknown }) {
    const KINDS = ['id_review', 'driver_review', 'affiliation_pending', 'reupload_required'] as const;
    type Kind = (typeof KINDS)[number];
    const kind = (typeof params.kind === 'string' && params.kind) || 'all';
    if (kind !== 'all' && !(KINDS as readonly string[]).includes(kind)) {
      throw new ApiError(400, `kind must be all or one of: ${KINDS.join(', ')}`);
    }
    const page = Math.max(1, Math.min(10000, Math.floor(Number(params.page)) || 1));
    const limit = Math.max(1, Math.min(100, Math.floor(Number(params.limit)) || 25));

    const idReview = { role: { $ne: UserRole.ADMIN }, 'studentVerification.status': 'pending' };
    const driverReview = {
      verificationStatus: { $in: [VerificationLifecycleStatus.MANUAL_REVIEW, VerificationLifecycleStatus.UNDER_REVIEW] },
      revokedAt: { $exists: false },
    };
    const affiliationPending = {
      role: { $ne: UserRole.ADMIN },
      $or: [{ 'affiliation.status': 'pending' }, { 'affiliation.requested.at': { $exists: true } }],
    };
    const reuploadDriver = {
      verificationStatus: VerificationLifecycleStatus.DETAILS_CONFIRMATION,
      rejectionReason: { $nin: ['', null] },
      revokedAt: { $exists: false },
    };
    const reuploadStudent = { role: { $ne: UserRole.ADMIN }, 'studentVerification.status': 'rejected' };

    const counts = {
      id_review: await User.countDocuments(idReview),
      driver_review: await DriverProfile.countDocuments(driverReview),
      affiliation_pending: await User.countDocuments(affiliationPending),
      reupload_required: (await DriverProfile.countDocuments(reuploadDriver)) + (await User.countDocuments(reuploadStudent)),
    };

    const want = (k: Kind) => kind === 'all' || kind === k;
    const take = page * limit; // enough rows from each source to fill this page after merging
    const userBasics = 'fullName email role';
    const items: Array<{ kind: Kind; id: string; userId: string; fullName: string; email: string; role: string; since: Date; detail: Record<string, unknown> }> = [];

    if (want('id_review')) {
      for (const u of await User.find(idReview).select(`${userBasics} studentVerification.at updatedAt`).sort({ 'studentVerification.at': 1 }).limit(take).lean()) {
        items.push({ kind: 'id_review', id: `id:${u._id}`, userId: String(u._id), fullName: u.fullName, email: u.email, role: u.role, since: u.studentVerification?.at ?? u.updatedAt, detail: {} });
      }
    }
    const profileRows = async (filter: Record<string, any>, k: Kind) => {
      const rows = await DriverProfile.find(filter).select('userId verificationStatus rejectionReason updatedAt').sort({ updatedAt: 1 }).limit(take).lean();
      const users = await User.find({ _id: { $in: rows.map((r) => r.userId) } }).select(userBasics).lean();
      const byId = new Map(users.map((u) => [String(u._id), u]));
      for (const r of rows) {
        const u = byId.get(String(r.userId));
        if (!u) continue;
        items.push({
          kind: k,
          id: `driver:${r._id}`,
          userId: String(u._id),
          fullName: u.fullName,
          email: u.email,
          role: u.role,
          since: r.updatedAt,
          detail: { what: 'driver_documents', driverProfileId: String(r._id), verificationStatus: r.verificationStatus, ...(k === 'reupload_required' ? { reason: r.rejectionReason } : {}) },
        });
      }
    };
    if (want('driver_review')) await profileRows(driverReview, 'driver_review');
    if (want('reupload_required')) {
      await profileRows(reuploadDriver, 'reupload_required');
      for (const u of await User.find(reuploadStudent)
        .select(`${userBasics} studentVerification.reason studentVerification.at updatedAt`)
        .sort({ 'studentVerification.at': 1, _id: 1 })
        .limit(take)
        .lean()) {
        items.push({ kind: 'reupload_required', id: `id:${u._id}`, userId: String(u._id), fullName: u.fullName, email: u.email, role: u.role, since: u.studentVerification?.at ?? u.updatedAt ?? new Date(0), detail: { what: 'student_id', reason: u.studentVerification?.reason ?? '' } });
      }
    }
    if (want('affiliation_pending')) {
      const rows = await User.find(affiliationPending)
        .select(`${userBasics} affiliation studentVerification.status studentVerification.rosterRecordId updatedAt`)
        .sort({ 'affiliation.requested.at': 1 })
        .limit(take)
        .lean();
      const rosterIds = rows.map((u) => u.studentVerification?.rosterRecordId).filter(Boolean);
      const rosters = await StudentMaster.find({ _id: { $in: rosterIds } }).select('instituteCode').lean();
      const rosterById = new Map(rosters.map((r) => [String(r._id), r]));
      for (const u of rows) {
        const a = u.affiliation;
        const req = a?.requested;
        const hit = req?.gateId ? findGate(req.gateId) : undefined;
        const rosterId = u.studentVerification?.rosterRecordId;
        const rosterLinked = Boolean(rosterId && ['roster_verified', 'admin_verified'].includes(String(u.studentVerification?.status)));
        items.push({
          kind: 'affiliation_pending',
          id: `affiliation:${u._id}`,
          userId: String(u._id),
          fullName: u.fullName,
          email: u.email,
          role: u.role,
          since: req?.at ?? a?.at ?? u.updatedAt,
          detail: {
            status: affiliationStatusOf(a),
            permittedCampusIds: permittedCampuses(a),
            instituteCode: a?.instituteCode ?? null,
            requested: req
              ? {
                  campusId: req.campusId ?? null,
                  campusName: req.campusId ? findCampus(req.campusId)?.name ?? req.campusId : null,
                  gateId: req.gateId ?? null,
                  gateName: hit?.gate.name ?? req.gateId ?? null,
                  via: req.via ?? null,
                  at: req.at ?? null,
                }
              : null,
            rosterLinked,
            rosterInstituteCode: rosterLinked ? rosterById.get(String(rosterId))?.instituteCode ?? null : null,
          },
        });
      }
    }

    items.sort((a, b) => new Date(a.since).getTime() - new Date(b.since).getTime());
    const total = kind === 'all' ? Object.values(counts).reduce((s, n) => s + n, 0) : counts[kind as Kind];
    return { counts, items: items.slice((page - 1) * limit, page * limit), page, limit, total };
  }
}
