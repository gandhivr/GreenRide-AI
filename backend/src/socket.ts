import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import { verifyAccessToken } from './utils/jwt.util.js';
import { User, IUser, UserRole } from './models/user.model.js';
import { isAccountActive } from './services/accessPolicy.service.js';
import { mustEnrollMfa } from './services/mfa.service.js';
import { SosService } from './services/sos.service.js';
import { sosEnabled } from './config/sos.js';
import { Ride, RideStatus } from './models/ride.model.js';
import { DriverProfile, VerificationLifecycleStatus } from './models/driverProfile.model.js';
import { Booking, BookingStatus } from './models/booking.model.js';
import { Chat, MessageType } from './models/chat.model.js';
import { RideTrackingService } from './services/rideTracking.service.js';
import { logger } from './config/logger.js';
import { isAllowedOrigin } from './config/origins.js';
import { radarDisplayName, coarsenCoordinate } from './utils/privacy.util.js';

export interface AuthenticatedSocket extends Socket {
  user?: IUser;
}

const socketMessageRateLimit = new Map<string, number[]>();
const lastDbSyncMap = new Map<string, number>();
const driverVerifiedCache = new Map<string, { ok: boolean; expiresAt: number }>();
const rideMetaCache = new Map<string, { data: any; expiresAt: number }>();
const SOCKET_META_TTL_MS = 15_000;

function pruneMapIfLarge<K, V>(map: Map<K, V>, maxSize = 2000) {
  if (map.size <= maxSize) return;
  const firstKey = map.keys().next().value;
  if (firstKey !== undefined) map.delete(firstKey);
}

let ioInstance: Server | null = null;

export function getIO(): Server | null {
  return ioInstance;
}

