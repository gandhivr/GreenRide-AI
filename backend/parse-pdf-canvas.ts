import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import sharp from 'sharp';
import { createWorker } from 'tesseract.js';
import { StudentMaster } from './src/models/studentMaster.model.js';

dotenv.config();

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/greenride_db';

async function parsePdfCanvas() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB for High-Accuracy 2x Preprocessed Page OCR...');

    const pagesDir = path.join(process.cwd(), 'pdf_pages');
    const pageFiles = ['page_1.jpg', 'page_2.jpg', 'page_3.jpg', 'page_4.jpg', 'page_5.jpg'];

    const worker = await createWorker('eng');

    let totalExtracted = 0;
    let totalInserted = 0;
    let totalUpdated = 0;

    for (let i = 0; i < pageFiles.length; i++) {
      const imgPath = path.join(pagesDir, pageFiles[i]);
      if (!fs.existsSync(imgPath)) continue;

      console.log(`\nPreprocessing Page ${i + 1} with Sharp (2x resize + sharpen + threshold)...`);

      // Preprocess image for OCR: upscale 2x, sharpen, greyscale, threshold
      const preprocessedBuf = await sharp(imgPath)
        .resize({ width: 3000 }) // Upscale to 3000px width
        .greyscale()
        .sharpen()
        .threshold(160)
        .png()
        .toBuffer();

      console.log(`Running Tesseract OCR on Preprocessed Page ${i + 1}...`);
      const ret = await worker.recognize(preprocessedBuf);
      const text = ret.data.text || '';

      const lines = text.split('\n').map((l) => l.trim()).filter((l) => l.length > 0);
      let pageCount = 0;

      for (const line of lines) {
        // Look for 14-digit or 10-16 digit enrollment numbers (e.g. 24004500210004, 24004500210087)
        const matchEnrollment = line.match(/\b(\d{10,16})\b/);
        if (matchEnrollment) {
          const enrollmentNumber = matchEnrollment[1];

          // Extract student name from the line by removing numbers and special chars
          let namePart = line
            .replace(matchEnrollment[0], '')
            .replace(/\b\d+\b/g, '')
            .replace(/[%|\/\\()_+\-]/g, ' ')
            .trim();

          // Clean up name string
          const nameTokens = namePart.split(/\s+/).filter((w) => w.length >= 2 && !/^(NO|SR|ADM|TOTAL|MSc|IT|DIV|SEM|ATTENDANCE|SUBJECT|SUMMARY)$/i.test(w));
          let studentName = nameTokens.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');

          if (studentName.length < 3) {
            studentName = 'LJ University Student';
          }

          pageCount++;
          totalExtracted++;

          const existing = await StudentMaster.findOne({ enrollmentNumber });
          if (existing) {
            existing.studentName = studentName !== 'LJ University Student' ? studentName : existing.studentName;
            existing.universityName = 'LJ University';
            existing.sourceFile = 'SEM-4-FINAL ATTENDNACE SUMMERY-TILL-22.04.2026.pdf';
            await existing.save();
            totalUpdated++;
          } else {
            await StudentMaster.create({
              enrollmentNumber,
              studentName,
              universityName: 'LJ University',
              mobileNumber: 'N/A',
              sourceFile: 'SEM-4-FINAL ATTENDNACE SUMMERY-TILL-22.04.2026.pdf',
            });
            totalInserted++;
          }
        }
      }

      console.log(`Page ${i + 1}: Extracted ${pageCount} student enrollment entries.`);
    }

    await worker.terminate();

    console.log(`\n🎉 HIGH-ACCURACY OCR COMPLETE!`);
    console.log(`Total Extracted: ${totalExtracted}, Inserted: ${totalInserted}, Updated: ${totalUpdated}`);

    const finalCount = await StudentMaster.countDocuments({});
    console.log(`\nTotal Records in StudentMaster Database now: ${finalCount}`);

    process.exit(0);
  } catch (error) {
    console.error('Error running high-accuracy OCR:', error);
    process.exit(1);
  }
}

parsePdfCanvas();
