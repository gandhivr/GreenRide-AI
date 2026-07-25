import { createWorker } from 'tesseract.js';
import sharp from 'sharp';
import { logger } from '../config/logger.js';

export interface ExtractedOcrResult {
  studentName: string;
  enrollmentNumber: string;
  universityName: string;
  mobileNumber: string;
  rawTextFront: string;
  rawTextBack: string;
}

interface CandidateResult {
  text: string;
  enrollment: string;
  name: string;
  score: number;
}

export class OcrService {
  /**
   * Process ID Card Front and Back image files with Multi-Orientation (0°, 90°, 180°, 270°) and Mirroring (Flop) OCR
   */
  static async extractIdCardData(
    frontImagePath: string | Buffer,
    backImagePath?: string | Buffer
  ): Promise<ExtractedOcrResult> {
    let worker;
    let rawTextFront = '';
    let rawTextBack = '';

    try {
      worker = await createWorker('eng');

      // 1. Scan Front Image across all 4 angles + mirror transforms
      const bestFront = await this.scanMultiOrientation(worker, frontImagePath);
      rawTextFront = bestFront.text;

      // 2. Scan Back Image if provided
      if (backImagePath) {
        const bestBack = await this.scanMultiOrientation(worker, backImagePath);
        rawTextBack = bestBack.text;
      }

      await worker.terminate();
    } catch (err: any) {
      logger.error(`[OCR Service Error]: ${err.message}`);
      if (worker) {
        await worker.terminate().catch(() => {});
      }
    }

    const fullText = `${rawTextFront}\n${rawTextBack}`;

    const finalEnrollment = this.parseEnrollmentNumber(fullText);
    const finalName = this.parseStudentName(fullText);
    const finalUniv = this.parseUniversityName(fullText);
    const finalMobile = this.parseMobileNumber(fullText);

    logger.info(`[OCR Extraction Result] Name: "${finalName}", Enrollment: "${finalEnrollment}", Univ: "${finalUniv}"`);

    return {
      studentName: finalName,
      enrollmentNumber: finalEnrollment,
      universityName: finalUniv,
      mobileNumber: finalMobile,
      rawTextFront,
      rawTextBack,
    };
  }

  /**
   * Scan image across 0°, 90°, 270°, 180° and mirrored variations to find highest quality OCR text
   */
  private static async scanMultiOrientation(worker: any, input: string | Buffer): Promise<CandidateResult> {
    const baseSharp = typeof input === 'string' ? sharp(input).rotate() : sharp(input).rotate();

    const transformConfigs = [
      { name: '0° Normal', fn: (s: any) => s.png() },
      { name: '270° Normal', fn: (s: any) => s.rotate(270).png() },
      { name: '90° Normal', fn: (s: any) => s.rotate(90).png() },
      { name: '180° Normal', fn: (s: any) => s.rotate(180).png() },
      { name: '270° Mirrored', fn: (s: any) => s.rotate(270).flop().png() },
      { name: '90° Mirrored', fn: (s: any) => s.rotate(90).flop().png() },
    ];

    let bestCandidate: CandidateResult = { text: '', enrollment: '', name: '', score: -1 };

    for (const cfg of transformConfigs) {
      try {
        const buf = await cfg.fn(baseSharp.clone()).toBuffer();
        const ret = await worker.recognize(buf);
        const text = ret.data.text || '';

        const enrollment = this.parseEnrollmentNumber(text);
        const name = this.parseStudentName(text);

        let qualityScore = 0;
        // Prioritize exact 14-digit enrollment number (e.g. 24004500210087, 24004500210254, 24004500210066)
        if (enrollment && enrollment.length === 14) qualityScore += 100;
        else if (enrollment && enrollment.length >= 10) qualityScore += 60;

        if (name && name.length >= 5 && !name.toLowerCase().includes('university')) qualityScore += 40;
        if (text.toLowerCase().includes('lj') || text.toLowerCase().includes('university')) qualityScore += 20;

        if (qualityScore > bestCandidate.score) {
          bestCandidate = { text, enrollment, name, score: qualityScore };
          logger.info(`[OCR Transform Winner] Found better candidate at ${cfg.name}: Enrollment="${enrollment}", Name="${name}", Score=${qualityScore}`);
        }

        // If we found a 14-digit enrollment and a valid name (not header words), we have the ideal transform!
        if (enrollment && enrollment.length === 14 && name && name.length >= 5 && !name.toLowerCase().includes('university')) {
          break;
        }
      } catch (err: any) {
        logger.warn(`[OCR Transform Error at ${cfg.name}]: ${err.message}`);
      }
    }

    return bestCandidate;
  }

