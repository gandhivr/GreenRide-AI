import mongoose from 'mongoose';
import { RecurringTemplate, IRecurringTemplate, TemplateStatus } from '../models/recurringTemplate.model.js';
import { Ride, RideStatus } from '../models/ride.model.js';
import { Booking, BookingStatus } from '../models/booking.model.js';
import { RideRequest } from '../models/rideRequest.model.js';
import { DriverProfile, VerificationLifecycleStatus } from '../models/driverProfile.model.js';
import { Vehicle } from '../models/vehicle.model.js';
import { ApiError } from '../utils/ApiError.util.js';
import { logger } from '../config/logger.js';
import { RideAlertService } from './rideAlert.service.js';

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
      estimatedDistance?: number;
      estimatedDuration?: number;
      availableSeats: number;
      pricePerSeat: number;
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
      estimatedDistance: data.estimatedDistance || 0,
      estimatedDuration: data.estimatedDuration || 0,
      availableSeats: data.availableSeats,
      pricePerSeat: data.pricePerSeat || 0,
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

    const now = new Date();
    // Current date in Asia/Kolkata
    const kolkataNowString = new Date(now.getTime() + 5.5 * 60 * 60 * 1000).toISOString().split('T')[0];

    const windowEnd = new Date(now.getTime() + ROLLING_WINDOW_DAYS * 24 * 60 * 60 * 1000);
    const effectiveEnd = template.endDate < windowEnd ? template.endDate : windowEnd;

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
        // Construct exact departure ISO string in Asia/Kolkata (+05:30)
        const departureIsoString = `${dateStr}T${template.departureTime}:00+05:30`;
        const departureTime = new Date(departureIsoString);

        if (departureTime > now) {
          // Check if occurrence already exists (Idempotent guard)
          const existing = await Ride.findOne({
            recurringTemplateId: template._id,
            occurrenceDate: dateStr,
            isDeleted: false,
          });

          if (!existing) {
            try {
              const ride = await Ride.create({
                driverId: template.driverId,
                driverProfileId: template.driverProfileId,
                vehicleId: template.vehicleId,
                source: template.source,
                destination: template.destination,
                intermediateStops: template.intermediateStops,
                coordinates: template.coordinates,
                departureTime,
                availableSeats: template.availableSeats,
                bookedSeats: 0,
                pricePerSeat: template.pricePerSeat,
                recurringRide: true,
                recurringTemplateId: template._id,
                occurrenceDate: dateStr,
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
              logger.info(`[RecurringTemplateService] Generated occurrence for template ${template._id} on ${dateStr}`);

              // Trigger matching passenger alerts (non-blocking)
              RideAlertService.matchAndNotifyAlerts(ride).catch((err) => {
                logger.warn(`[RecurringTemplateService] Error dispatching alerts for ride ${ride._id}: ${err.message}`);
              });
            } catch (err: any) {
              if (err.code !== 11000) {
                logger.error(`[RecurringTemplateService] Error generating occurrence on ${dateStr}: ${err.message}`);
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
    const activeTemplates = await RecurringTemplate.find({ status: TemplateStatus.ACTIVE });
    let totalGenerated = 0;
    for (const t of activeTemplates) {
      const rides = await this.generateOccurrencesForTemplate(t);
      totalGenerated += rides.length;
    }
    return totalGenerated;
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
    template.status = TemplateStatus.ACTIVE;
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

    // If an unbooked occurrence already exists for this date, cancel it
    const existingRide = await Ride.findOne({
      recurringTemplateId: template._id,
      occurrenceDate: dateStr,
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
      }
    }

    logger.info(`[RecurringTemplateService] Cancelled template ${templateId} and unbooked future occurrences`);
  }
}
