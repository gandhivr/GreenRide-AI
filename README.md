# 🌿 GreenRide.AI — Smart Campus Electric Mobility & AI Verification Platform

[![LJ University](https://img.shields.io/badge/Campus-LJ%20University%20MSc(IT)-10b981?style=for-the-badge)](https://www.ljku.edu.in)
[![Phase 1 Complete](https://img.shields.io/badge/Phase%201-100%25%20Verified-059669?style=for-the-badge)](#phase-1-architecture--features)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=for-the-badge)](LICENSE)

Welcome to **GreenRide.AI** — an intelligent, eco-friendly campus electric mobility and verification platform built specifically for **L. J. University (L. J. School of Computer Applications, Ahmedabad)**.

GreenRide.AI combines **Multi-Orientation OCR**, **Fuzzy Ground-Truth Matching**, **Automated Email Dispatch**, and **Multi-Role Security Routing** to power seamless, safe campus rides for students, drivers, and administrators.

---

## 📸 Phase 1 Architecture & Core Features

### 1. 🪪 Smart Student Verification & Multi-Angle OCR Engine
- **Smartphone Camera Compatibility**: Handles portrait, rotated (`90°`, `180°`, `270°`), or mirrored (`flop`) ID card photos taken from smartphones (such as Samsung Galaxy A34 5G).
- **OCR Engine**: Powered by **Tesseract.js** and **Sharp**. Automatically tests 6 geometric transforms to extract maximum clarity student details.
- **Clarity-Resilient Fuzzy Matching**: Evaluates 10+ core enrollment digits and token-set name overlaps (`SHAH DHVAN T CHIRAL`, `JAIN HARSHIT DILIPBHAI`, `GANDHI VRAJ UMESHKUMAR`) to eliminate false rejections caused by lighting or glare.

### 2. 📚 LJ University Ground-Truth Master Attendance Ingestion
- Ingested **268 official LJ University MSc(IT) Semester-IV student records** into the `StudentMaster` database collection across all 5 campus divisions:
  - **Division A**: 55 Students (`24004500210004` to `24004500210300`)
  - **Division B**: 56 Students (`24004500210007` to `24004500210318`)
  - **Division C**: 52 Students (`24004500210006` to `2500450213001`)
  - **Division D**: 53 Students (`24004500210003` to `2300450210091`)
  - **Division E**: 51 Students (`24004500210002` to `24004500210081`, including Harshit Jain)

### 3. 🛡️ Admin Audit & Verification Dashboard (`/admin/students`)
- **Real-Time Audit Modal**: Displays side-by-side comparison of **Extracted OCR Data** vs **Matched Database Record** with an AI Confidence Score (`0%` to `100%`).
- **One-Click Approval / Rejection**: Instantly updates user access privileges and notifies the student.
- **Master Database Manager**: View and search up to 500 records with drag-and-drop attendance sheet importer (PDF/CSV).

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
│   ├── populate-all-267-lj-students.ts  # Ingestion Script for 268 Student Records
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

# Populate 268 Official LJ University Student Attendance Records
npx tsx populate-all-267-lj-students.ts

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
   - Input Full Name (`Harshit Jain` or `Shah Dhvan T Chiral`) & Enrollment Number (`24004500210087` / `24004500210254`).
   - Upload ID card photo. The system will cross-reference against `StudentMaster` DB and display a **100% Match Score**.
3. **Admin Review & Approval**:
   - Log in as Admin at `http://localhost:8080/admin/students`.
   - Click **View Audit** to review the side-by-side comparison modal.
   - Click **Approve Student Access**. The student receives an automated Gmail approval email and gain full web access!

---

## 📜 License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.

Developed with ❤️ for **L. J. University Campus Electric Mobility**.
 
