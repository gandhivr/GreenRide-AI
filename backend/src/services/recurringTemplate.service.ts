import mongoose from 'mongoose';
import { RecurringTemplate, IRecurringTemplate, TemplateStatus } from '../models/recurringTemplate.model.js';
import { Ride, RideStatus, type IRide } from '../models/ride.model.js';
import { Booking, BookingStatus } from '../models/booking.model.js';
import { CommuteSession } from '../models/commuteSession.model.js';
import { RideRequest } from '../models/rideRequest.model.js';
import { DriverProfile, VerificationLifecycleStatus } from '../models/driverProfile.model.js';
import { Vehicle } from '../models/vehicle.model.js';
import { ApiError } from '../utils/ApiError.util.js';
import { logger } from '../config/logger.js';
import { RideAlertService } from './rideAlert.service.js';
import { AffiliationService } from './affiliation.service.js';
import { closeWaitingRequests } from './rideExecution.service.js';
import { User } from '../models/user.model.js';
import { findGate, getCampusConfig, distanceM, type EndpointClass } from '../config/campus.js';
import { LIVE_COMMUTE } from '../config/liveCommute.js';
import { snapToGrid } from './liveEligibility.js';
import type { IRideLocation } from '../models/ride.model.js';

/** For lists of rides still to come: a skipped or cancelled day is not one of them. */
const NOT_OVER = { $nin: [RideStatus.CANCELLED, RideStatus.EXPIRED, RideStatus.COMPLETED] };

/** A saved home this close to a public meeting point is that meeting point (the form's chips send its coordinates). */
const MEETING_POINT_MATCH_M = 50;
/** "Home area near <place>" only when a public place is this close; otherwise just "Home area (approx.)". */
const AREA_LABEL_MAX_M = 1500;

/**
 * N64: what students may see of a saved commute's home end. The template keeps what the driver saved
 * (only the driver reads it back); every scheduled ride generated from it gets either the public
 * meeting point the driver chose, by its public name, or a ~500 m home area - the same grid point going
 * online uses, so live reuse keeps matching. The typed address is never copied: it may be a street address.
 */
export function publicHomeEnd(loc: IRideLocation): IRideLocation {
  const c = loc?.location?.coordinates;
  if (!loc || loc.gateId || !Array.isArray(c) || c.length !== 2) return loc;
  const point = { lng: Number(c[0]), lat: Number(c[1]) };
  if (!Number.isFinite(point.lng) || !Number.isFinite(point.lat)) return loc;
  let nearest: { name: string; lat: number; lng: number; d: number } | null = null;
  for (const m of getCampusConfig().meetingPoints) {
    const d = distanceM(point, m);
    if (!nearest || d < nearest.d) nearest = { name: m.name, lat: m.lat, lng: m.lng, d };
  }
  if (nearest && nearest.d <= MEETING_POINT_MATCH_M) {
    return { address: nearest.name, location: { type: 'Point', coordinates: [nearest.lng, nearest.lat] } };
  }
  return {
    address: nearest && nearest.d <= AREA_LABEL_MAX_M ? `Home area near ${nearest.name}` : 'Home area (approx.)',
    location: { type: 'Point', coordinates: snapToGrid([point.lng, point.lat], LIVE_COMMUTE.homeSnapM) },
  };
}

/**
 * N64: the public shape of a routine, in its morning direction. The home end is the source, or the
 * destination when the source is a campus gate; it becomes `publicHomeEnd`. Route points and stops
 * inside the home area are left out (they would give the exact home away); the rest is kept.
 */
export function publicRoutine(t: Pick<IRecurringTemplate, 'source' | 'destination' | 'intermediateStops' | 'coordinates'>) {
  const homeAtStart = !t.source?.gateId;
  const homeLoc = homeAtStart ? t.source : t.destination;
  const c = homeLoc?.location?.coordinates;
  const home =
    !homeLoc?.gateId && Array.isArray(c) && c.length === 2 && c.every((n) => Number.isFinite(Number(n)))
      ? { lng: Number(c[0]), lat: Number(c[1]) }
      : null;
  const outsideHomeArea = (p: unknown) => {
    if (!home) return true;
    if (!Array.isArray(p) || p.length !== 2) return false;
    return distanceM(home, { lng: Number(p[0]), lat: Number(p[1]) }) > LIVE_COMMUTE.homeSnapM;
  };
  const homeEnd = home ? publicHomeEnd(homeLoc) : homeLoc;
  const intermediateStops = [...(t.intermediateStops || [])]
    .filter((s) => outsideHomeArea(s?.location?.coordinates))
    .sort((a, b) => a.stopOrder - b.stopOrder)
    .map((s, i) => ({ name: s.name, location: s.location, stopOrder: i + 1 }));
  const coordinates = (t.coordinates || []).filter(outsideHomeArea);
  return {
    source: homeAtStart ? homeEnd : t.source,
    destination: homeAtStart ? t.destination : homeEnd,
    intermediateStops,
    coordinates,
  };
}

