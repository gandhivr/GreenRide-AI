import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { createWorker } from 'tesseract.js';
import { OcrService } from './src/services/ocr.service.js';

async function testMultiAngleOcr() {
  const uploadsDir = path.join(process.cwd(), 'uploads');
  const files = fs.readdirSync(uploadsDir).filter((f) => f.startsWith('front-'));

  if (files.length === 0) {
    console.error('No front ID uploads found in uploads directory');
    process.exit(1);
  }

  const latestFront = files[files.length - 1];
  const imgPath = path.join(uploadsDir, latestFront);
  console.log(`Testing Multi-Angle OCR on uploaded file: ${imgPath}`);

  const worker = await createWorker('eng');

  const angles = [0, 90, 180, 270];

  for (const angle of angles) {
    console.log(`\n=================== TESTING ANGLE ${angle}° ===================`);
    let imgBuf: Buffer;
    if (angle === 0) {
      imgBuf = await sharp(imgPath).rotate().png().toBuffer();
    } else {
      imgBuf = await sharp(imgPath).rotate().rotate(angle).png().toBuffer();
    }

    const ret = await worker.recognize(imgBuf);
    const text = ret.data.text || '';

    console.log(`Raw text length: ${text.length}`);
    console.log('Text preview:');
    console.log(text.slice(0, 300));

    const enrollment = (text.match(/\b(\d{10,16})\b/) || [])[1] || '';
    console.log(`Extracted Enrollment at ${angle}°: "${enrollment}"`);
  }

  await worker.terminate();
}

testMultiAngleOcr();
