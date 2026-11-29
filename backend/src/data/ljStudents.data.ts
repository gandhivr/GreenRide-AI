/**
 * Student master (roster) seed data.
 *
 * Real student names and enrollment numbers are personal data and must NOT live in git.
 * They are loaded at runtime from a private, git-ignored JSON file:
 *   - STUDENT_MASTER_SEED_FILE env var (absolute or relative to the backend folder), or
 *   - backend/private_data/ljStudents.json (default)
 *
 * File format: [{ "enrollmentNumber": "...", "studentName": "...", "universityName": "...", "mobileNumber": "N/A" }]
 *
 * In production, prefer the admin Student Master importer (CSV/PDF) instead of this seed.
 * Only clearly fictional demo records are kept in source so local demos keep working.
 */
import fs from 'fs';
import path from 'path';

export interface LJStudentRecord {
  enrollmentNumber: string;
  studentName: string;
  universityName: string;
  mobileNumber: string;
}

// Fictional demo records only (used by seeded demo/test accounts).
const DEMO_RECORDS: LJStudentRecord[] = [
  { enrollmentNumber: '2024CS101', studentName: 'Aditi Sharma', universityName: 'LJ University', mobileNumber: 'N/A' },
  { enrollmentNumber: '2024CS102', studentName: 'Ananya Iyer', universityName: 'LJ University', mobileNumber: 'N/A' },
  { enrollmentNumber: '2024CS103', studentName: 'Kabir Menon', universityName: 'LJ University', mobileNumber: 'N/A' },
  { enrollmentNumber: '2024CS104', studentName: 'Isha Rao', universityName: 'LJ University', mobileNumber: 'N/A' },
  { enrollmentNumber: '2024CS105', studentName: 'Dev Malhotra', universityName: 'LJ University', mobileNumber: 'N/A' },
];

function loadPrivateRoster(): LJStudentRecord[] {
  const configured = process.env.STUDENT_MASTER_SEED_FILE;
  const filePath = configured
    ? path.resolve(process.cwd(), configured)
    : path.resolve(process.cwd(), 'private_data', 'ljStudents.json');
  try {
    if (!fs.existsSync(filePath)) return [];
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((r: any) => r && typeof r.enrollmentNumber === 'string' && typeof r.studentName === 'string')
      .map((r: any) => ({
        enrollmentNumber: r.enrollmentNumber.trim(),
        studentName: r.studentName.trim(),
        universityName: r.universityName || 'LJ University',
        mobileNumber: r.mobileNumber || 'N/A',
      }));
  } catch {
    return [];
  }
}

export const ALL_LJ_STUDENTS: LJStudentRecord[] = [...loadPrivateRoster(), ...DEMO_RECORDS];