/** A campus endpoint is stored with the gate's own coordinates and id (never the client's copy). */
function canonicalise(loc: any, cls: EndpointClass | undefined) {
  if (!loc || !cls || cls.kind !== 'gate') return loc;
  return {
    ...loc,
    address: loc.address?.trim() || cls.gate.name,
    location: { type: 'Point' as const, coordinates: [cls.gate.lng, cls.gate.lat] as [number, number] },
    gateId: cls.gate.id,
  };
}

const finite = (v: unknown) => (v === null || v === undefined || v === '' ? NaN : Number(v));

export const ROLLING_WINDOW_DAYS = 14;
export const MAX_SERIES_DAYS = 60;

export class RecurringTemplateService {
  /**
   * Verify driver eligibility and vehicle approval
   */
  private static async requireActiveDriverAndVehicle(driverId: string, vehicleId: string) {
    const profile = await DriverProfile.findOne({
      userId: driverId,
      verificationStatus: VerificationLifecycleStatus.VERIFIED,
    });
    if (!profile) {
      throw new ApiError(403, 'Only verified drivers can configure recurring commute templates');
    }

    const vehicle = await Vehicle.findOne({
      _id: vehicleId,
      userId: driverId,
      verificationStatus: 'approved',
      rcVerificationStatus: 'approved',
    });
    if (!vehicle) {
      throw new ApiError(400, 'Selected vehicle is not approved or not owned by you');
    }

    return { profile, vehicle };
  }

  /**
   * Create a recurring commute template and generate its initial rolling window
   */
  static async createTemplate(
    driverId: string,
    data: {
      name: string;
      vehicleId: string;
      source: any;
      destination: any;
      intermediateStops?: any[];
      coordinates?: [number, number][];
      daysOfWeek: number[]; // 0=Sun, 1=Mon, ..., 6=Sat
      departureTime: string; // HH:mm
      returnDepartureTime?: string; // HH:mm
      commuteType?: 'morning' | 'evening' | 'both';
      maxPickupRadiusMeters?: number;
      maxRouteDeviationKm?: number;
      preferredPickupAreas?: string[];
      estimatedDistance?: number;
      estimatedDuration?: number;
      availableSeats: number;
      pricePerSeat?: number;
      startDate: string | Date;
      endDate: string | Date;
      allowWomenOnly?: boolean;
      allowLuggage?: boolean;
      helmetAvailable?: boolean;
      musicPreference?: string;
      rideVisibility?: string;
    }
  ): Promise<{ template: IRecurringTemplate; generatedRidesCount: number }> {
    const { profile, vehicle } = await this.requireActiveDriverAndVehicle(driverId, data.vehicleId);

    if (data.availableSeats > vehicle.seatCapacity) {
      throw new ApiError(
        400,
        `Available seats (${data.availableSeats}) cannot exceed vehicle capacity (${vehicle.seatCapacity})`
      );
    }

    const start = new Date(data.startDate);
    const end = new Date(data.endDate);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      throw new ApiError(400, 'Invalid startDate or endDate provided');
    }

    if (end < start) {
      throw new ApiError(400, 'endDate must be after startDate');
    }

    const seriesDurationDays = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
    if (seriesDurationDays > MAX_SERIES_DAYS) {
      throw new ApiError(
        400,
        `Recurring series duration (${seriesDurationDays} days) exceeds maximum allowed of ${MAX_SERIES_DAYS} days`
      );
    }

    // M5: a campus endpoint must be a gate of a campus this driver is confirmed for (409 otherwise).
    if (!data.source?.location?.coordinates || !data.destination?.location?.coordinates) {
      throw new ApiError(400, 'A routine needs a start and an end location');
    }
    const classes = await AffiliationService.assertEndpointsPermitted({
      userId: driverId,
      endpoints: [
        { coordinates: data.source.location.coordinates, gateId: data.source.gateId },
        { coordinates: data.destination.location.coordinates, gateId: data.destination.gateId },
        ...(data.intermediateStops || []).map((st: any) => ({ coordinates: st?.location?.coordinates })),
      ],
      via: 'template',
    });
    data.source = canonicalise(data.source, classes[0]);
    data.destination = canonicalise(data.destination, classes[1]);

