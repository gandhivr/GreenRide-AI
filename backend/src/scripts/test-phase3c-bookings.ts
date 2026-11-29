import assert from "node:assert/strict";
import express from "express";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { User, UserRole, AccountStatus } from "../models/user.model.js";
import {
  DriverProfile,
  VerificationLifecycleStatus as VS,
} from "../models/driverProfile.model.js";
import { Vehicle } from "../models/vehicle.model.js";
import { Ride } from "../models/ride.model.js";
import { RideRequest } from "../models/rideRequest.model.js";
import { Booking } from "../models/booking.model.js";
import { Notification } from "../models/notification.model.js";
import { RideService } from "../services/ride.service.js";
import rideRoutes from "../routes/ride.routes.js";
import bookingRoutes from "../routes/rideBooking.routes.js";
import { generateAccessToken } from "../utils/jwt.util.js";
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

async function run() {
  await mongoose.connect(env.MONGO_URI);
  assert(
    (await mongoose.connection.db!.admin().command({ hello: 1 })).setName,
    "Run using test:phase3c or a replica-set MONGO_URI",
  );
  await Promise.all([
    Ride.init(),
    RideRequest.init(),
    Booking.init(),
    Notification.init(),
  ]);
  const app = express();
  app.use(express.json());
  app.use("/api", bookingRoutes);
  app.use("/api/rides", rideRoutes);
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api`;
  const users: mongoose.Types.ObjectId[] = [];
  let passed = 0;
  const test = async (name: string, fn: () => Promise<void>) => {
    await fn();
    console.log(`PASS ${++passed}: ${name}`);
  };
  async function user(role = UserRole.STUDENT) {
    const u = await User.create({
      fullName: "Booking Test",
      email: `booking-${new mongoose.Types.ObjectId()}@example.edu`,
      password: "Test-password-123",
      role,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });
    users.push(u._id);
    return u;
  }
  async function driver() {
    const u = await user(UserRole.DRIVER);
    const profile = await DriverProfile.create({
      userId: u._id,
      drivingLicenseNumber: `TEST${u._id}`,
      licenseExpiry: new Date(Date.now() + 365 * 86400000),
      verificationStatus: VS.VERIFIED,
    });
    const vehicle = await Vehicle.create({
      userId: u._id,
      driverProfileId: profile._id,
      registrationNumber: `TEST${u._id}`,
      company: "Test",
      model: "Car",
      vehicleType: "four_wheeler",
      fuelType: "petrol",
      seatCapacity: 4,
      verificationStatus: "approved",
      rcVerificationStatus: "approved",
    });
    return { u, profile, vehicle };
  }
  async function http(u: any, path: string, method = "GET", body?: unknown) {
    const response = await fetch(base + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(u
          ? {
              Authorization: `Bearer ${generateAccessToken({ userId: u._id.toString(), role: u.role })}`,
            }
          : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, body: (await response.json()) as any };
  }
  try {
    const d = await driver(),
      other = await driver(),
      a = await user(),
      b = await user();
    const payload = {
      vehicleId: d.vehicle._id.toString(),
      source: {
        address: "Test pickup",
        location: {
          type: "Point" as const,
          coordinates: [80, 20] as [number, number],
        },
      },
      destination: {
        address: "Test destination",
        location: {
          type: "Point" as const,
          coordinates: [80.1, 20.1] as [number, number],
        },
      },
      departureTime: new Date(Date.now() + 86400000).toISOString(),
      availableSeats: 3,
    };
    const ride = await RideService.createRide(d.u._id.toString(), payload);
    const submit = (u: any, id: string, seats = 1, extra = {}) =>
      http(u, `/rides/${id}/requests`, "POST", {
        seatsRequested: seats,
        ...extra,
      });
    const accept = (id: string, u = d.u) =>
      http(u, `/ride-requests/${id}/accept`, "PATCH");
    let requestId = "";
    await test("request is pending; identity/status injection ignored; no seat deduction", async () => {
      const r = await submit(a, ride._id.toString(), 2, {
        passengerId: b._id,
        requestStatus: "accepted",
        bookingStatus: "confirmed",
        aiMatchScore: 100,
      });
      assert.equal(r.status, 201, JSON.stringify(r.body));
      requestId = r.body.data.request._id;
      assert.equal(r.body.data.request.passengerId._id, a._id.toString());
      assert.equal(r.body.data.request.requestStatus, "pending");
      assert.equal((await Ride.findById(ride._id))?.bookedSeats, 0);
      assert.equal(await Booking.countDocuments({ rideId: ride._id }), 0);
    });
    await test("unauthenticated request denied", async () => {
      assert.equal((await submit(null, ride._id.toString())).status, 401);
    });
    await test("self request denied", async () => {
      assert.equal((await submit(d.u, ride._id.toString())).status, 400);
    });
    await test("duplicate active request denied", async () => {
      assert.equal((await submit(a, ride._id.toString())).status, 409);
      assert.equal(
        await RideRequest.countDocuments({
          rideId: ride._id,
          passengerId: a._id,
        }),
        1,
      );
    });
    await test("invalid seats rejected", async () => {
      for (const seats of [0, -1, 1.5, 9])
        assert.equal((await submit(b, ride._id.toString(), seats)).status, 400);
      assert.equal((await submit(b, ride._id.toString(), 4)).status, 409);
    });
    await test("driver queue ownership and passenger IDOR", async () => {
      assert.equal(
        (await http(d.u, `/rides/${ride._id}/requests`)).body.data.requests
          .length,
        1,
      );
      assert.equal(
        (await http(other.u, `/rides/${ride._id}/requests`)).status,
        404,
      );
      assert.equal((await accept(requestId, other.u)).status, 404);
      assert.equal(
        (await http(b, `/ride-requests/${requestId}/cancel`, "PATCH")).status,
        404,
      );
      assert.equal(
        (await http(b, "/ride-requests/my")).body.data.requests.length,
        0,
      );
    });
    await test("non-driver cannot accept", async () => {
      assert.equal((await accept(requestId, a)).status, 403);
    });
    for (const state of [
      AccountStatus.SUSPENDED,
      AccountStatus.BLOCKED,
      AccountStatus.DEACTIVATED,
    ])
      await test(`${state} passenger and host blocked`, async () => {
        await User.updateOne(
          { _id: b._id },
          { $set: { accountStatus: state } },
        );
        assert.equal((await submit(b, ride._id.toString())).status, 403);
        await User.updateOne(
          { _id: b._id },
          { $set: { accountStatus: AccountStatus.ACTIVE } },
        );
        await User.updateOne(
          { _id: d.u._id },
          { $set: { accountStatus: state } },
        );
        assert.equal((await accept(requestId)).status, 403);
        await User.updateOne(
          { _id: d.u._id },
          { $set: { accountStatus: AccountStatus.ACTIVE } },
        );
      });
    await test("unverified passenger blocked", async () => {
      await User.updateOne({ _id: b._id }, { $set: { isVerified: false } });
      assert.equal((await submit(b, ride._id.toString())).status, 403);
      await User.updateOne({ _id: b._id }, { $set: { isVerified: true } });
    });
    await test("non-verified host cannot accept", async () => {
      for (const state of [VS.MANUAL_REVIEW, VS.UNDER_REVIEW, VS.REJECTED]) {
        await DriverProfile.updateOne(
          { _id: d.profile._id },
          { $set: { verificationStatus: state } },
        );
        assert.equal((await accept(requestId)).status, 403);
      }
      await DriverProfile.updateOne(
        { _id: d.profile._id },
        { $set: { verificationStatus: VS.VERIFIED } },
      );
    });
    await test("pending requests block ride edits", async () => {
      assert.equal(
        (await http(d.u, `/rides/${ride._id}`, "PATCH", { availableSeats: 4 }))
          .status,
        409,
      );
    });
    await test("failure after allocation rolls back seats, request, booking and acceptance notification", async () => {
      const original = Booking.create;
      try {
        (Booking as any).create = async () => {
          throw Error("injected booking write failure");
        };
        assert.equal((await accept(requestId)).status, 500);
      } finally {
        Booking.create = original;
      }
      assert.equal((await Ride.findById(ride._id))?.bookedSeats, 0);
      assert.equal(
        (await RideRequest.findById(requestId))?.requestStatus,
        "pending",
      );
      assert.equal(await Booking.countDocuments({ rideId: ride._id }), 0);
      assert.equal(
        await Notification.countDocuments({
          type: "RIDE_REQUEST_ACCEPTED",
          userId: a._id,
        }),
        0,
      );
    });
    await test("accept creates one confirmed booking and allocates requested seats", async () => {
      const r = await accept(requestId);
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.equal(r.body.data.booking.bookingStatus, "confirmed");
      assert.equal(r.body.data.booking.seatsBooked, 2);
      assert.equal((await Ride.findById(ride._id))?.bookedSeats, 2);
      assert.equal(
        (await RideRequest.findById(requestId))?.requestStatus,
        "accepted",
      );
    });
    await test("accept retries are idempotent", async () => {
      const r = await Promise.all([accept(requestId), accept(requestId)]);
      assert(r.every((x) => x.status === 200));
      assert.equal(
        await Booking.countDocuments({ rideRequestId: requestId }),
        1,
      );
      assert.equal((await Ride.findById(ride._id))?.bookedSeats, 2);
      assert.equal(
        await Notification.countDocuments({
          type: "RIDE_REQUEST_ACCEPTED",
          userId: a._id,
        }),
        1,
      );
    });
    await test("passenger sees own booking and safe fields only", async () => {
      const r = await http(a, "/bookings/my");
      assert.equal(r.body.data.bookings.length, 1);
      assert.equal(
        (await http(b, "/bookings/my")).body.data.bookings.length,
        0,
      );
      for (const response of [
        r,
        await http(d.u, "/ride-requests/incoming"),
        await http(a, "/ride-requests/my"),
        await http(a, "/ride-requests/notifications/my"),
      ]) {
        const text = JSON.stringify(response.body);
        for (const field of [
          "password",
          "rideOTP",
          "otp",
          "email",
          "phone",
          "drivingLicenseNumber",
          "registrationNumber",
          "ocrData",
          "studentMasterRecordId",
          "verificationChecks",
          "__v",
        ])
          assert(!text.includes('"' + field + '"'), field);
      }
    });
    await test("confirmed request and booked ride cannot be unsafely cancelled", async () => {
      assert.equal(
        (await http(a, `/ride-requests/${requestId}/cancel`, "PATCH")).status,
        409,
      );
      assert.equal(
        (await http(d.u, `/rides/${ride._id}/cancel`, "PATCH")).status,
        409,
      );
      assert.equal((await Ride.findById(ride._id))?.bookedSeats, 2);
    });
    await test("reject consumes no seats and permits a new manual request", async () => {
      const r = await submit(b, ride._id.toString());
      const id = r.body.data.request._id;
      assert.equal(
        (await http(d.u, `/ride-requests/${id}/reject`, "PATCH")).status,
        200,
      );
      assert.equal(await Booking.countDocuments({ rideRequestId: id }), 0);
      assert.equal((await Ride.findById(ride._id))?.bookedSeats, 2);
      assert.equal((await submit(b, ride._id.toString())).status, 201);
    });
    await test("pending passenger cancellation preserves history", async () => {
      const pending = await RideRequest.findOne({
        rideId: ride._id,
        passengerId: b._id,
        requestStatus: "pending",
      });
      assert.equal(
        (await http(b, `/ride-requests/${pending!._id}/cancel`, "PATCH"))
          .status,
        200,
      );
      assert.equal(
        (await RideRequest.findById(pending!._id))?.requestStatus,
        "cancelled",
      );
      assert.equal((await Ride.findById(ride._id))?.bookedSeats, 2);
    });
    await test("active review-stage driver can act as passenger", async () => {
      await DriverProfile.updateOne(
        { _id: other.profile._id },
        { $set: { verificationStatus: VS.MANUAL_REVIEW } },
      );
      assert.equal((await submit(other.u, ride._id.toString())).status, 201);
      await DriverProfile.updateOne(
        { _id: other.profile._id },
        { $set: { verificationStatus: VS.VERIFIED } },
      );
    });
    for (const [capacity, seats, successes] of [
      [1, 1, 1],
      [2, 1, 2],
      [2, 2, 1],
    ])
      await test(`concurrent allocation: capacity ${capacity}, requests ${seats}+${seats}`, async () => {
        const r = await RideService.createRide(d.u._id.toString(), {
          ...payload,
          availableSeats: capacity,
        });
        const ra = await submit(a, r._id.toString(), seats),
          rb = await submit(b, r._id.toString(), seats);
        assert.equal(ra.status, 201);
        assert.equal(rb.status, 201);
        const results = await Promise.all([
          accept(ra.body.data.request._id),
          accept(rb.body.data.request._id),
        ]);
        assert.equal(
          results.filter((x) => x.status === 200).length,
          successes,
          JSON.stringify(results),
        );
        assert(results.every((x) => x.status === 200 || x.status === 409));
        const doc = await Ride.findById(r._id);
        assert.equal(doc?.bookedSeats, successes * seats);
        assert(doc!.availableSeats - doc!.bookedSeats >= 0);
        assert.equal(
          await Booking.countDocuments({ rideId: r._id }),
          successes,
        );
      });
    await test("simultaneous duplicate submissions create only one active request", async () => {
      const r = await RideService.createRide(d.u._id.toString(), payload);
      const results = await Promise.all([
        submit(a, r._id.toString()),
        submit(a, r._id.toString()),
      ]);
      assert.equal(results.filter((x) => x.status === 201).length, 1);
      assert.equal(
        await RideRequest.countDocuments({
          rideId: r._id,
          passengerId: a._id,
          requestStatus: "pending",
        }),
        1,
      );
    });
    await test("cancelled ride requests become non-actionable", async () => {
      const r = await RideService.createRide(d.u._id.toString(), payload);
      const request = await submit(a, r._id.toString());
      assert.equal(
        (await http(d.u, `/rides/${r._id}/cancel`, "PATCH")).status,
        200,
      );
      assert.equal((await submit(b, r._id.toString())).status, 409);
      assert.equal((await accept(request.body.data.request._id)).status, 409);
      const history = await http(a, "/ride-requests/my?limit=100");
      assert.equal(
        history.body.data.requests.find(
          (x: any) => x._id === request.body.data.request._id,
        ).effectiveStatus,
        "cancelled",
      );
    });
    await test("departure expiry prevents accepting pending requests", async () => {
      const r = await RideService.createRide(d.u._id.toString(), payload);
      const request = await submit(a, r._id.toString());
      await Ride.updateOne(
        { _id: r._id },
        { $set: { departureTime: new Date(Date.now() - 1000) } },
      );
      assert.equal((await accept(request.body.data.request._id)).status, 409);
      assert.equal((await submit(b, r._id.toString())).status, 409);
    });
    await test("accept versus passenger cancellation remains consistent", async () => {
      const r = await RideService.createRide(d.u._id.toString(), payload);
      const request = await submit(a, r._id.toString());
      const id = request.body.data.request._id;
      await Promise.all([
        accept(id),
        http(a, `/ride-requests/${id}/cancel`, "PATCH"),
      ]);
      const final = await RideRequest.findById(id),
        bookings = await Booking.countDocuments({ rideRequestId: id }),
        doc = await Ride.findById(r._id);
      assert(["accepted", "cancelled"].includes(final!.requestStatus));
      assert.equal(bookings, final!.requestStatus === "accepted" ? 1 : 0);
      assert.equal(doc!.bookedSeats, bookings);
    });
    await test("accept versus ride cancellation cannot leave a cancelled booked ride", async () => {
      const r = await RideService.createRide(d.u._id.toString(), payload);
      const request = await submit(a, r._id.toString());
      await Promise.all([
        accept(request.body.data.request._id),
        http(d.u, `/rides/${r._id}/cancel`, "PATCH"),
      ]);
      const doc = await Ride.findById(r._id);
      if (doc!.rideStatus === "cancelled")
        assert.equal(await Booking.countDocuments({ rideId: r._id }), 0);
      else assert.equal(doc!.bookedSeats, 1);
    });
    console.log(`Phase 3C: ${passed} PASS, 0 FAIL`);
  } finally {
    await Notification.deleteMany({ userId: { $in: users } });
    await Booking.deleteMany({ passengerId: { $in: users } });
    await RideRequest.deleteMany({ passengerId: { $in: users } });
    await Ride.deleteMany({ driverId: { $in: users } });
    await Vehicle.deleteMany({ userId: { $in: users } });
    await DriverProfile.deleteMany({ userId: { $in: users } });
    await User.deleteMany({ _id: { $in: users } });
    await new Promise<void>((r) => server.close(() => r()));
    await mongoose.disconnect();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
