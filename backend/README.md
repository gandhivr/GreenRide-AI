> Parts of this document are out of date; docs/release/HANDOVER.md is the current status.

# 🌿 GreenRide AI - Backend API Documentation (Phase 1)

Welcome to the official Phase 1 backend documentation for **GreenRide AI** — a smart, eco-friendly campus ride-sharing platform.

Phase 1 provides the foundational microservice architecture, database schema, security layer, email dispatcher, and a complete authentication system.

---

## 📑 Table of Contents
1. [Tech Stack & Dependencies](#1-tech-stack--dependencies)
2. [Project Architecture & Folder Structure](#2-project-architecture--folder-structure)
3. [Environment Configuration (`.env`)](#3-environment-configuration-env)
4. [Database Schema (MongoDB / Mongoose)](#4-database-schema-mongodb--mongoose)
5. [Security & Authentication Layer](#5-security--authentication-layer)
6. [API Endpoints Reference](#6-api-endpoints-reference)
7. [Email Service (Brevo API / Gmail SMTP)](#7-email-service-brevo-api--gmail-smtp)
8. [Local Development & Testing](#8-local-development--testing)
9. [Error Handling & Logging](#9-error-handling--logging)

## 1. Tech Stack & Dependencies

- **Runtime & Language**: Node.js (v18+) with TypeScript (v5.7+) & ES Modules (`type: module`).
- **Web Framework**: Express.js (v4.21+)
- **Database & ODM**: MongoDB Atlas / Local MongoDB with Mongoose (v8.9+)
- **Authentication**: JWT (Access Token 15m + Refresh Token 7d), HTTP-Only Cookies
- **Password Security**: `bcrypt` (Salt Rounds: 10)
- **Request Validation**: Zod (v3.24+)
- **Email Service**: Nodemailer (Gmail SMTP integration)
- **Logging**: Winston (Console + `logs/error.log` + `logs/combined.log`)
- **Security Middlewares**: Helmet, CORS, Cookie Parser, Express Rate Limit
- **Dev Tools**: `tsx` (ESM-native hot reloading execution engine)

---

## 2. Project Architecture & Folder Structure

The project strictly follows the **MVC (Model-View-Controller)** pattern with decoupled business services:

```text
backend/
├── .env                  # Environment secrets & configuration
├── .env.example          # Example environment template
├── .gitignore            # Git exclusion rules
├── nodemon.json          # Development server watch configuration
├── package.json          # Dependencies & scripts
├── tsconfig.json         # Strict TypeScript compiler options
├── test-api.mjs          # Quick API integration test script
├── test-email.ts         # Email sending verification script
├── test-full-audit.mjs   # Full 10-step authentication audit suite
├── view-users.ts         # Database user inspector utility
└── src/
    ├── app.ts            # Express application bootstrap & global middleware
    ├── server.ts         # Database connection & server entry point
    ├── config/
    │   ├── db.ts         # Mongoose connection logic
    │   ├── env.ts        # Zod environment variable validator
    │   └── logger.ts     # Winston structured logger
    ├── controllers/
    │   └── auth.controller.ts # Express HTTP request/response handlers
    ├── middleware/
    │   ├── auth.middleware.ts # JWT authentication & Role-Based authorization guards
    │   ├── error.middleware.ts# Centralized global error handler
    │   ├── rateLimiter.ts    # Rate limiter for auth endpoints (20 req/15m)
    │   └── validate.middleware.ts # Generic Zod request validation wrapper
    ├── models/
    │   └── user.model.ts # Mongoose User schema & password hashing hook
    ├── routes/
    │   └── auth.routes.ts# Express Router mapping authentication endpoints
    ├── services/
    │   ├── auth.service.ts # Core authentication business logic & tokens
    │   └── email.service.ts# Nodemailer email dispatcher service
    ├── types/
    │   └── express.d.ts  # Express Request type extensions (req.user)
    ├── utils/
    │   ├── ApiError.util.ts    # Custom operational error class
    │   ├── catchAsync.util.ts  # Async error catching wrapper
    │   ├── jwt.util.ts         # JWT sign & verify functions
    │   └── response.util.ts    # Standardized API JSON response builder
    └── validators/
        └── auth.validator.ts   # Zod request validation schemas
```

---

## 3. Environment Configuration (`.env`)

Create a `.env` file in the `backend/` root directory:

```env
# Server Setup
PORT=5000
NODE_ENV=development

# Database Connection (Local MongoDB or MongoDB Atlas Cloud)
MONGO_URI=mongodb://localhost:27017/greenride_db

# Security & Token Secrets
JWT_ACCESS_SECRET=your_super_secret_access_key_change_in_production
JWT_ACCESS_EXPIRATION=15m
JWT_REFRESH_SECRET=your_super_secret_refresh_key_change_in_production
JWT_REFRESH_EXPIRATION=7d

# CORS Allowed Origin
CLIENT_URL=http://localhost:8080

# Email Service
# Live (Render free plan blocks SMTP): set BREVO_API_KEY. SMTP_FROM must be a verified Brevo sender.
BREVO_API_KEY=
# Local dev without Brevo: Gmail SMTP with an app password (never commit the real value).
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=greenrideai@gmail.com
SMTP_PASS=your_gmail_app_password
SMTP_FROM="GreenRide AI <greenrideai@gmail.com>"
```

---

## 4. Database Schema (MongoDB / Mongoose)

### **User Collection Schema** ([`src/models/user.model.ts`](file:///d:/Green_Campus_Ride/backend/src/models/user.model.ts))

| Field | Type | Options | Description |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto-generated | Unique MongoDB User ID |
| `fullName` | `String` | Required, Trimmed | User's full name |
| `email` | `String` | Required, Unique, Lowercase, Trimmed | Unique user email |
| `password` | `String` | Required, Select: `false` | Bcrypt hashed password |
| `role` | `String` | Enum: `['Student', 'Driver', 'Admin']`, Default: `'Student'` | User account role |
| `isVerified` | `Boolean` | Default: `false` | Email / OTP verification status |
| `profileImage` | `String` | Default: `""` | Avatar URL |
| `refreshToken` | `String` | Select: `false` | Stored active refresh token |
| `otp` | `String` | Select: `false` | Active 6-digit verification code |
| `otpExpiresAt` | `Date` | Select: `false` | OTP expiration date/time (10 mins) |
| `createdAt` | `Date` | Auto Timestamp | Account creation timestamp |
| `updatedAt` | `Date` | Auto Timestamp | Account last update timestamp |

---

## 5. Security & Authentication Layer

1. **Dual-Token JWT Architecture**:
   - **Access Token (15m)**: Passed via `Authorization: Bearer <token>` header.
   - **Refresh Token (7d)**: Stored in an **HTTP-only, Secure Cookie** (`sameSite: strict`).
2. **Password Hashing**: Pre-save Mongoose hook using `bcrypt` with 10 salt rounds. Passwords are never returned in queries (`select: false`).
3. **Role-Based Access Control (RBAC)**: `authorize('Student', 'Driver', 'Admin')` guard middleware.
4. **Zod Validation**: Validates all incoming payloads before processing.
5. **Rate Limiting**: Restricts registration and login to max 20 requests per 15 minutes per IP address.
6. **HTTP Security Headers**: `helmet` enabled for protecting headers.

---

## 6. API Endpoints Reference

### **Base URL**: `http://localhost:5000/api/auth`

#### 1. Student Registration
- **Route**: `POST /api/auth/register/student`
- **Access**: Public (Rate-limited)
- **Body**:
  ```json
  {
    "fullName": "Ananya Iyer",
    "email": "ananya@iit.ac.in",
    "password": "Password123!"
  }
  ```
- **Response (201 Created)**:
  ```json
  {
    "success": true,
    "message": "Student registered successfully",
    "data": {
      "user": { "_id": "...", "fullName": "Ananya Iyer", "email": "ananya@iit.ac.in", "role": "Student", "isVerified": false },
      "accessToken": "eyJhbG..."
    }
  }
  ```

#### 2. Driver Registration
- **Route**: `POST /api/auth/register/driver`
- **Access**: Public (Rate-limited)
- **Body**:
  ```json
  {
    "fullName": "Driver Dave",
    "email": "dave@greenride.ai",
    "password": "Password123!"
  }
  ```
- **Response (201 Created)**

#### 3. User Login
- **Route**: `POST /api/auth/login`
- **Access**: Public (Rate-limited)
- **Body**:
  ```json
  {
    "email": "ananya@iit.ac.in",
    "password": "Password123!"
  }
  ```
- **Response (200 OK)**: Returns `accessToken` and sets `refreshToken` in HTTP-Only cookie.

#### 4. Verify OTP
- **Route**: `POST /api/auth/verify-otp`
- **Access**: Public
- **Body**:
  ```json
  {
    "email": "ananya@iit.ac.in",
    "otp": "482913"
  }
  ```
- **Response (200 OK)**: Sets `isVerified: true` in MongoDB.

#### 5. Forgot Password (Trigger OTP Email)
- **Route**: `POST /api/auth/forgot-password`
- **Access**: Public
- **Body**:
  ```json
  {
    "email": "ananya@iit.ac.in"
  }
  ```
- **Response (200 OK)**: Generates 6-digit OTP and sends real email to inbox.

#### 6. Reset Password
- **Route**: `POST /api/auth/reset-password`
- **Access**: Public
- **Body**:
  ```json
  {
    "email": "ananya@iit.ac.in",
    "otp": "482913",
    "newPassword": "NewPassword456!"
  }
  ```

#### 7. Refresh Access Token
- **Route**: `POST /api/auth/refresh-token`
- **Access**: Public (Requires cookie or body `refreshToken`)
- **Response (200 OK)**: Returns new `accessToken`.

#### 8. Get Current User Profile (`/me`)
- **Route**: `GET /api/auth/me`
- **Access**: Protected (`Authorization: Bearer <accessToken>`)
- **Response (200 OK)**: Returns active authenticated user object.

#### 9. Logout
- **Route**: `POST /api/auth/logout`
- **Access**: Protected (`Authorization: Bearer <accessToken>`)
- **Response (200 OK)**: Clears `refreshToken` cookie and removes token from database.

---

## 7. Email Service (Brevo API / Gmail SMTP)

The backend sends styled HTML emails (OTP, approval, rejection, SOS, notifications) from `src/services/email.service.ts`.

- **Live server: Brevo HTTPS API.** Render's free plan blocks outbound SMTP ports 25/465/587, so Gmail SMTP can never deliver from it. Set `BREVO_API_KEY` (Brevo → SMTP & API → API keys) and make sure the address in `SMTP_FROM` is a verified sender in Brevo (Senders, domains & dedicated IPs → Senders). When `BREVO_API_KEY` is set it is always used.
- **Local dev:** without `BREVO_API_KEY`, Gmail SMTP (`SMTP_USER` + an app password in `SMTP_PASS`) is used.
- **Fallback:** with neither configured, OTPs are only logged in development; in production sending fails and registration shows an error instead of pretending.
- Links inside emails point to `CLIENT_URL` (set it to `https://greenride-ai.vercel.app` on Render).

---

## 8. Local Development & Testing

### Running the Server:
```powershell
cd backend
npm run dev
```

### Running Type-Check:
```powershell
npm run lint
```

### Running Full Automated Integration Test Suite:
```powershell
cd backend
node test-full-audit.mjs
```

### Database User Inspector CLI:
```powershell
cd backend
npx tsx view-users.ts
```

### Isolated legacy test scripts
Every `src/scripts/test-*.ts` that connects to MongoDB calls `assertIsolatedTestDb()` (`src/scripts/_testDbGuard.ts`)
first: the database name in `MONGO_URI` must contain `test` (same rule as `tests/helpers.ts`), otherwise the script
prints a message and exits 1 before writing anything. The `npm run test:*` scripts run through
`node src/scripts/with-test-replica.mjs <script>`, which starts a throwaway replica set (database `phase3c_test`),
so they never touch `greenride_db`. Scripts that only call a running server over HTTP (e.g. `test-live-radar.ts`)
are not guarded. Deliberate override (you know what you are doing): `ALLOW_SCRIPT_ON_DEV_DB=true`.

### Cleaning test data out of the local dev database
Older test scripts left users, rides and bookings in the dev DB. Review, then remove them with:
```powershell
cd backend
npm run db:cleanup-test-data                                   # DRY RUN (default): deletes nothing
npm run db:cleanup-test-data -- --apply --confirm=greenride_db # really delete (confirm = exact DB name)
# flags: --include-orphans (also delete dangling records), --json (machine-readable output)
```
- Refuses unless `MONGO_URI` is a local mongod (`localhost`, `127.0.0.1`, `::1`; never `mongodb+srv`) and
  `NODE_ENV` is not `production`. `ALLOW_DEMO_SEED` does **not** bypass this.
- Users are classified by **email only**: test-only domains (`phase1test.com`, `phase2test.edu`, `phase3test.edu`,
  `qa.example.edu`, `example.edu`, `example.com`), fixed fixtures, and shared domains (`ljku.edu.in`,
  `ljuniversity.edu.in`, `campus.edu`, `ljinstitutes.edu.in`, `lj.edu`) only when the local part has a known script
  prefix plus a 13-digit timestamp (e.g. `phase3a_driver_1795889853301@ljuniversity.edu.in`).
- **Protected, never deleted:** `student|driver|admin@campus.edu`, `driver@camous.edu`,
  `student|driver|admin@greenride.ai`, `student.test@` / `driver.test@ljuniversity.edu.in`, and every `ADMIN_EMAILS` entry.
- Cascade: the matched users' rides, plus bookings, ride requests, chats, SOS, reviews, carbon savings, notifications,
  Green Points, driver/student profiles, vehicles, saved routes, ride alerts, recurring templates, support cases and
  announcements; matched users are `$pull`ed from communities and achievements. `AuditLog` is never touched.
- **Admins are protected regardless of email:** any user with role `Admin` or any `adminRole` is never matched.
- **Hold rules** (the test account is skipped and listed under `skipped` with a reason; repeated until stable):
  - a test passenger with a booking of ANY status on a ride whose driver is not being deleted is held;
  - a test driver is held if ANY non-matched user has a booking (any status), ride request, chat message, SOS,
    rating/review or carbon-saving row on one of their rides, so real users' history is never deleted.
- Dry run is read-only: it connects with `autoIndex: false, autoCreate: false`, so no indexes/collections are built.
  `--apply` also refuses if `MONGO_URI` names no database (an empty `--confirm=` is not accepted).
- A JSON report is written to `backend/tmp/cleanup-<timestamp>.json` (git-ignored).

---

## 9. Error Handling & Logging

All API responses follow a consistent JSON shape:

### **Success Response**:
```json
{
  "success": true,
  "message": "Operation successful",
  "data": {}
}
```

### **Error Response**:
```json
{
  "success": false,
  "message": "Validation Error: body.email: Invalid email address"
}
```

Errors are logged automatically by Winston into:
- Console (Colored output)
- `logs/error.log`
- `logs/combined.log`

---

## Status
This file was written for the Phase 1 authentication backend. The backend has grown since then (rides, bookings, SOS, admin roles, admin two-factor sign-in, private document storage), and parts of this file no longer match the code. It is not a completeness or audit claim. For the current status and test results see `docs/release/HANDOVER.md`.
