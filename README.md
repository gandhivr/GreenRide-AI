> **New to the project? Read [START_HERE.md](START_HERE.md) first:** current status, how to run it locally, the safety rules and how we work together.
> Parts of this document are out of date; docs/release/HANDOVER.md is the current status.

# 🌿 GreenRide.AI — Smart Campus Electric Mobility & AI Verification Platform

[![LJ University](https://img.shields.io/badge/Campus-LJ%20University%20MSc(IT)-10b981?style=for-the-badge)](https://www.ljku.edu.in)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=for-the-badge)](LICENSE)

Welcome to **GreenRide.AI** — an intelligent, eco-friendly campus electric mobility and verification platform built specifically for **L. J. University (L. J. School of Computer Applications, Ahmedabad)**.

GreenRide.AI combines **multi-orientation OCR** of ID cards, **roster-backed ID checks with a human reviewer for everything else**, **automated emails** and **role-based admin access** for students, drivers and administrators.

---

## 📸 Phase 1 Architecture & Core Features

### 1. 🪪 Smart Student Verification & Multi-Angle OCR Engine
- **Smartphone Camera Compatibility**: Handles portrait, rotated (`90°`, `180°`, `270°`), or mirrored (`flop`) ID card photos taken from smartphones (such as Samsung Galaxy A34 5G).
- **OCR Engine**: Powered by **Tesseract.js** and **Sharp**. Automatically tests 6 geometric transforms to extract maximum clarity student details.
- **Roster-backed matching**: an ID is marked verified automatically only when the enrollment number read from the card finds a roster record, that record's name appears on the card, and it matches the account name (one roster record can back one account). Anything else goes to a Verification Reviewer. The fuzzy match score is shown to reviewers for information only; it never approves an ID by itself.

### 2. 📚 Student roster (`StudentMaster`)
- Real student names and enrollment numbers are personal data and are not kept in git.
- `npm run seed:students` loads the roster from a private, git-ignored file (`backend/private_data/ljStudents.json`, or the path in `STUDENT_MASTER_SEED_FILE`). Without that file only 5 fictional demo records are loaded.
- On a live server the roster is imported through the admin Student Master importer (PDF; System Admin only). The uploaded sheet is deleted right after import. CSV upload is currently rejected: the upload filter (`backend/src/middleware/upload.middleware.ts`) accepts only JPG, PNG, WEBP and PDF files, so a CSV never reaches the importer's CSV branch. CSV support is planned for M5.

### 3. 🛡️ Admin Audit & Verification Dashboard (`/admin/students`)
- **Audit Modal**: shows the extracted OCR data next to the matched roster record (if any) with an informational match score. The score does not decide the outcome; the roster rule above does, or a reviewer.
- **One-Click Approval / Rejection**: Instantly updates user access privileges and notifies the student.
- **Master Database Manager**: View and search up to 500 records with drag-and-drop attendance sheet importer (PDF only for now; CSV uploads are rejected, see above).

### 4. 📧 Automated Gmail SMTP Email Dispatcher
- Dispatches personalized HTML emails when an admin approves or rejects a student verification request.
- Directs approved students to access their **Student Dashboard** (`http://localhost:8080/student/dashboard`).

### 5. 🧹 Draft Registration Auto-Cleanup & Dev Rate Limiter
- Automatically releases email addresses if a student exits or encounters an error before uploading an ID card.
- Bypasses rate limiting during local development (`NODE_ENV=development`) for unblocked testing.

---

## 🛠️ Technology Stack

### Frontend (`/GreenRidemainV1`)
- **Framework**: TanStack Start (SSR) + TanStack Router + React 18
- **Styling**: Vanilla CSS Design Tokens + TailwindCSS + Lucide Icons
- **Animations**: Framer Motion
- **Port**: `http://localhost:8080`

### Backend (`/backend`)
- **Runtime**: Node.js (v18+) with TypeScript (v5.7+) & ES Modules
- **API Framework**: Express.js (v4.21+)
- **Database**: MongoDB Atlas / Local MongoDB via Mongoose ODM
- **Image & OCR Processing**: `sharp` + `tesseract.js`
- **Email Service**: Nodemailer (Gmail SMTP)
- **Port**: `http://localhost:5000`

---

## 📁 Project Directory Structure

```text
Green_Campus_Ride/
├── GreenRidemainV1/               # Frontend Application (React + TanStack Start)
│   ├── src/
│   │   ├── routes/
│   │   │   ├── admin._app.students.tsx   # Admin Verification & Audit Dashboard
│   │   │   ├── student.id-upload.tsx     # Student ID Upload & Direct Verification
│   │   │   ├── student.register.tsx      # Student Registration Form
│   │   │   └── ...
│   │   └── components/
│   └── vite.config.ts
│
├── backend/                        # Express + Node.js TypeScript API Server
│   ├── src/
│   │   ├── controllers/
│   │   │   ├── auth.controller.ts        # Auth & Registration Endpoints
│   │   │   ├── verification.controller.ts# Verification Audit & Approval Logic
│   │   │   └── studentMaster.controller.ts# Master Database Endpoints
│   │   ├── models/
│   │   │   ├── user.model.ts             # User Schema (Student/Driver/Admin)
│   │   │   ├── studentMaster.model.ts    # LJ University Master Attendance Schema
│   │   │   └── notification.model.ts     # Audit Alert Schema
│   │   ├── services/
│   │   │   ├── ocr.service.ts            # Multi-Angle & Mirror OCR Engine
│   │   │   ├── verification.service.ts   # Fuzzy Scoring & Match Engine
│   │   │   └── email.service.ts          # Gmail SMTP Email Dispatcher
│   │   └── middleware/
│   │       └── rateLimiter.ts            # Rate Limiting Middleware
│   ├── populate-all-267-lj-students.ts  # Roster seed (npm run seed:students; reads a private, git-ignored file)
│   ├── clear-student-registrations.ts   # Cleanup Utility Script
│   └── package.json
│
├── Phase_1_Integration_Report.md  # Detailed Technical Integration Audit Report
└── README.md                       # Master Repository Documentation
```

---

## 🚀 Quick Start Guide

### 1. Prerequisites
- **Node.js**: v18.0.0 or higher
- **MongoDB**: Local MongoDB running on `mongodb://localhost:27017` or MongoDB Atlas URI

### 2. Backend Setup
```bash
# Navigate to backend folder
cd backend

# Install dependencies
npm install

# Build TypeScript
npm run build

# Optional: load the student roster from a private, git-ignored file
# (without it only 5 fictional demo records are loaded)
npm run seed:students

# Start Development Server (Runs on http://localhost:5000)
npm run dev
```

### 3. Frontend Setup
```bash
# In a new terminal, navigate to GreenRidemainV1 folder
cd GreenRidemainV1

# Install dependencies
npm install

# Start Frontend Development Server (Runs on http://localhost:8080)
npm run dev
```

---

## ⚙️ Environment Variables (`backend/.env`)

Create a `.env` file in the `backend/` directory:

```env
PORT=5000
NODE_ENV=development

# Database
MONGO_URI=mongodb://localhost:27017/greenride_db

# Security
JWT_ACCESS_SECRET=your_super_secret_access_key_change_in_production
JWT_ACCESS_EXPIRATION=15m
JWT_REFRESH_SECRET=your_super_secret_refresh_key_change_in_production
JWT_REFRESH_EXPIRATION=7d

# CORS
CLIENT_URL=http://localhost:8080

# Email Service (Gmail SMTP)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=greenrideai@gmail.com
SMTP_PASS=your_gmail_app_password
SMTP_FROM="GreenRide AI <greenrideai@gmail.com>"
```

---

## 🧪 Verification & Workflow Testing

1. **Student Registration**:
   - Open `http://localhost:8080/student/register` -> Enter student details and receive 6-digit OTP.
2. **ID Upload & Verification**:
   - Navigate to `http://localhost:8080/student/id-upload`.
   - Enter your full name and enrollment number, then upload a photo of the ID card.
   - The ID is marked verified automatically only if the enrollment number read from the card finds a roster record whose name is on the card and matches your account name. Otherwise it waits for a Verification Reviewer. The student never sees a match score; reviewers see an advisory score, which can read 100 but never approves an ID by itself.
3. **Admin Review & Approval**:
   - Log in as Admin at `http://localhost:8080/admin/students`.
   - Click **View Audit** to review the side-by-side comparison modal.
   - Click **Approve Student Access**. The student receives an automated Gmail approval email and gain full web access!

---

## 📜 License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.

Developed with ❤️ for **L. J. University Campus Electric Mobility**.
 
