import fs from 'fs';
import csv from 'csv-parser';
import { StudentMaster } from '../models/studentMaster.model.js';
import { logger } from '../config/logger.js';

export interface ImportSummary {
  totalProcessed: number;
  inserted: number;
  updated: number;
  skipped: number;
  errors: string[];
}

export class CsvImportService {
  /**
   * Parse CSV File and Upsert StudentMaster records
   */
  static async importCsv(filePath: string, sourceFileName: string): Promise<ImportSummary> {
    const records: any[] = [];

    return new Promise((resolve, reject) => {
      fs.createReadStream(filePath)
        .pipe(csv())
        .on('data', (row) => records.push(row))
        .on('end', async () => {
          try {
            const summary = await this.processRecords(records, sourceFileName);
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
  public static async processRecords(records: any[], sourceFileName: string): Promise<ImportSummary> {
    const summary: ImportSummary = {
      totalProcessed: records.length,
      inserted: 0,
      updated: 0,
      skipped: 0,
      errors: [],
    };

    for (const record of records) {
      try {
        const enrollmentNumber = this.getField(record, [
          'enrollment',
          'enrollmentnumber',
          'enrollment_no',
          'regno',
          'registrationno',
          'rollno',
          'id',
        ]);
        const studentName = this.getField(record, ['name', 'studentname', 'fullname', 'student']);
        const universityName =
          this.getField(record, ['university', 'college', 'institute', 'campus']) || 'LJ University';
        const mobileNumber = this.getField(record, ['mobile', 'phone', 'contact', 'mobilenumber']);

        if (!enrollmentNumber || !studentName) {
          summary.skipped++;
          continue;
        }

        const existing = await StudentMaster.findOne({
          enrollmentNumber: enrollmentNumber.toUpperCase(),
        });

        if (existing) {
          existing.studentName = studentName;
          existing.universityName = universityName;
          if (mobileNumber) existing.mobileNumber = mobileNumber;
          existing.sourceFile = sourceFileName;
          await existing.save();
          summary.updated++;
        } else {
          await StudentMaster.create({
            enrollmentNumber: enrollmentNumber.toUpperCase(),
            studentName,
            universityName,
            mobileNumber: mobileNumber || 'N/A',
            sourceFile: sourceFileName,
          });
          summary.inserted++;
        }
      } catch (err: any) {
        summary.errors.push(`Row error: ${err.message}`);
        summary.skipped++;
      }
    }

    logger.info(`[CSV IMPORT COMPLETE] Inserted: ${summary.inserted}, Updated: ${summary.updated}`);
    return summary;
  }

  private static getField(record: any, possibleKeys: string[]): string {
    for (const key of Object.keys(record)) {
      const normalizedKey = key.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (possibleKeys.includes(normalizedKey)) {
        return (record[key] || '').toString().trim();
      }
    }
    return '';
  }
}
