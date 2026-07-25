import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const pdf = require('pdf-parse');

async function inspect() {
  try {
    const dataBuffer = fs.readFileSync('../SEM-4-FINAL ATTENDNACE SUMMERY-TILL-22.04.2026.pdf');
    const data = await pdf(dataBuffer);
    console.log('PDF Page count:', data.numpages);
    const lines = data.text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    console.log('Total non-empty lines:', lines.length);
    console.log('--- FIRST 50 LINES ---');
    console.log(lines.slice(0, 50).join('\n'));
  } catch (err) {
    console.error('Error parsing PDF:', err);
  }
}

inspect();
