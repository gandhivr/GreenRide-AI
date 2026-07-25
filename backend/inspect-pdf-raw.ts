import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const pdf = require('pdf-parse');

async function inspectPdfRaw() {
  try {
    const pdfPath = path.join(process.cwd(), '..', 'SEM-4-FINAL ATTENDNACE SUMMERY-TILL-22.04.2026.pdf');
    console.log(`=== READING PDF FILE: ${pdfPath} ===\n`);

    if (!fs.existsSync(pdfPath)) {
      console.error(`File not found at ${pdfPath}`);
      process.exit(1);
    }

    const dataBuffer = fs.readFileSync(pdfPath);
    const pdfData = await pdf(dataBuffer);

    console.log(`PDF Info:`);
    console.log(`- Total Pages: ${pdfData.numpages}`);
    console.log(`- Total Characters: ${pdfData.text ? pdfData.text.length : 0}`);

    console.log('\n--- RAW EXTRACTED TEXT FROM PDF (FIRST 100 LINES) ---');
    const lines = (pdfData.text || '').split('\n').map((l: string) => l.trim()).filter((l: string) => l.length > 0);
    lines.slice(0, 100).forEach((line: string, idx: number) => {
      console.log(`Line ${idx + 1}: ${line}`);
    });

    console.log('\n=== END OF PDF RAW TEXT INSPECTION ===');
    process.exit(0);
  } catch (error) {
    console.error('Error reading raw PDF:', error);
    process.exit(1);
  }
}

inspectPdfRaw();
