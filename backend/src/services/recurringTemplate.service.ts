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
                  source: template.source,
                  destination: template.destination,
                  intermediateStops: template.intermediateStops,
                  coordinates: template.coordinates,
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
                const returnStops = (template.intermediateStops || []).slice().reverse().map((stop, idx) => ({
                  name: stop.name,
                  location: stop.location,
                  stopOrder: idx + 1,
                }));
                const returnCoordinates = (template.coordinates || []).slice().reverse();

                const ride = await Ride.create({
                  driverId: template.driverId,
                  driverProfileId: template.driverProfileId,
                  vehicleId: template.vehicleId,
                  source: template.destination, // Flipped: College -> Home
                  destination: template.source,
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
    const activeTemplates = await RecurringTemplate.find({ status: TemplateStatus.ACTIVE });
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
    }
  ): Promise<{ template: IRecurringTemplate; profile?: any; ridesCreated?: any[]; generatedRidesCount: number; upcomingRides: any[] }> {
    const defaultCollegeAddress = 'LJ Campus Main Gate, Ahmedabad';
    const defaultCollegeCoords: [number, number] = [72.4888, 22.9975];

    const daysOfWeek = (data.daysOfWeek && data.daysOfWeek.length > 0)
      ? data.daysOfWeek
      : (data.activeDays && data.activeDays.length > 0)
      ? data.activeDays
      : [1, 2, 3, 4, 5];

    const collegeAddress = data.collegeAddress?.trim() || defaultCollegeAddress;
    const homeCoords: [number, number] = data.homeCoordinates || (data.homeLng && data.homeLat ? [data.homeLng, data.homeLat] : [72.6322, 23.0378]);
    const collegeCoords: [number, number] = data.collegeCoordinates || (data.collegeLng && data.collegeLat ? [data.collegeLng, data.collegeLat] : defaultCollegeCoords);

    const source = {
      address: data.homeAddress.trim(),
      location: { type: 'Point' as const, coordinates: homeCoords },
    };

    const destination = {
      address: collegeAddress,
      location: { type: 'Point' as const, coordinates: collegeCoords },
    };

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
      await template.save();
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
      isDeleted: false,
    }).sort({ departureTime: 1 }).limit(10);

    return {
      template,
      profile: {
        homeLocation: {
          address: data.homeAddress.trim(),
          coordinates: homeCoords,
        },
        collegeLocation: {
          address: collegeAddress,
          coordinates: collegeCoords,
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
    };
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
        },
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

    // Cancel unbooked rides for skipped date
    if (action === 'skip') {
      const existingRides = await Ride.find({
        recurringTemplateId: template._id,
        occurrenceDate: dateStr,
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
        }
      }
    }

    return template;
  }
}
