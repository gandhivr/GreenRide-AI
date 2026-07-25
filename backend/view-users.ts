import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({}, { strict: false });
const User = mongoose.model('User', userSchema);

async function viewDatabase() {
  await mongoose.connect('mongodb://localhost:27017/greenride_db');
  console.log('CONNECTED TO MONGODB LOCAL DB: greenride_db\n');
  const users = await User.find({});
  console.log(`FOUND ${users.length} REGISTERED USERS:\n`);
  console.log(JSON.stringify(users, null, 2));
  await mongoose.disconnect();
}

viewDatabase().catch(console.error);