export function initializeSocket(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (isAllowedOrigin(origin)) {
          callback(null, true);
        } else {
          callback(new Error('CORS origin forbidden'), false);
        }
      },
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });
  ioInstance = io;

  // JWT Authentication Middleware for Socket Handshake
  io.use(async (socket: AuthenticatedSocket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers.authorization &&
        socket.handshake.headers.authorization.startsWith('Bearer')
          ? socket.handshake.headers.authorization.split(' ')[1]
          : undefined);

      if (!token) {
        return next(new Error('Authentication token is required'));
      }

      const decoded = verifyAccessToken(token);

      // Same gates as the HTTP `authenticate` middleware, so a socket can never
      // get more access than a REST call with the same token.
      if (decoded.isMfaPending) {
        return next(new Error('MFA verification is pending'));
      }

      const user = await User.findById(decoded.userId);

      if (!user) {
        return next(new Error('User no longer exists'));
      }

      if (!user.isVerified) {
        return next(new Error('Email verification is required'));
      }

      if (!isAccountActive(user)) {
        return next(new Error(`Account access is ${user.accountStatus}`));
      }

      if (user.mfaEnabled && !decoded.mfaVerified) {
        return next(new Error('Two-factor authentication is required'));
      }

      // S4: an admin who still has to set up two-factor gets no live admin feed (SOS, rides).
      if (mustEnrollMfa(user)) {
        return next(new Error('Set up two-factor authentication to continue'));
      }

      if (user.tokenVersion !== undefined && user.tokenVersion > 0 && (decoded.tokenVersion ?? 0) < user.tokenVersion) {
        return next(new Error('Session has been revoked'));
      }

      socket.user = user;
      next();
    } catch (err: any) {
      return next(new Error('Invalid or expired socket access token'));
    }
  });

  io.on('connection', (socket: AuthenticatedSocket) => {
    const userId = socket.user?._id.toString();
    logger.info(`Socket connected: ${socket.id} (User: ${userId})`);

    // Auto-join personal user room for direct notifications and ride status events
    if (userId) {
      socket.join(`user:${userId}`);
      if (socket.user?.role === UserRole.DRIVER) {
        socket.join('drivers');
      }
    }

    // Event: join_room ({ rideId })
    socket.on('join_room', async ({ rideId }: { rideId: string }) => {
      try {
        if (!rideId || !socket.user) {
          socket.emit('chat_error', { message: 'Ride ID and authenticated user are required' });
          return;
        }

        const ride = await Ride.findById(rideId);
        if (!ride) {
          socket.emit('chat_error', { message: 'Ride not found' });
          return;
        }

        if ([RideStatus.CANCELLED, RideStatus.EXPIRED].includes(ride.rideStatus)) {
          socket.emit('chat_error', { message: 'Ride is cancelled or expired. Room access is closed.' });
          return;
        }

        const isDriver = ride.driverId.toString() === socket.user._id.toString();
        if (isDriver) {
          const driverProfile = await DriverProfile.findOne({ userId: socket.user._id });
          if (!driverProfile || driverProfile.verificationStatus !== VerificationLifecycleStatus.VERIFIED) {
            socket.emit('chat_error', { message: 'Only verified drivers can join ride rooms' });
            return;
          }
        }

        const booking = await Booking.findOne({
          rideId,
          passengerId: socket.user._id,
          bookingStatus: { $in: [BookingStatus.CONFIRMED, BookingStatus.ONGOING] },
        });

        // Admin break-glass rule (N12): Safety Operators / System Admins only, while an SOS on this
        // ride is open or resolved < 24 h ago (same rule as GET /rides/:id/messages).
        let isAdminWithEmergencyAccess = false;
        if (socket.user.role === UserRole.ADMIN) {
          const access = await SosService.adminIncidentChatAccess(socket.user, String(rideId));
          if (access === 'none') {
            socket.emit('chat_error', {
              message: sosEnabled()
                ? 'Only Safety Operators and System Admins can open ride chat, and only during an SOS on this ride'
                : 'Ride chat is private to the driver and passengers',
            });
            return;
          }
          isAdminWithEmergencyAccess = true;
          socket.data.rideAccess = { ...(socket.data.rideAccess || {}), [String(rideId)]: access };
        }

        if (!isDriver && !booking && !isAdminWithEmergencyAccess) {
          socket.emit('chat_error', { message: 'Not authorized to join this ride chat' });
          return;
        }

        const roomName = `ride:${rideId}`;
        socket.join(roomName);
        socket.emit('joined_room', { rideId, roomName, success: true });
        logger.info(`Socket ${socket.id} (User ${userId}) joined room ${roomName}`);
      } catch (err: any) {
        socket.emit('chat_error', { message: err.message || 'Failed to join ride chat room' });
      }
    });

    // Event: leave_room ({ rideId })
    socket.on('leave_room', ({ rideId }: { rideId: string }) => {
      if (rideId) {
        socket.leave(`ride:${rideId}`);
        socket.emit('left_room', { rideId, success: true });
      }
    });

    // Event: join_corridor_radar (Uber/Rapido style live driver radar)
    socket.on('join_corridor_radar', () => {
      // Only passengers (and admins) may watch the radar — drivers and others cannot track drivers.
      if (socket.user?.role !== UserRole.STUDENT && socket.user?.role !== UserRole.ADMIN) {
        socket.emit('joined_corridor_radar', { success: false, message: 'Radar is available to passengers only' });
        return;
      }
      socket.join('corridor_radar');
      socket.emit('joined_corridor_radar', { success: true });
    });

    // Event: leave_corridor_radar
    socket.on('leave_corridor_radar', () => {
      socket.leave('corridor_radar');
    });

    // Event: driver_location_emit ({ rideId, latitude, longitude, heading, speed, accuracyMeters })
    // Realtime high-frequency GPS stream broadcast directly to ride room with sub-millisecond network latency
    socket.on('driver_location_emit', async (payload: {
      rideId: string;
      latitude: number;
      longitude: number;
      heading?: number;
      speed?: number;
      accuracyMeters?: number;
    }) => {
      try {
        if (!socket.user || !payload?.rideId) return;
        if (socket.user.role !== UserRole.DRIVER) {
          socket.emit('location_error', { message: 'Only registered drivers can emit location.' });
          return;
        }

        const nowMs = Date.now();
        const driverCacheKey = socket.user._id.toString();
        let driverEntry = driverVerifiedCache.get(driverCacheKey);
        if (!driverEntry || driverEntry.expiresAt < nowMs) {
          const driverProfile = await DriverProfile.findOne({ userId: socket.user._id })
            .select('verificationStatus')
            .lean();
          driverEntry = {
            ok: Boolean(driverProfile && driverProfile.verificationStatus === VerificationLifecycleStatus.VERIFIED),
            expiresAt: nowMs + SOCKET_META_TTL_MS,
          };
          driverVerifiedCache.set(driverCacheKey, driverEntry);
          pruneMapIfLarge(driverVerifiedCache);
        }
        if (!driverEntry.ok) {
          socket.emit('location_error', { message: 'Only approved, verified drivers can emit location.' });
          return;
        }

        const { rideId, latitude, longitude, heading, speed, accuracyMeters } = payload;
        if (
          typeof latitude !== 'number' ||
          typeof longitude !== 'number' ||
          !Number.isFinite(latitude) ||
          !Number.isFinite(longitude) ||
          latitude < -90 ||
          latitude > 90 ||
          longitude < -180 ||
          longitude > 180
        ) {
          return;
        }

        // Verify driver assignment and terminal ride privacy (short TTL cache avoids 2 DB queries every 1.5s)
        let rideEntry = rideMetaCache.get(rideId);
        if (!rideEntry || rideEntry.expiresAt < nowMs) {
          const rideDoc = await Ride.findById(rideId)
            .select('driverId rideStatus isDeleted vehicleId availableSeats bookedSeats pricePerSeat rideVisibility allowWomenOnly')
            .populate('vehicleId', 'vehicleType model')
            .lean();
          rideEntry = { data: rideDoc, expiresAt: nowMs + SOCKET_META_TTL_MS };
          rideMetaCache.set(rideId, rideEntry);
          pruneMapIfLarge(rideMetaCache);
        }
        const ride = rideEntry.data;
        if (!ride || ride.driverId.toString() !== socket.user._id.toString() || ride.isDeleted) {
          socket.emit('location_error', { message: 'Unauthorized: You are not the assigned driver for this ride.' });
          return;
        }

        const activeStatuses = [
          RideStatus.ACTIVE,
          RideStatus.ONGOING,
          RideStatus.DRIVER_EN_ROUTE,
          RideStatus.DRIVER_ARRIVED,
          RideStatus.UPCOMING,
          RideStatus.SCHEDULED,
        ];

        if (!activeStatuses.includes(ride.rideStatus)) {
          lastDbSyncMap.delete(rideId);
          rideMetaCache.delete(rideId);
          if (ride.rideStatus === RideStatus.COMPLETED || ride.rideStatus === RideStatus.CANCELLED) {
            socket.emit('location_error', { message: 'Ride has concluded. Location broadcasting is terminated.' });
          } else {
            socket.emit('location_error', { message: `Cannot broadcast location for ride in '${ride.rideStatus}' status. Ride must be active or en route.` });
          }
          return;
        }

        // Instant broadcast to all passengers/observers in the ride room
        socket.to(`ride:${rideId}`).emit('driver_location_broadcast', {
          rideId,
          latitude,
          longitude,
          heading: heading ?? 0,
          speed: speed ?? 0,
          accuracyMeters,
          updatedAt: new Date().toISOString(),
        });

        // Broadcast to searching passengers on the radar — but only while the ride still has
        // free seats and is public, and only with a coarse position + short name (privacy).
        const radarSeats = Math.max(0, ride.availableSeats - ride.bookedSeats);
        // Fail closed: only public rides are on the campus-wide radar ('private' is not a visibility
        // value, so the old `!== 'private'` check leaked campus-only and community-only rides).
        const radarVisible = radarSeats > 0 && (ride as any).rideVisibility === 'public' && (ride as any).allowWomenOnly !== true;
        // No permanent driver id and no route endpoints (which can be a home address) before booking.
        if (radarVisible) io.to('corridor_radar').emit('live_driver_moved', {
          rideId,
          driverName: radarDisplayName(socket.user.fullName),
          vehicleType: (ride.vehicleId as any)?.vehicleType || 'car',
          vehicleModel: (ride.vehicleId as any)?.model || 'Campus Ride',
          latitude: coarsenCoordinate(latitude),
          longitude: coarsenCoordinate(longitude),
          heading: heading ?? 0,
          speed: speed ?? 0,
          availableSeats: Math.max(0, ride.availableSeats - ride.bookedSeats),
          pricePerSeat: ride.pricePerSeat,
          rideStatus: ride.rideStatus,
          updatedAt: new Date().toISOString(),
        });

        // Background throttling: sync coordinates to MongoDB every 10 seconds
        const now = Date.now();
        const lastSync = lastDbSyncMap.get(rideId) || 0;
        if (now - lastSync >= 10000) {
          lastDbSyncMap.set(rideId, now);
          RideTrackingService.updateDriverLocation(socket.user._id.toString(), rideId, {
            latitude,
            longitude,
            heading,
            speed,
            accuracyMeters,
            clientTimestamp: now,
          }).catch((err: any) => {
            // Throttling / out-of-order safe handling
            logger.debug(`[Socket] Background DB sync for ride ${rideId}: ${err?.message || err}`);
          });
        }
      } catch (err: any) {
        logger.warn(`[Socket] driver_location_emit error: ${err?.message || err}`);
      }
    });

    // Event: send_message ({ rideId, message })
    socket.on('send_message', async ({ rideId, message }: { rideId: string; message: string }) => {
      try {
        if (!socket.user) {
          socket.emit('chat_error', { message: 'Unauthenticated user' });
          return;
        }
        // Re-check standing on every message: a socket opened before a suspension, block or session
        // revocation must not keep talking (admin actions also disconnect such sockets).
        const current = await User.findById(socket.user._id).select('isVerified accountStatus tokenVersion');
        if (!current || !isAccountActive(current) || (current.tokenVersion || 0) !== (socket.user.tokenVersion || 0)) {
          socket.emit('chat_error', { message: 'Your session has ended. Please sign in again.' });
          socket.disconnect(true);
          return;
        }

        if (!rideId || typeof message !== 'string') {
          socket.emit('chat_error', { message: 'Invalid message payload' });
          return;
        }

        const trimmedMessage = message.trim();
        if (!trimmedMessage || trimmedMessage.length > 500) {
          socket.emit('chat_error', { message: 'Message must be between 1 and 500 characters' });
          return;
        }

        // Rate limiting check: max 10 messages per 10 seconds per socket
        const now = Date.now();
        const timestamps = socketMessageRateLimit.get(socket.id) || [];
        const validTimestamps = timestamps.filter((ts) => now - ts < 10000);
        if (validTimestamps.length >= 10) {
          socket.emit('chat_error', { message: 'Rate limit exceeded. Please wait a moment before sending more messages.' });
          return;
        }
        validTimestamps.push(now);
        socketMessageRateLimit.set(socket.id, validTimestamps);

        const ride = await Ride.findById(rideId);
        if (!ride) {
          socket.emit('chat_error', { message: 'Ride not found' });
          return;
        }

        // Ride Status Writable Check: SCHEDULED, ACTIVE, ONGOING
        if ([RideStatus.COMPLETED, RideStatus.CANCELLED, RideStatus.EXPIRED].includes(ride.rideStatus)) {
          socket.emit('chat_error', { message: 'Chat is closed for this ride' });
          return;
        }

        // Authorization Check
        const isDriver = ride.driverId.toString() === socket.user._id.toString();
        const booking = await Booking.findOne({
          rideId,
          passengerId: socket.user._id,
          bookingStatus: { $in: [BookingStatus.CONFIRMED, BookingStatus.ONGOING] },
        });

        // Only a Safety Operator may write during an incident; System Admins read only (N12).
        const isAdminWithEmergencyAccess =
          socket.user.role === UserRole.ADMIN && (await SosService.adminIncidentChatAccess(socket.user, String(rideId))) === 'write';

        if (!isDriver && !booking && !isAdminWithEmergencyAccess) {
          socket.emit('chat_error', { message: 'Not authorized to send messages in this ride' });
          return;
        }

        // Save message using Chat model
        const chatDoc = await Chat.create({
          rideId: ride._id,
          sender: socket.user._id,
          message: trimmedMessage,
          messageType: MessageType.TEXT,
          seen: false,
        });

        const populatedChat = await Chat.findById(chatDoc._id).populate('sender', 'fullName role').lean();

        // Broadcast to room
        const roomName = `ride:${rideId}`;
        io.to(roomName).emit('new_message', populatedChat);
      } catch (err: any) {
        socket.emit('chat_error', { message: err.message || 'Failed to send message' });
      }
    });

    // Event: typing ({ rideId, isTyping })
    socket.on('typing', ({ rideId, isTyping }: { rideId: string; isTyping: boolean }) => {
      if (!rideId || !socket.user) return;
      // Only members who were admitted to the ride room (via join_room checks) may signal typing.
      if (!socket.rooms.has(`ride:${rideId}`)) return;
      // A System Admin reading an SOS ride chat is read-only: no typing signal either (review #18).
      if (socket.user.role === UserRole.ADMIN && socket.data?.rideAccess?.[String(rideId)] !== 'write') return;
      socket.to(`ride:${rideId}`).emit('user_typing', {
        userId: socket.user._id.toString(),
        userName: socket.user.fullName,
        isTyping,
      });
    });

    socket.on('disconnect', () => {
      socketMessageRateLimit.delete(socket.id);
      logger.info(`Socket disconnected: ${socket.id}`);
    });
  });

  return io;
}
