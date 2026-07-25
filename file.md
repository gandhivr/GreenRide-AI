Phase 1: GreenRide AI Backend Implementation
We have successfully initialized and built the complete Phase 1 foundation and authentication system for GreenRide AI using Node.js, Express, TypeScript, and MongoDB Mongoose.

1. Folder Structure

backend/
├── .env
├── .env.example
├── .gitignore
├── nodemon.json
├── package.json
├── tsconfig.json
└── src/
    ├── app.ts
    ├── server.ts
    ├── config/
    │   ├── db.ts
    │   ├── env.ts
    │   └── logger.ts
    ├── controllers/
    │   └── auth.controller.ts
    ├── middleware/
    │   ├── auth.middleware.ts
    │   ├── error.middleware.ts
    │   ├── rateLimiter.ts
    │   └── validate.middleware.ts
    ├── models/
    │   └── user.model.ts
    ├── routes/
    │   └── auth.routes.ts
    ├── services/
    │   └── auth.service.ts
    ├── types/
    │   └── express.d.ts
    ├── utils/
    │   ├── ApiError.util.ts
    │   ├── catchAsync.util.ts
    │   ├── jwt.util.ts
    │   └── response.util.ts
    └── validators/
        └── auth.validator.ts
2. Installed npm Packages
Production Dependencies
express: Core Web Framework
mongoose: MongoDB ODM
dotenv: Load environment variables
zod: Request schema & environment variable validation
jsonwebtoken: Access and Refresh token generation/verification
bcrypt: Password hashing with salt
winston: Production logger
cors: Cross-Origin Resource Sharing handling
helmet: Security HTTP headers
cookie-parser: Parsing HTTP-only cookies for refresh tokens
express-rate-limit: Prevents brute-force attacks on auth endpoints
Development Dependencies
typescript: Type checker & compiler
ts-node: TypeScript execution engine for Node.js
nodemon: Hot-reloading development server
@types/*: Type definitions for express, node, bcrypt, jsonwebtoken, cors, cookie-parser
3. Environment Variables Required (.env)
env

PORT=5000
NODE_ENV=development
# Database Connection String (MongoDB Atlas or Local MongoDB)
MONGO_URI=mongodb://localhost:27017/greenride_db
# JWT Configuration
JWT_ACCESS_SECRET=your_super_secret_access_key_change_in_production
JWT_ACCESS_EXPIRATION=15m
JWT_REFRESH_SECRET=your_super_secret_refresh_key_change_in_production
JWT_REFRESH_EXPIRATION=7d
# CORS Configuration
CLIENT_URL=http://localhost:5173
4. Commands to Run the Backend Locally
Navigate into the backend directory:

bash

cd backend
Install Dependencies:

bash

npm install
Run in Development Mode (with Hot Reloading):

bash

npm run dev
Check TypeScript Type Compilation:

bash

npm run lint
Build Production Bundle:

bash

npm run build
Start Production Server:

bash

npm start
5. Explanation of Every File Created
Configuration & Utilities
src/config/env.ts
: Safe Zod parsing of environment variables on process startup.
src/config/logger.ts
: Structured logging with Winston to write colored console logs and file-based error logs (logs/error.log).
src/config/db.ts
: Connects Mongoose to MongoDB Atlas or local MongoDB instance.
src/utils/ApiError.util.ts
: Custom ApiError class extending standard Error with HTTP status codes.
src/utils/catchAsync.util.ts
: Wrapper for async controller routes to eliminate repeated try-catch boilerplate.
src/utils/response.util.ts
: Helper for consistent JSON response signatures across the API.
src/utils/jwt.util.ts
: Generates and verifies JWT Access (15m) and Refresh (7d) tokens.
Models & Types
src/models/user.model.ts
: MongoDB Schema containing fullName, email, password, role (Student, Driver, Admin), isVerified, profileImage, refreshToken, otp, and otpExpiresAt. Features automatic bcrypt password hashing via pre-save hook.
src/types/express.d.ts
: TypeScript global declaration expanding Express Request with req.user.
Middlewares
src/middleware/error.middleware.ts
: Global error handling interceptor catching thrown errors and formatting them cleanly.
src/middleware/validate.middleware.ts
: Validates incoming request body/params/query against Zod schemas.
src/middleware/rateLimiter.ts
: Rate-limiting middleware enforcing max 20 auth requests per 15 minutes per IP.
src/middleware/auth.middleware.ts
:
authenticate: Verifies JWT Bearer token or refreshToken cookie.
authorize(...roles): Role-based access control checking user roles against Student, Driver, Admin.
Authentication Module
src/validators/auth.validator.ts
: Zod validation schemas for registration, login, forgot/reset password, and OTP verification.
src/services/auth.service.ts
: Core business logic for student & driver registration, login authentication, token refresh, OTP generation, and password resets.
src/controllers/auth.controller.ts
: Express HTTP handlers calling AuthService and sending standard responses and HTTP-only cookies.
src/routes/auth.routes.ts
: API router mapping all 9 required auth endpoints:
POST /api/auth/register/student
POST /api/auth/register/driver
POST /api/auth/login
POST /api/auth/logout
POST /api/auth/forgot-password
POST /api/auth/reset-password
POST /api/auth/refresh-token
POST /api/auth/verify-otp
GET /api/auth/me
Application Entry
src/app.ts
: Express application bootstrap configuring security headers (helmet), CORS, cookie parsing, route mounting, and health check route (GET /health).
src/server.ts
: Launches MongoDB connection and starts listening on the configured port.