    const template = await RecurringTemplate.create({
      driverId,
      driverProfileId: profile._id,
      vehicleId: vehicle._id,
      name: data.name.trim(),
      source: data.source,
      destination: data.destination,
      intermediateStops: data.intermediateStops || [],
      coordinates: data.coordinates || [],
      daysOfWeek: data.daysOfWeek,
      departureTime: data.departureTime,
      returnDepartureTime: data.returnDepartureTime,
      commuteType: data.commuteType || (data.returnDepartureTime ? 'both' : 'morning'),
      maxPickupRadiusMeters: data.maxPickupRadiusMeters || 2000,
      maxRouteDeviationKm: data.maxRouteDeviationKm || 3,
      preferredPickupAreas: data.preferredPickupAreas || [],
      estimatedDistance: data.estimatedDistance || 0,
      estimatedDuration: data.estimatedDuration || 0,
      availableSeats: data.availableSeats,
      pricePerSeat: 0, // Free university carpooling
      startDate: start,
      endDate: end,
      allowWomenOnly: data.allowWomenOnly || false,
      allowLuggage: data.allowLuggage !== undefined ? data.allowLuggage : true,
      helmetAvailable: data.helmetAvailable || false,
      musicPreference: (data.musicPreference as any) || 'any',
      rideVisibility: (data.rideVisibility as any) || 'public',
      status: TemplateStatus.ACTIVE,
      skippedDates: [],
      version: 1,
    });

    logger.info(`[RecurringTemplateService] Driver ${driverId} created template ${template._id} (${template.name})`);

    // Generate initial rolling window
    const generated = await this.generateOccurrencesForTemplate(template);

