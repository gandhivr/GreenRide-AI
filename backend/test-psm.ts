import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { createWorker, PSM } from 'tesseract.js';

async function testPsm() {
  const pagesDir = path.join(process.cwd(), 'pdf_pages');
  const imgPath = path.join(pagesDir, 'page_1.jpg');

  const meta = await sharp(imgPath).metadata();
  const width = meta.width || 2000;
  const height = meta.height || 3000;

  // Extract the Adm No column specifically (right side of student details, x: 20% to 38%)
  const admNoBuf = await sharp(imgPath)
    .extract({
      left: Math.floor(width * 0.20),
      top: Math.floor(height * 0.10),
      width: Math.floor(width * 0.18),
      height: Math.floor(height * 0.85),
    })
    .resize({ width: 1500 })
    .greyscale()
    .sharpen()
    .threshold(160)
    .png()
    .toBuffer();

  const worker = await createWorker('eng');
  await worker.setParameters({
    tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
    tessedit_char_whitelist: '0123456789\n',
  });

  const ret = await worker.recognize(admNoBuf);
  const text = ret.data.text || '';
  console.log('--- EXTRACTED ENROLLMENT NUMBERS ---');
  const numbers = text.split('\n').map((l) => l.trim()).filter((l) => l.length >= 10);
  console.log(`Extracted ${numbers.length} enrollment numbers:`);
  console.log(numbers.slice(0, 30));

  await worker.terminate();
}

testPsm();
