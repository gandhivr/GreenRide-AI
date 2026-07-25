import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { StudentMaster } from './src/models/studentMaster.model.js';
import { PdfImportService } from './src/services/pdfImport.service.js';

dotenv.config();

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/greenride_db';

async function dumpPdfMaster() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB for StudentMaster PDF Extraction...');

    // Path to the Attendance PDF
    const pdfPath = path.join(process.cwd(), '..', 'SEM-4-FINAL ATTENDNACE SUMMERY-TILL-22.04.2026.pdf');
    console.log(`Importing attendance sheet PDF: ${pdfPath}`);

    const summary = await PdfImportService.importPdf(pdfPath, 'SEM-4-FINAL ATTENDNACE SUMMERY-TILL-22.04.2026.pdf');
    console.log('\n--- PDF IMPORT SUMMARY ---');
    console.log(summary);

    console.log('\n--- ALL RECORDS IN STUDENT MASTER DATABASE ---');
    const allRecords = await StudentMaster.find({}).lean();
    console.dir(allRecords, { depth: null });

    process.exit(0);
  } catch (error) {
    console.error('Error dumping PDF Master:', error);
    process.exit(1);
  }
}

dumpPdfMaster();
