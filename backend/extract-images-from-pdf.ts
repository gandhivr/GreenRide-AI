import fs from 'fs';
import path from 'path';

async function extractImagesFromPdf() {
  const pdfPath = path.join(process.cwd(), '..', 'SEM-4-FINAL ATTENDNACE SUMMERY-TILL-22.04.2026.pdf');
  const buffer = fs.readFileSync(pdfPath);

  console.log(`PDF size: ${buffer.length} bytes`);

  // Search for JPEG image markers (0xFFD8 ..... 0xFFD9) inside the PDF buffer
  let count = 0;
  let pos = 0;

  const outputDir = path.join(process.cwd(), 'pdf_pages');
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir);
  }

  while (pos < buffer.length) {
    const start = buffer.indexOf(Buffer.from([0xff, 0xd8, 0xff]), pos);
    if (start === -1) break;

    const end = buffer.indexOf(Buffer.from([0xff, 0xd9]), start);
    if (end === -1) break;

    const imgBuffer = buffer.subarray(start, end + 2);
    if (imgBuffer.length > 50000) { // Only page-sized images
      count++;
      const outPath = path.join(outputDir, `page_${count}.jpg`);
      fs.writeFileSync(outPath, imgBuffer);
      console.log(`Saved page image ${count}: ${outPath} (${imgBuffer.length} bytes)`);
    }

    pos = end + 2;
  }

  console.log(`\nExtracted ${count} page images from PDF!`);
}

extractImagesFromPdf();
