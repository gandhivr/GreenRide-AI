import 'multer';
import { Request, Response } from 'express';
import { StudentMaster } from '../models/studentMaster.model.js';
import { CsvImportService } from '../services/csvImport.service.js';
import { PdfImportService } from '../services/pdfImport.service.js';
import { catchAsync } from '../utils/catchAsync.util.js';
import { sendResponse } from '../utils/response.util.js';
import { ApiError } from '../utils/ApiError.util.js';
import mongoose from 'mongoose';
import { resolveInstituteCode } from '../config/campus.js';
import { AdminService } from '../services/admin.service.js';
import { AffiliationService } from '../services/affiliation.service.js';

export class StudentMasterController {
  /**
   * POST /api/student-master/import
   * Upload Attendance Sheet (PDF or CSV)
   */
  static importAttendanceSheet = catchAsync(async (req: Request, res: Response): Promise<void> => {
    if (!req.file) {
      throw new ApiError(400, 'Please upload a PDF or CSV attendance sheet file');
    }

    const filePath = req.file.path;
    const fileName = req.file.originalname;
    const ext = fileName.split('.').pop()?.toLowerCase();

    // M5: optional institute for rows that have none (e.g. a PDF sheet). Must be a known code.
    const rawInstitute = typeof req.body?.instituteCode === 'string' ? req.body.instituteCode.trim() : '';
    const defaultInstituteCode = rawInstitute ? resolveInstituteCode(rawInstitute) : null;
    const touched: mongoose.Types.ObjectId[] = [];

    let summary;
    try {
      if (rawInstitute && !defaultInstituteCode) {
        throw ApiError.withCode(400, 'Unknown institute. Choose one from the list.', 'UNKNOWN_INSTITUTE');
      }
      if (ext === 'csv') {
        summary = await CsvImportService.importCsv(filePath, fileName, { defaultInstituteCode, touched });
      } else if (ext === 'pdf') {
        summary = await PdfImportService.importPdf(filePath, fileName, { defaultInstituteCode, touched });
      } else {
        throw new ApiError(400, 'Unsupported file format. Please upload a PDF or CSV file.');
      }
    } finally {
      // The roster sheet is personal data: it is never kept after the import.
      await import('fs').then((fs) => fs.promises.unlink(filePath)).catch(() => undefined);
    }

    // M5: accounts holding these roster records get their campus from the institute (never over a
    // reviewer's decision). Then the import is audited with counts only - no names, no numbers.
    summary.affiliationsUpdated = touched.length ? await AffiliationService.syncFromRoster({ rosterIds: touched }) : 0;
    await AdminService.logAction({
      adminId: String((req as any).user._id),
      action: 'ROSTER_IMPORTED',
      targetType: 'SYSTEM',
      metadata: {
        fileType: ext,
        defaultInstituteCode,
        totalProcessed: summary.totalProcessed,
        inserted: summary.inserted,
        updated: summary.updated,
        skipped: summary.skipped,
        withInstitute: summary.withInstitute,
        unknownInstituteValues: Object.keys(summary.unknownInstitutes).length,
        affiliationsUpdated: summary.affiliationsUpdated,
      },
      ipAddress: req.ip,
    });

    sendResponse(res, 200, 'Attendance sheet imported successfully', {
      fileName,
      summary,
    });
  });

  /**
   * GET /api/student-master
   * List all master student records with search/pagination
   */
  static listStudents = catchAsync(async (req: Request, res: Response): Promise<void> => {
    const { search, limit = '100', page = '1' } = req.query;
    const query: any = {};
    if ((search !== undefined && (typeof search !== 'string' || search.length > 100)) ||
        typeof limit !== 'string' || typeof page !== 'string' ||
        !/^\d+$/.test(limit) || !/^\d+$/.test(page) ||
        Number(limit) < 1 || Number(limit) > 500 || Number(page) < 1 || Number(page) > 100000) {
      throw new ApiError(400, 'Invalid search or pagination');
    }

    if (search) {
      const literalSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = [
        { enrollmentNumber: new RegExp(literalSearch, 'i') },
        { studentName: new RegExp(literalSearch, 'i') },
        { universityName: new RegExp(literalSearch, 'i') },
      ];
    }

    const l = parseInt(limit as string, 10);
    const p = parseInt(page as string, 10);

    const students = await StudentMaster.find(query)
      .limit(l)
      .skip((p - 1) * l)
      .sort({ createdAt: -1 });

    const total = await StudentMaster.countDocuments(query);

    sendResponse(res, 200, 'Master student records fetched successfully', {
      students,
      total,
      page: p,
      pages: Math.ceil(total / l),
    });
  });
}