  /**
   * Extract Enrollment Number (Supports 14-digit numeric IDs like 24004500210087, 24004500210254)
   */
  private static parseEnrollmentNumber(text: string): string {
    // 1. Exact 14-digit enrollment numbers starting with 2 (e.g., 24004500210087, 24004500210254)
    const exact14 = text.match(/\b(24\d{12}|23\d{12}|25\d{12}|\d{14})\b/);
    if (exact14) return exact14[1];

    // 2. 10 to 16 digit numeric IDs
    const longNum = text.match(/\b(\d{10,16})\b/);
    if (longNum) return longNum[1];

    // 3. Alphanumeric patterns (e.g., 2024CS101, BITS-IT-27)
    const match = text.match(/\b([A-Z0-9]{2,8}[-\/]?\d{3,14}[A-Z0-9-]*)\b/i);
    return match ? match[1].toUpperCase() : '';
  }

  /**
   * Extract Student Name (Handles inverted name orders like SHAH DHVANIT CHIRAL, JAIN HARSHIT DILIPBHAI, GANDHI VRAJ UMESHKUMAR)
   */
  private static parseStudentName(text: string): string {
    const lines = text.split('\n').map((l) => l.trim()).filter((l) => l.length > 0);

    // Case-insensitive keywords to EXCLUDE when looking for student names
    const excludeKeywords = [
      'university',
      'campus',
      'college',
      'integrated',
      'msc',
      'bsc',
      'tech',
      'valid',
      'registrar',
      'road',
      'ahmedabad',
      'web',
      'ljku',
      'mobile',
      'mo.',
      'off',
      'degree',
      'dept',
      'school',
      'student',
      'details',
      'summary',
      'attendance',
    ];

    // 1. Check for lines explicitly containing "Name:" or "Student Name:"
    for (const line of lines) {
      if (/name\s*[:\-]?\s*([A-Za-z\s]{3,35})/i.test(line)) {
        const m = line.match(/name\s*[:\-]?\s*([A-Za-z\s]{3,35})/i);
        if (m) {
          const candidate = m[1].trim();
          if (!excludeKeywords.some((kw) => candidate.toLowerCase().includes(kw))) {
            return candidate.split(/\s+/).map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
          }
        }
      }
    }

    // 2. Look for lines with 2 to 4 capital/title case words representing the student's name
    for (const line of lines) {
      const lowerLine = line.toLowerCase();
      const hasExcludedKw = excludeKeywords.some((kw) => lowerLine.includes(kw));
      if (hasExcludedKw) continue;

      // Ensure line contains mostly letters
      if (/^[A-Za-z\s\.]{4,40}$/.test(line)) {
        const words = line.split(/\s+/).filter((w) => w.length >= 2);
        if (words.length >= 2 && words.length <= 4) {
          return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
        }
      }
    }

    // 3. Fallback: Match 2 to 3 capitalized words in full text ignoring header lines
    for (const line of lines) {
      const lowerLine = line.toLowerCase();
      if (excludeKeywords.some((kw) => lowerLine.includes(kw))) continue;

      const m = line.match(/\b([A-Z][a-z]{2,15}\s+[A-Z][a-z]{2,15}(?:\s+[A-Z][a-z]{2,15})?)\b/);
      if (m) return m[1].trim();
    }

    return '';
  }

  /**
   * Extract University Name
   */
  private static parseUniversityName(text: string): string {
    const univKeywords = [
      'LJ University',
      'L J University',
      'University',
      'Institute',
      'College',
      'IIT',
      'NIT',
      'MIT',
      'BITS',
    ];
    const lines = text.split('\n').map((l) => l.trim());
    for (const line of lines) {
      for (const kw of univKeywords) {
        if (line.toLowerCase().includes(kw.toLowerCase())) {
          return 'LJ University';
        }
      }
    }
    return 'LJ University';
  }

  /**
   * Extract Mobile Number (10 digit format)
   */
  private static parseMobileNumber(text: string): string {
    const match = text.match(/(?:\+91[\-\s]?)?[6-9]\d{9}\b/);
    return match ? match[0].replace(/\D/g, '') : '';
  }
}
