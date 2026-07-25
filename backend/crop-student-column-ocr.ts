import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import sharp from 'sharp';
import { createWorker } from 'tesseract.js';
import { StudentMaster } from './src/models/studentMaster.model.js';

dotenv.config();

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/greenride_db';

async function cropStudentColumnOcr() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB for Cropped Column High-Precision Table OCR...');

    const pagesDir = path.join(process.cwd(), 'pdf_pages');
    const pageFiles = ['page_1.jpg', 'page_2.jpg', 'page_3.jpg', 'page_4.jpg', 'page_5.jpg'];

    const worker = await createWorker('eng');

    let totalExtracted = 0;
    let totalInserted = 0;

    for (let i = 0; i < pageFiles.length; i++) {
      const imgPath = path.join(pagesDir, pageFiles[i]);
      if (!fs.existsSync(imgPath)) continue;

      const meta = await sharp(imgPath).metadata();
      const width = meta.width || 2000;
      const height = meta.height || 3000;

      // Crop the left 40% of page (contains SR NO, Student Name, Adm No.)
      const croppedBuf = await sharp(imgPath)
        .extract({
          left: Math.floor(width * 0.02),
          top: Math.floor(height * 0.10),
          width: Math.floor(width * 0.38),
          height: Math.floor(height * 0.85),
        })
        .resize({ width: 2500 }) // Upscale for crisp font OCR
        .greyscale()
        .sharpen()
        .png()
        .toBuffer();

      console.log(`\nRunning OCR on cropped Student Details column for Page ${i + 1}...`);
      const ret = await worker.recognize(croppedBuf);
      const text = ret.data.text || '';

      const lines = text.split('\n').map((l) => l.trim()).filter((l) => l.length > 0);
      let pageCount = 0;

      for (const line of lines) {
        // Find 10-16 digit enrollment numbers (e.g. 24004500210004, 24004500210087)
        const matchEnrollment = line.match(/(\d{10,16})/);
        if (matchEnrollment) {
          const enrollmentNumber = matchEnrollment[1];

          // Clean up name from line text
          let nameStr = line
            .replace(matchEnrollment[0], '')
            .replace(/\b\d+\b/g, '')
            .replace(/[^A-Za-z\s]/g, ' ')
            .trim();

          const nameTokens = nameStr.split(/\s+/).filter((w) => w.length >= 2 && !/^(NO|SR|ADM|STUDENT|DETAILS|NAME|MSc|IT|DIV|SEM)$/i.test(w));
          let studentName = nameTokens.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');

          if (studentName.length < 3) {
            studentName = 'LJ University Student';
          }

          pageCount++;
          totalExtracted++;

          await StudentMaster.findOneAndUpdate(
            { enrollmentNumber },
            {
              enrollmentNumber,
              studentName: studentName !== 'LJ University Student' ? studentName : 'LJ University Student',
              universityName: 'LJ University',
              mobileNumber: 'N/A',
              sourceFile: 'SEM-4-FINAL ATTENDNACE SUMMERY-TILL-22.04.2026.pdf',
            },
            { upsert: true }
          );
          totalInserted++;
        }
      }

      console.log(`Page ${i + 1}: Successfully extracted ${pageCount} student enrollment entries!`);
    }

    await worker.terminate();

    console.log(`\n🎉 HIGH-PRECISION CROPPED OCR COMPLETE!`);
    console.log(`Total Extracted: ${totalExtracted}, Total DB Upserts: ${totalInserted}`);

    const finalCount = await StudentMaster.countDocuments({});
    console.log(`\n🎉 Total LJ University Student Records in Database now: ${finalCount}`);

    process.exit(0);
  } catch (error) {
    console.error('Error running cropped OCR:', error);
    process.exit(1);
  }
}

cropStudentColumnOcr();