    return { template, generatedRidesCount: generated.length };
  }

  /**
   * Idempotent rolling window generator for a single template
   */
  static async generateOccurrencesForTemplate(template: IRecurringTemplate): Promise<any[]> {
    if (template.status !== TemplateStatus.ACTIVE) {
      return [];
    }
    // M5: a routine waiting for an affiliation review generates nothing (its old rides stay as they are).
    if (template.needsAffiliationReview) {
      return [];
    }

    // Recheck driver and vehicle validity
    const profile = await DriverProfile.findOne({
      userId: template.driverId,
      verificationStatus: VerificationLifecycleStatus.VERIFIED,
    });
    const vehicle = await Vehicle.findOne({
      _id: template.vehicleId,
      verificationStatus: 'approved',
      rcVerificationStatus: 'approved',
    });
    if (!profile || !vehicle) {
      logger.warn(`[RecurringTemplateService] Driver/Vehicle no longer active for template ${template._id}. Pausing template.`);
      template.status = TemplateStatus.PAUSED;
      await template.save();
      return [];
    }

    // M5: re-check the gates against the driver's affiliation; flag (never delete) when not allowed.
    const owner = await User.findById(template.driverId).select('affiliation').lean();
    const check = AffiliationService.templateCheck(template, owner?.affiliation);
    if (check.problem) {
      template.needsAffiliationReview = true;
      template.affiliationReviewReason = check.problem;
      await template.save();
      if (check.problem === 'not_permitted') {
        await AffiliationService.recordRequest(template.driverId, { campusId: check.hit.campus.id, gateId: check.hit.gate.id, via: 'template' });
      }
      logger.warn(`[RecurringTemplateService] Template ${template._id} flagged for affiliation review (${check.problem}); no rides generated.`);
      return [];
    }

    const now = new Date();
    // Current date in Asia/Kolkata
    const kolkataNowString = new Date(now.getTime() + 5.5 * 60 * 60 * 1000).toISOString().split('T')[0];

    const windowEnd = new Date(now.getTime() + ROLLING_WINDOW_DAYS * 24 * 60 * 60 * 1000);
    const effectiveEnd = template.endDate < windowEnd ? template.endDate : windowEnd;
    // N64: students see a home area (or the public meeting point), never the saved home itself.
    const pub = publicRoutine(template);

    const generatedRides: any[] = [];

    // Loop through each calendar day in the rolling window
    let cur = new Date(template.startDate > now ? template.startDate : now);
    while (cur <= effectiveEnd) {
      const year = cur.getFullYear();
      const month = String(cur.getMonth() + 1).padStart(2, '0');
      const day = String(cur.getDate()).padStart(2, '0');
      const dateStr = `${year}-${month}-${day}`;

      const dayOfWeek = cur.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat

      if (template.daysOfWeek.includes(dayOfWeek) && !template.skippedDates.includes(dateStr)) {
        const exception = (template.scheduleExceptions || []).find((e) => e.date === dateStr);
        if (exception?.action === 'skip') {
          cur.setDate(cur.getDate() + 1);
          continue;
        }

        const shouldGenerateMorning = template.commuteType === 'morning' || template.commuteType === 'both' || !template.commuteType;
        const shouldGenerateEvening = (template.commuteType === 'evening' || template.commuteType === 'both') && Boolean(template.returnDepartureTime);

        // 1. Morning Commute Occurrence
        if (shouldGenerateMorning) {
          const morningTimeString = exception?.action === 'custom_time' && exception.customTime ? exception.customTime : template.departureTime;
          const departureIsoString = `${dateStr}T${morningTimeString}:00+05:30`;
          const departureTime = new Date(departureIsoString);

          if (departureTime > now) {
            // Check if occurrence already exists (Idempotent guard)
            const existing = await Ride.findOne({
              recurringTemplateId: template._id,
              occurrenceDate: dateStr,
              commuteType: { $in: ['morning', 'custom'] },
              isDeleted: false,
            });

            if (!existing) {
              try {
                const ride = await Ride.create({
                  driverId: template.driverId,
                  driverProfileId: template.driverProfileId,
                  vehicleId: template.vehicleId,
                  source: pub.source,
                  destination: pub.destination,
                  intermediateStops: pub.intermediateStops,
                  coordinates: pub.coordinates,
                  departureTime,
                  availableSeats: template.availableSeats,
                  bookedSeats: 0,
                  pricePerSeat: 0, // Free university carpooling
                  recurringRide: true,
                  recurringTemplateId: template._id,
                  occurrenceDate: dateStr,
                  commuteType: 'morning',
                  rideStatus: RideStatus.SCHEDULED,
                  rideVisibility: template.rideVisibility,
                  allowWomenOnly: template.allowWomenOnly,
                  allowLuggage: template.allowLuggage,
                  helmetAvailable: template.helmetAvailable,
                  musicPreference: template.musicPreference,
                  estimatedDistance: template.estimatedDistance,
                  estimatedDuration: template.estimatedDuration,
                });

                generatedRides.push(ride);
                logger.info(`[RecurringTemplateService] Generated morning occurrence for template ${template._id} on ${dateStr}`);

                RideAlertService.matchAndNotifyAlerts(ride).catch((err) => {
                  logger.warn(`[RecurringTemplateService] Error dispatching alerts for ride ${ride._id}: ${err.message}`);
                });
              } catch (err: any) {
                if (err.code !== 11000) {
                  logger.error(`[RecurringTemplateService] Error generating morning occurrence on ${dateStr}: ${err.message}`);
                }
              }
            }
          }
        }

        // 2. Evening Commute Occurrence (Return Journey: Destination -> Source)
        if (shouldGenerateEvening && template.returnDepartureTime) {
          const returnIsoString = `${dateStr}T${template.returnDepartureTime}:00+05:30`;
          const returnDepartureTime = new Date(returnIsoString);

          if (returnDepartureTime > now) {
            const existingReturn = await Ride.findOne({
              recurringTemplateId: template._id,
              occurrenceDate: dateStr,
              commuteType: 'evening',
              isDeleted: false,
            });

            if (!existingReturn) {
              try {
                const returnStops = pub.intermediateStops.slice().reverse().map((stop, idx) => ({
                  name: stop.name,
                  location: stop.location,
                  stopOrder: idx + 1,
                }));
                const returnCoordinates = pub.coordinates.slice().reverse();

                const ride = await Ride.create({
                  driverId: template.driverId,
                  driverProfileId: template.driverProfileId,
                  vehicleId: template.vehicleId,
                  source: pub.destination, // Flipped: College -> Home
                  destination: pub.source,
                  intermediateStops: returnStops,
                  coordinates: returnCoordinates,
                  departureTime: returnDepartureTime,
                  availableSeats: template.availableSeats,
                  bookedSeats: 0,
                  pricePerSeat: 0, // Free university carpooling
                  recurringRide: true,
                  recurringTemplateId: template._id,
                  occurrenceDate: dateStr,
                  commuteType: 'evening',
                  rideStatus: RideStatus.SCHEDULED,
                  rideVisibility: template.rideVisibility,
                  allowWomenOnly: template.allowWomenOnly,
                  allowLuggage: template.allowLuggage,
                  helmetAvailable: template.helmetAvailable,
                  musicPreference: template.musicPreference,
                  estimatedDistance: template.estimatedDistance,
                  estimatedDuration: template.estimatedDuration,
                });

                generatedRides.push(ride);
                logger.info(`[RecurringTemplateService] Generated evening occurrence for template ${template._id} on ${dateStr}`);

                RideAlertService.matchAndNotifyAlerts(ride).catch((err) => {
                  logger.warn(`[RecurringTemplateService] Error dispatching alerts for return ride ${ride._id}: ${err.message}`);
                });
              } catch (err: any) {
                if (err.code !== 11000) {
                  logger.error(`[RecurringTemplateService] Error generating evening occurrence on ${dateStr}: ${err.message}`);
                }
              }
            }
          }
        }
      }

      cur.setDate(cur.getDate() + 1);
    }

    template.lastGeneratedThrough = new Date(effectiveEnd.getTime() + 5.5 * 60 * 60 * 1000).toISOString().split('T')[0];
    await template.save();

    return generatedRides;
  }

  /**
   * Run rolling window generation for all active templates
   */
  static async runRollingGeneratorJob(): Promise<number> {
    const activeTemplates = await RecurringTemplate.find({ status: TemplateStatus.ACTIVE, needsAffiliationReview: { $ne: true } });
    let totalGenerated = 0;
    for (const t of activeTemplates) {
      const rides = await this.generateOccurrencesForTemplate(t);
      totalGenerated += rides.length;
    }
    return totalGenerated;
  }

  /**
   * Automatically start background periodic commute generation and run startup catchup
   */
  static startRecurringCommuteScheduler(intervalMs = 6 * 60 * 60 * 1000) {
    this.runRollingGeneratorJob()
      .then((count) => {
        logger.info(`[RecurringScheduler] Startup sync complete: processed templates, generated ${count} upcoming commute ride(s).`);
      })
      .catch((err) => {
        logger.error('[RecurringScheduler] Startup generation failed:', err);
      });

    const timer = setInterval(() => {
      this.runRollingGeneratorJob()
        .then((count) => {
          logger.info(`[RecurringScheduler] Periodic sync complete: generated ${count} upcoming commute ride(s).`);
        })
        .catch((err) => {
          logger.error('[RecurringScheduler] Periodic generation failed:', err);
        });
    }, intervalMs);

    if (timer.unref) {
      timer.unref();
    }
    return timer;
  }

  /**
   * Get all recurring templates for a driver
   */
  static async getMyTemplates(driverId: string): Promise<IRecurringTemplate[]> {
    return RecurringTemplate.find({ driverId }).sort({ createdAt: -1 });
  }

  /**
   * Get template by ID with ownership check
   */
  static async getTemplateById(driverId: string, templateId: string): Promise<IRecurringTemplate> {
    if (!mongoose.isValidObjectId(templateId)) {
      throw new ApiError(400, 'Invalid template ID');
    }
    const template = await RecurringTemplate.findOne({ _id: templateId, driverId });
    if (!template) {
      throw new ApiError(404, 'Recurring template not found');
    }
    return template;
  }

  /**
   * Pause a template
   */
  static async pauseTemplate(driverId: string, templateId: string): Promise<IRecurringTemplate> {
    const template = await this.getTemplateById(driverId, templateId);
    template.status = TemplateStatus.PAUSED;
    await template.save();
    logger.info(`[RecurringTemplateService] Template ${templateId} paused by driver ${driverId}`);
    return template;
  }

  /**
   * Resume a paused template
   */
  static async resumeTemplate(driverId: string, templateId: string): Promise<IRecurringTemplate> {
    const template = await this.getTemplateById(driverId, templateId);
    // M5: resuming re-checks the gates (400 for a campus point that is not a gate, 409 when not confirmed).
    await AffiliationService.assertEndpointsPermitted({ userId: driverId, endpoints: AffiliationService.endpointsOf(template), via: 'resume' });
    template.status = TemplateStatus.ACTIVE;
    template.needsAffiliationReview = false;
    template.affiliationReviewReason = undefined;
    await template.save();
    // Catch up rolling window
    await this.generateOccurrencesForTemplate(template);
    logger.info(`[RecurringTemplateService] Template ${templateId} resumed by driver ${driverId}`);
    return template;
  }

  /**
   * Skip a specific occurrence date
   */
  static async skipDate(driverId: string, templateId: string, dateStr: string): Promise<IRecurringTemplate> {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      throw new ApiError(400, 'dateStr must be in YYYY-MM-DD format');
    }
    const template = await this.getTemplateById(driverId, templateId);

    if (!template.skippedDates.includes(dateStr)) {
      template.skippedDates.push(dateStr);
      await template.save();
    }

    // If an unbooked occurrence already exists for this date, cancel it (never one that has started or finished)
    const existingRide = await Ride.findOne({
      recurringTemplateId: template._id,
      occurrenceDate: dateStr,
      rideStatus: { $in: [RideStatus.UPCOMING, RideStatus.SCHEDULED] },
      isDeleted: false,
    });

    if (existingRide) {
      const activeBookings = await Booking.countDocuments({
        rideId: existingRide._id,
        bookingStatus: { $in: [BookingStatus.CONFIRMED, BookingStatus.ONGOING] },
      });
      if (activeBookings === 0) {
        existingRide.rideStatus = RideStatus.CANCELLED;
        await existingRide.save();
        await closeWaitingRequests(existingRide);
        logger.info(`[RecurringTemplateService] Cancelled unbooked ride ${existingRide._id} for skipped date ${dateStr}`);
      } else {
        logger.warn(`[RecurringTemplateService] Skipped date ${dateStr} has ${activeBookings} active bookings. Ride preserved under standard lifecycle.`);
      }
    }

    return template;
  }

  /**
   * Get all active future occurrences for a template
   */
  static async getTemplateOccurrences(driverId: string, templateId: string): Promise<any[]> {
    const template = await this.getTemplateById(driverId, templateId);
    return Ride.find({
      recurringTemplateId: template._id,
      departureTime: { $gte: new Date() },
      isDeleted: false,
    }).sort({ departureTime: 1 });
  }

  /**
   * Delete / Cancel recurring template and cancel unbooked future occurrences
   */
  static async cancelTemplate(driverId: string, templateId: string): Promise<void> {
    const template = await this.getTemplateById(driverId, templateId);
    template.status = TemplateStatus.CANCELLED;
    await template.save();

    // Cancel future unbooked occurrences
    const futureRides = await Ride.find({
      recurringTemplateId: template._id,
      departureTime: { $gte: new Date() },
      rideStatus: RideStatus.SCHEDULED,
      isDeleted: false,
    });

    for (const r of futureRides) {
      const bookingsCount = await Booking.countDocuments({
        rideId: r._id,
        bookingStatus: { $in: [BookingStatus.CONFIRMED, BookingStatus.ONGOING] },
      });
      if (bookingsCount === 0) {
        r.rideStatus = RideStatus.CANCELLED;
        await r.save();
        await closeWaitingRequests(r);
      }
    }

    logger.info(`[RecurringTemplateService] Cancelled template ${templateId} and unbooked future occurrences`);
  }

  /**
   * Save or update driver's Regular Commute Profile
   * Automatically sets up morning and evening recurring journeys
   * and generates upcoming ride availability without daily manual publishing.
   */
  static async saveRegularCommuteProfile(
    driverId: string,
    data: {
      vehicleId: string;
      homeAddress: string;
      homeCoordinates?: [number, number]; // [lng, lat]
      homeLat?: number;
      homeLng?: number;
      collegeAddress?: string;
      collegeCoordinates?: [number, number]; // [lng, lat]
      collegeLat?: number;
      collegeLng?: number;
      morningDepartureTime: string; // HH:mm
      eveningReturnTime?: string; // HH:mm
      daysOfWeek?: number[]; // e.g. [1, 2, 3, 4, 5]
      activeDays?: number[];
      availableSeats: number;
      maxPickupRadiusMeters?: number;
      maxRouteDeviationKm?: number;
      preferredPickupAreas?: string[];
      /** M5: the campus gate chosen in the form (required unless the college point is within 50 m of a gate). */
      collegeGateId?: string;
    }
  ): Promise<{ template: IRecurringTemplate; profile?: any; ridesCreated?: any[]; generatedRidesCount: number; upcomingRides: any[]; bookedRidesKept: number }> {
    const daysOfWeek = (data.daysOfWeek && data.daysOfWeek.length > 0)
      ? data.daysOfWeek
      : (data.activeDays && data.activeDays.length > 0)
      ? data.activeDays
      : [1, 2, 3, 4, 5];

    // N19 / M5: no silent defaults. Without a home point the routine would start somewhere the driver
    // never chose (it used to be Bapunagar); without a gate it would end at a point that is not a gate.
    const homeAddress = typeof data.homeAddress === 'string' ? data.homeAddress.trim() : '';
    const homeCoords: [number, number] | null = Array.isArray(data.homeCoordinates)
      ? data.homeCoordinates
      : Number.isFinite(finite(data.homeLng)) && Number.isFinite(finite(data.homeLat))
      ? [finite(data.homeLng), finite(data.homeLat)]
      : null;
    if (!homeAddress || !homeCoords) {
      throw ApiError.withCode(400, 'Choose your home area or a public meeting point on the map before saving.', 'HOME_LOCATION_REQUIRED');
    }
    const collegeGateId = typeof data.collegeGateId === 'string' && data.collegeGateId.trim() ? data.collegeGateId.trim() : undefined;
    let collegeCoords: [number, number] | null = Array.isArray(data.collegeCoordinates)
      ? data.collegeCoordinates
      : Number.isFinite(finite(data.collegeLng)) && Number.isFinite(finite(data.collegeLat))
      ? [finite(data.collegeLng), finite(data.collegeLat)]
      : null;
    if (!collegeCoords && collegeGateId) {
      const hit = findGate(collegeGateId);
      if (!hit) throw ApiError.withCode(400, 'That campus gate does not exist', 'UNKNOWN_GATE');
      collegeCoords = [hit.gate.lng, hit.gate.lat];
    }
    if (!collegeCoords) {
      throw ApiError.withCode(400, 'Choose the campus gate you commute to.', 'GATE_REQUIRED');
    }

    const now = new Date();
    const startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endDate = new Date(startDate.getTime() + 60 * 24 * 60 * 60 * 1000); // 60 days series

    let template = await RecurringTemplate.findOne({
      driverId,
      status: { $in: [TemplateStatus.ACTIVE, TemplateStatus.PAUSED] },
    });

    const { profile, vehicle } = await this.requireActiveDriverAndVehicle(driverId, data.vehicleId);

    if (data.availableSeats > vehicle.seatCapacity) {
      throw new ApiError(400, `Available seats (${data.availableSeats}) cannot exceed vehicle capacity (${vehicle.seatCapacity})`);
    }

    // M5: the campus end must be a gate, and the driver must be confirmed for its campus - checked
    // before anything is written. A 409 records a pending request for the reviewer queue.
    const endpoints = [{ coordinates: homeCoords }, { coordinates: collegeCoords, gateId: collegeGateId }];
    const preview = AffiliationService.classifyEndpoints(endpoints);
    const campusEnd = preview[1];
    if (campusEnd.kind !== 'gate') {
      throw ApiError.withCode(400, 'Your regular commute must end at a campus gate. Choose one of the gates.', 'GATE_REQUIRED');
    }
    const classes = await AffiliationService.assertEndpointsPermitted({ userId: driverId, endpoints, via: 'template' });
    const source = canonicalise({ address: homeAddress, location: { type: 'Point' as const, coordinates: homeCoords } }, classes[0]);
    const destination = canonicalise(
      { address: campusEnd.gate.name, location: { type: 'Point' as const, coordinates: collegeCoords } },
      classes[1],
    );
    const collegeAddress = destination.address;
    let bookedRidesKept = 0;

    if (template) {
      template.name = 'Daily College Commute';
      template.vehicleId = vehicle._id;
      template.driverProfileId = profile._id;
      template.source = source;
      template.destination = destination;
      template.departureTime = data.morningDepartureTime;
      template.returnDepartureTime = data.eveningReturnTime;
      template.commuteType = data.eveningReturnTime ? 'both' : 'morning';
      template.daysOfWeek = daysOfWeek;
      template.availableSeats = data.availableSeats;
      template.maxPickupRadiusMeters = data.maxPickupRadiusMeters || 2000;
      template.maxRouteDeviationKm = data.maxRouteDeviationKm || 3;
      template.preferredPickupAreas = data.preferredPickupAreas || [];
      template.status = TemplateStatus.ACTIVE;
      template.startDate = startDate;
      template.endDate = endDate;
      template.pricePerSeat = 0;
      template.needsAffiliationReview = false;
      template.affiliationReviewReason = undefined;
      await template.save();
      bookedRidesKept = await this.withdrawOutdatedRides(template);
    } else {
      template = await RecurringTemplate.create({
        driverId,
        driverProfileId: profile._id,
        vehicleId: vehicle._id,
        name: 'Daily College Commute',
        source,
        destination,
        daysOfWeek,
        departureTime: data.morningDepartureTime,
        returnDepartureTime: data.eveningReturnTime,
        commuteType: data.eveningReturnTime ? 'both' : 'morning',
        maxPickupRadiusMeters: data.maxPickupRadiusMeters || 2000,
        maxRouteDeviationKm: data.maxRouteDeviationKm || 3,
        preferredPickupAreas: data.preferredPickupAreas || [],
        availableSeats: data.availableSeats,
        pricePerSeat: 0,
        startDate,
        endDate,
        status: TemplateStatus.ACTIVE,
        skippedDates: [],
        scheduleExceptions: [],
      });
    }

    // Generate upcoming rolling occurrences
    const generated = await this.generateOccurrencesForTemplate(template);
    const upcomingRides = await Ride.find({
      recurringTemplateId: template._id,
      departureTime: { $gte: now },
      rideStatus: NOT_OVER,
      isDeleted: false,
    }).sort({ departureTime: 1 }).limit(10);

    return {
      template,
      profile: {
        homeLocation: {
          address: homeAddress,
          coordinates: source.location.coordinates,
        },
        collegeLocation: {
          address: collegeAddress,
          coordinates: destination.location.coordinates,
          gateId: destination.gateId,
        },
        morningDepartureTime: data.morningDepartureTime,
        eveningReturnTime: data.eveningReturnTime,
        activeDays: daysOfWeek,
        availableSeats: data.availableSeats,
        vehicleId: vehicle._id,
        maxPickupRadiusMeters: data.maxPickupRadiusMeters || 2000,
        maxRouteDeviationKm: data.maxRouteDeviationKm || 3,
        preferredPickupAreas: data.preferredPickupAreas || [],
      },
      ridesCreated: generated,
      generatedRidesCount: generated.length,
      upcomingRides,
      bookedRidesKept,
    };
  }

  /**
   * After the driver changed the routine: rides created before still have the old time, route, vehicle or day.
   * Those nobody booked are taken back, so that the generator creates them again as the routine says now, and
   * students waiting for an answer are told. A booked ride stays as its passenger booked it.
   * Returns how many booked rides stay with the old plan.
   */
  private static async withdrawOutdatedRides(template: IRecurringTemplate): Promise<number> {
    const pub = publicRoutine(template);
    const place = (loc: IRideLocation) => [loc.address, ...loc.location.coordinates].join();
    const fits = (ride: IRide) => {
      const date = ride.occurrenceDate;
      const evening = ride.commuteType === 'evening';
      const custom = template.scheduleExceptions?.find((e) => e.date === date && e.action === 'custom_time')?.customTime;
      const time = evening ? template.returnDepartureTime : custom || template.departureTime;
      const [from, to] = evening ? [pub.destination, pub.source] : [pub.source, pub.destination];
      return (
        Boolean(time) &&
        template.daysOfWeek.includes(new Date(`${date}T00:00:00Z`).getUTCDay()) &&
        ride.departureTime.getTime() === new Date(`${date}T${time}:00+05:30`).getTime() &&
        String(ride.vehicleId) === String(template.vehicleId) &&
        place(ride.source) === place(from) &&
        place(ride.destination) === place(to)
      );
    };

    // A driver who is online right now chose another time for that ride: it is not outdated.
    const online = await CommuteSession.findOne({ driverId: template.driverId, status: 'online' }).select('rideId').lean();
    const waiting = {
      ...(online ? { _id: { $ne: online.rideId } } : {}),
      recurringTemplateId: template._id,
      departureTime: { $gt: new Date() },
      rideStatus: { $in: [RideStatus.UPCOMING, RideStatus.SCHEDULED] },
      isDeleted: false,
    };
    let booked = 0;
    for (const ride of await Ride.find(waiting)) {
      if (fits(ride)) continue;
      // One conditional write: a seat booked at this very moment keeps the ride.
      const { modifiedCount } = await Ride.updateOne(
        { ...waiting, _id: ride._id, bookedSeats: 0 },
        { $set: { rideStatus: RideStatus.CANCELLED, isDeleted: true }, $inc: { __v: 1 } }
      );
      if (modifiedCount) await closeWaitingRequests(ride);
      else booked++;
    }
    // The number of seats changes in place, down to what is already booked. It is the number for this vehicle.
    await Ride.updateMany(
      { ...waiting, vehicleId: template.vehicleId, bookedSeats: { $lte: template.availableSeats } },
      { $set: { availableSeats: template.availableSeats } }
    );
    return booked;
  }

  /**
   * Get active regular commute profile and upcoming offers
   */
  static async getMyCommuteProfile(driverId: string) {
    const template = await RecurringTemplate.findOne({
      driverId,
      status: { $ne: TemplateStatus.CANCELLED },
    }).sort({ updatedAt: -1 });

    if (!template) {
      return { profile: null, template: null, upcomingRides: [] };
    }

    const upcomingRides = await Ride.find({
      recurringTemplateId: template._id,
      departureTime: { $gte: new Date() },
      rideStatus: NOT_OVER,
      isDeleted: false,
    }).sort({ departureTime: 1 }).limit(20);

    return {
      template,
      profile: {
        homeLocation: {
          address: template.source.address,
          coordinates: template.source.location.coordinates,
        },
        collegeLocation: {
          address: template.destination.address,
          coordinates: template.destination.location.coordinates,
          gateId: template.destination.gateId,
        },
        needsAffiliationReview: Boolean(template.needsAffiliationReview),
        affiliationReviewReason: template.affiliationReviewReason ?? null,
        morningDepartureTime: template.departureTime,
        eveningReturnTime: template.returnDepartureTime,
        activeDays: template.daysOfWeek,
        availableSeats: template.availableSeats,
        vehicleId: template.vehicleId,
        maxPickupRadiusMeters: template.maxPickupRadiusMeters || 2000,
        maxRouteDeviationKm: template.maxRouteDeviationKm || 3,
        preferredPickupAreas: template.preferredPickupAreas || [],
      },
      upcomingRides,
    };
  }

  /**
   * Add a schedule exception (e.g. skip a date, or set custom departure time)
   */
  static async addScheduleException(
    driverId: string,
    templateId: string,
    dateStr: string,
    action: 'skip' | 'custom_time',
    customTime?: string
  ): Promise<IRecurringTemplate> {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      throw new ApiError(400, 'dateStr must be in YYYY-MM-DD format');
    }
    const template = await this.getTemplateById(driverId, templateId);

    template.scheduleExceptions = (template.scheduleExceptions || []).filter((e) => e.date !== dateStr);
    template.scheduleExceptions.push({ date: dateStr, action, customTime });

    if (action === 'skip' && !template.skippedDates.includes(dateStr)) {
      template.skippedDates.push(dateStr);
    }
    await template.save();

    // Cancel unbooked rides for skipped date (never one that has started or finished)
    if (action === 'skip') {
      const existingRides = await Ride.find({
        recurringTemplateId: template._id,
        occurrenceDate: dateStr,
        rideStatus: { $in: [RideStatus.UPCOMING, RideStatus.SCHEDULED] },
        isDeleted: false,
      });
      for (const ride of existingRides) {
        const bookings = await Booking.countDocuments({
          rideId: ride._id,
          bookingStatus: { $in: [BookingStatus.CONFIRMED, BookingStatus.ONGOING] },
        });
        if (bookings === 0) {
          ride.rideStatus = RideStatus.CANCELLED;
          await ride.save();
          await closeWaitingRequests(ride);
        }
      }
    }

    return template;
  }
}
