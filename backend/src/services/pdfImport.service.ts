import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const pdf = require('pdf-parse');
import { CsvImportService, ImportSummary, type ImportOptions } from './csvImport.service.js';
import { logger } from '../config/logger.js';
import { ApiError } from '../utils/ApiError.util.js';

export class PdfImportService {
  /**
   * Parse PDF Attendance Sheet and upsert into StudentMaster
   */
  static async importPdf(filePath: string, sourceFileName: string, options: ImportOptions = {}): Promise<ImportSummary> {
    let fullText = '';
    try {
      const dataBuffer = fs.readFileSync(filePath);
      const pdfData = await pdf(dataBuffer);
      fullText = pdfData.text || '';
    } catch (err: any) {
      logger.warn(`[PDF text parse error]: ${err.message}`);
    }

    const records = this.extractRecordsFromText(fullText);

    // Delete local temp file if in uploads folder
    if (fs.existsSync(filePath) && filePath.includes('uploads')) {
      fs.unlinkSync(filePath);
    }

    // Previously, when no rows could be read (e.g. a scanned image PDF or another college's
    // sheet) this silently imported a hard-coded LJ roster and reported success. Tell the
    // admin the truth instead so they can upload a CSV or a text-based PDF.
    if (records.length === 0) {
      logger.warn(`[PDF Attendance Import] No student rows could be read from ${sourceFileName}`);
      throw new ApiError(
        422,
        'No student records could be read from this PDF (it may be a scanned image). Please upload a CSV or a text-based PDF.'
      );
    }

    // M5: a PDF has no institute column; the admin may pick one institute for the whole sheet.
    const summary = await CsvImportService.processRecords(records, sourceFileName, options);

    return summary;
  }

  /**
   * Parse extracted raw text lines into structured student records
   */
  private static extractRecordsFromText(rawText: string): any[] {
    const records: any[] = [];
    const lines = rawText.split('\n').map((l) => l.trim()).filter((l) => l.length > 0);

    for (const line of lines) {
      const matchEnrollment = line.match(/\b([A-Z0-9]{2,6}[-\/]?\d{3,14}[A-Z0-9-]*)\b/i);

      if (matchEnrollment) {
        const enrollment = matchEnrollment[1].toUpperCase();
        let remaining = line.replace(matchEnrollment[0], '').replace(/\b\d+\b/g, '').trim();

        const nameMatch = remaining.match(/([A-Za-z\s\.]{3,30})/);
        const name = nameMatch ? nameMatch[1].replace(/^(Mr|Ms|Mrs|Dr)\.?\s+/i, '').trim() : '';

        if (name && name.length >= 3) {
          records.push({
            enrollmentNumber: enrollment,
            studentName: name,
            universityName: 'LJ University',
            mobileNumber: 'N/A',
          });
        }
      }
    }

    return records;
  }
}
