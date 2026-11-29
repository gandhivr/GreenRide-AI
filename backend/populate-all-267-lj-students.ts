/**
 * Populate the StudentMaster roster (npm run seed:students).
 *
 * Real student names/enrollment numbers are personal data and are NOT kept in git.
 * Put the roster in backend/private_data/ljStudents.json (git-ignored) or point
 * STUDENT_MASTER_SEED_FILE at it. In production, prefer the admin Student Master importer.
 */
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { StudentMaster } from './src/models/studentMaster.model.js';
import { ALL_LJ_STUDENTS } from './src/data/ljStudents.data.js';

dotenv.config();

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/greenride_db';
const SOURCE_FILE = process.env.STUDENT_MASTER_SOURCE_LABEL || 'Private roster import';

async function populateAllStudents() {
  try {
    if (ALL_LJ_STUDENTS.length <= 5) {
      console.warn(
        '⚠️  No private roster found. Create backend/private_data/ljStudents.json ' +
          '(or set STUDENT_MASTER_SEED_FILE). Only fictional demo records will be loaded.'
      );
    }

    await mongoose.connect(MONGO_URI);
    console.log(`Connected to MongoDB. Upserting ${ALL_LJ_STUDENTS.length} student master records...`);

    let inserted = 0;
    let updated = 0;

    for (const record of ALL_LJ_STUDENTS) {
      const existing = await StudentMaster.findOne({ enrollmentNumber: record.enrollmentNumber });
      if (existing) {
        existing.studentName = record.studentName;
        existing.universityName = record.universityName;
        existing.sourceFile = SOURCE_FILE;
        await existing.save();
        updated++;
      } else {
        await StudentMaster.create({ ...record, sourceFile: SOURCE_FILE });
        inserted++;
      }
    }

    console.log(`\n🎉 Student master populated. Inserted: ${inserted}, Updated: ${updated}`);
    console.log(`Total Master Student Records in Database now: ${await StudentMaster.countDocuments({})}`);
    process.exit(0);
  } catch (error) {
    console.error('Error populating students:', error);
    process.exit(1);
  }
}

populateAllStudents();
