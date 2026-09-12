// Used only after a local mongod has been restarted with replication.replSetName.
import { MongoClient } from 'mongodb';
const client = new MongoClient('mongodb://127.0.0.1:27017/admin?directConnection=true');
try {
  await client.connect();
  const hello = await client.db().command({ hello: 1 });
  if (!hello.setName) {
    await client.db().command({ replSetInitiate: { _id: 'greenride-local', members: [{ _id: 0, host: '127.0.0.1:27017' }] } });
  } else if (hello.setName !== 'greenride-local') {
    throw new Error('A different replica set already exists; no reconfiguration performed.');
  }
  for (let attempt = 0; attempt < 60; attempt++) {
    if ((await client.db().command({ hello: 1 })).isWritablePrimary) {
      console.log('Local replica set is ready for transactions.');
      process.exitCode = 0;
      break;
    }
    if (attempt === 59) throw new Error('Primary election timed out.');
    await new Promise(resolve => setTimeout(resolve, 500));
  }
} finally { await client.close(); }
