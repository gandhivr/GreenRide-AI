import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const pdf = require('pdf-parse');

async function testPdfParse() {
  const pdfPath = path.join(process.cwd(), '..', 'SEM-4-FINAL ATTENDNACE SUMMERY-TILL-22.04.2026.pdf');
  const buffer = fs.readFileSync(pdfPath);

  const data = await pdf(buffer, {
    pagerender: function(pageData: any) {
      return pageData.getTextContent().then(function(textContent: any) {
        let lastY, text = '';
        for (let item of textContent.items) {
          if (lastY == item.transform[5] || !lastY) {
            text += ' ' + item.str;
          } else {
            text += '\n' + item.str;
          }
          lastY = item.transform[5];
        }
        return text;
      });
    }
  });

  console.log(`Extracted total characters: ${data.text.length}`);
  const lines = data.text.split('\n').map((l: string) => l.trim()).filter((l: string) => l.length > 0);
  console.log(`Total lines extracted: ${lines.length}`);
  console.log('\n--- SAMPLE LINES ---');
  lines.slice(0, 50).forEach((l: string, i: number) => console.log(`${i+1}: ${l}`));
}

testPdfParse();
