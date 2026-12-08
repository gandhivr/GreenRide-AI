import fs from 'fs';
import mongoose from 'mongoose';
import csv from 'csv-parser';
import { StudentMaster } from '../models/studentMaster.model.js';
import { logger } from '../config/logger.js';
import { resolveInstituteCode } from '../config/campus.js';

export interface ImportSummary {
  totalProcessed: number;
  inserted: number;
  updated: number;
  skipped: number;
  errors: string[];
  /** M5: rows whose record now carries a known institute code. */
  withInstitute: number;
  /** M5: institute values the config does not know, with how many rows had each (nothing is stored for them). */
  unknownInstitutes: Record<string, number>;
  /** M5: accounts whose campus access the import confirmed (filled in by the controller). */
  affiliationsUpdated?: number;
}

export interface ImportOptions {
  /** Applies to rows that have no institute column value. Must already be a known code. */
  defaultInstituteCode?: string | null;
  /** Collects the roster record ids this import inserted or updated (for the affiliation sync). */
  touched?: mongoose.Types.ObjectId[];
}

// Header aliases, normalised the same way as the headers (lower case, letters and digits only) and
// tried in this order - so "Enrollment No." / "Enrollment_No" match and a serial "ID" column only wins
// when nothing better exists (N13: the old list held 'enrollment_no', which never matched anything).
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const ENROLLMENT_KEYS = [
  'enrollmentnumber', 'enrollmentno', 'enrollment', 'enrolmentnumber', 'enrolmentno', 'enrolment',
  'registrationnumber', 'registrationno', 'regno', 'rollnumber', 'rollno', 'studentid', 'id',
].map(norm);
const NAME_KEYS = ['studentname', 'name', 'fullname', 'student'].map(norm);
const UNIVERSITY_KEYS = ['university', 'universityname'].map(norm);
const INSTITUTE_KEYS = ['institutecode', 'institute', 'college', 'campus'].map(norm);
const MOBILE_KEYS = ['mobile', 'mobilenumber', 'phone', 'contact'].map(norm);

export class CsvImportService {
  /**
   * Parse CSV File and Upsert StudentMaster records
   */
  static async importCsv(filePath: string, sourceFileName: string, options: ImportOptions = {}): Promise<ImportSummary> {
    const records: any[] = [];

    return new Promise((resolve, reject) => {
      fs.createReadStream(filePath)
        .pipe(csv())
        .on('data', (row) => records.push(row))
        .on('end', async () => {
          try {
            const summary = await this.processRecords(records, sourceFileName, options);
            // Delete temp file after import
            if (fs.existsSync(filePath)) {
              fs.unlinkSync(filePath);
            }
            resolve(summary);
          } catch (error: any) {
            reject(error);
          }
        })
        .on('error', (err) => reject(err));
    });
  }

  /**
   * Process records array and upsert into StudentMaster
   */
  public static async processRecords(records: any[], sourceFileName: string, options: ImportOptions = {}): Promise<ImportSummary> {
    const summary: ImportSummary = {
      totalProcessed: records.length,
      inserted: 0,
      updated: 0,
      skipped: 0,
      errors: [],
      withInstitute: 0,
      unknownInstitutes: {},
    };

    for (const record of records) {
      try {
        const enrollmentNumber = this.getField(record, ENROLLMENT_KEYS);
        const studentName = this.getField(record, NAME_KEYS);
        // Only a "university" column names the university; institute/college/campus are institutes (M5).
        const universityName = this.getField(record, UNIVERSITY_KEYS) || 'LJ University';
        const mobileNumber = this.getField(record, MOBILE_KEYS);
        const rawInstitute = this.getField(record, INSTITUTE_KEYS);

        if (!enrollmentNumber || !studentName) {
          summary.skipped++;
          continue;
        }

        // Exact match against the configured institute codes only; an unknown value is counted and
        // stores nothing (an existing code is never wiped by it).
        let instituteCode: string | null = null;
        if (rawInstitute) {
          instituteCode = resolveInstituteCode(rawInstitute);
          if (!instituteCode) summary.unknownInstitutes[rawInstitute] = (summary.unknownInstitutes[rawInstitute] ?? 0) + 1;
        }

        const existing = await StudentMaster.findOne({
          enrollmentNumber: enrollmentNumber.toUpperCase(),
        });
        // The upload's default institute fills only a record that has none; it never moves a student
        // to another institute (a value in the row itself does).
        if (!rawInstitute && options.defaultInstituteCode && !existing?.instituteCode) {
          instituteCode = options.defaultInstituteCode;
        }

        let saved;
        if (existing) {
          existing.studentName = studentName;
          existing.universityName = universityName;
          if (mobileNumber) existing.mobileNumber = mobileNumber;
          if (instituteCode) existing.instituteCode = instituteCode;
          existing.sourceFile = sourceFileName;
          saved = await existing.save();
          summary.updated++;
        } else {
          saved = await StudentMaster.create({
            enrollmentNumber: enrollmentNumber.toUpperCase(),
            studentName,
            universityName,
            mobileNumber: mobileNumber || 'N/A',
            sourceFile: sourceFileName,
            ...(instituteCode ? { instituteCode } : {}),
          });
          summary.inserted++;
        }
        if (saved.instituteCode) summary.withInstitute++;
        options.touched?.push(saved._id as mongoose.Types.ObjectId);
      } catch (err: any) {
        summary.errors.push(`Row error: ${err.message}`);
        summary.skipped++;
      }
    }

    logger.info(`[CSV IMPORT COMPLETE] Inserted: ${summary.inserted}, Updated: ${summary.updated}, With institute: ${summary.withInstitute}`);
    return summary;
  }

  /** The value of the first alias (in alias order) that matches a header, compared normalised. */
  private static getField(record: any, aliases: string[]): string {
    const keys = Object.keys(record).map((k) => ({ k, n: norm(k) }));
    for (const alias of aliases) {
      const hit = keys.find((x) => x.n === alias);
      if (hit) {
        const value = (record[hit.k] ?? '').toString().trim();
        if (value) return value;
      }
    }
    return '';
  }
}
