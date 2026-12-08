import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname, resolve, basename } from "node:path";
import net from "node:net";
import { existsSync } from "node:fs";
import { MongoClient } from "mongodb";
const defaultWinPath = "C:\\Program Files\\MongoDB\\Server\\8.2\\bin\\mongod.exe";
const binary = process.env.MONGOD_BINARY || (existsSync(defaultWinPath) ? defaultWinPath : "mongod");
const directory = await mkdtemp(join(tmpdir(), "greenride-phase3c-"));
const probe = net.createServer();
await new Promise((r) => probe.listen(0, "127.0.0.1", r));
const port = probe.address().port;
await new Promise((r) => probe.close(r));
let daemon, client;
try {
  daemon = spawn(
    binary,
    [
      "--port",
      String(port),
      "--dbpath",
      directory,
      "--replSet",
      "phase3c-test",
      "--bind_ip",
      "127.0.0.1",
      "--logpath",
      join(directory, "mongo.log"),
    ],
    { windowsHide: true, stdio: "ignore" },
  );
  let launchError;
  daemon.on("error", (e) => {
    launchError = e;
  });
  const uri = `mongodb://127.0.0.1:${port}/phase3c_test`;
  client = new MongoClient(uri + "?directConnection=true", {
    serverSelectionTimeoutMS: 500,
  });
  let connected = false;
  for (let attempt = 0; attempt < 40; attempt++) {
    if (launchError) throw launchError;
    try {
      await client.connect();
      connected = true;
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  if (!connected)
    throw Error(
      "Could not start isolated MongoDB. Set MONGOD_BINARY to your mongod executable.",
    );
  await client
    .db("admin")
    .command({
      replSetInitiate: {
        _id: "phase3c-test",
        members: [{ _id: 0, host: `127.0.0.1:${port}` }],
      },
    });
  let primary = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    if ((await client.db("admin").command({ hello: 1 })).isWritablePrimary) {
      primary = true;
      break;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  if (!primary) throw Error("Replica set did not elect a primary");
  // Forward every argument to tsx (e.g. `--test "tests/**/*.test.ts"` for `npm test`);
  // a single script path behaves exactly as before.
  const forwarded = process.argv.slice(2);
  const tsxArgs = forwarded.length ? forwarded : ["src/scripts/test-phase3c-bookings.ts"];
  // N55: an empty roster in this run's temp folder. Without it, connectDB() auto-seeds whatever
  // backend/private_data/ljStudents.json holds (the real roster) into the throwaway test database.
  // src/data/ljStudents.data.ts reads a JSON array; [] means "no private records" (the fictional
  // demo records in source still load). Tests that need roster rows create synthetic ones.
  const rosterSeedFile = join(directory, "student-master-seed.json");
  await writeFile(rosterSeedFile, "[]\n", "utf8");
  const child = spawn(
    process.execPath,
    [
      resolve("node_modules/tsx/dist/cli.mjs"),
      ...tsxArgs,
    ],
    {
      windowsHide: true,
      stdio: "inherit",
      env: {
        ...process.env,
        MONGO_URI: uri + "?replicaSet=phase3c-test",
        TEST_MONGO_URI: uri + "?replicaSet=phase3c-test", // read by tests/helpers.ts
        NODE_ENV: "test",
        // Throwaway signing keys: tests must run from a clean checkout (no backend/.env) and must
        // never use anyone's real secrets. Tokens are minted and verified inside this run only.
        JWT_ACCESS_SECRET: "test-only-jwt-access-secret-not-for-any-real-deployment",
        JWT_REFRESH_SECRET: "test-only-jwt-refresh-secret-not-for-any-real-deployment",
        SMTP_USER: "",
        SMTP_PASS: "",
        BREVO_API_KEY: "", // never send real email from tests (dotenv won't override an existing var)
        // App settings a developer's backend/.env could otherwise fill in (dotenv never overrides a
        // key that exists, even when empty): every test starts from known values.
        ADMIN_ALERT_EMAIL: "",
        SOS_EMAIL_SINK: "",
        ADMIN_MFA_REQUIRED: "",
        DOCUMENT_STORE_CAP_MB: "",
        // Uploads go into this run's own temp folder (deleted below), never backend/private_uploads.
        UPLOAD_ROOT: join(directory, "uploads"),
        // Always overrides an inherited value: tests never load backend/private_data (N55).
        STUDENT_MASTER_SEED_FILE: rosterSeedFile,
      },
    },
  );
  const code = await new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("exit", resolve);
  });
  process.exitCode = code === 0 ? 0 : 1;
} finally {
  if (client) {
    try {
      await client.db("admin").command({ shutdown: 1 });
    } catch {}
    await client.close();
  }
  if (daemon?.pid && daemon.exitCode === null) {
    daemon.kill();
    await new Promise((r) => daemon.once("exit", r));
  }
  // mkdtemp returns a fresh owned directory; never remove an application data directory.
  if (
    dirname(resolve(directory)) !== resolve(tmpdir()) ||
    !basename(directory).startsWith("greenride-phase3c-")
  )
    throw Error("Unsafe test cleanup path");
  await rm(directory, { recursive: true, force: true });
}
