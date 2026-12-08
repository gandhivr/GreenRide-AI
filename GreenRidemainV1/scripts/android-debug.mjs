#!/usr/bin/env node
/**
 * Debug APK for a phone or emulator, pointed at a local dev server (M9).
 *
 *   npm run android:debug -- --server http://localhost:8085
 *
 * 1. Validates the server URL with capacitor.config.ts `resolveServer` (loopback, 10.0.2.2 or a
 *    private-LAN IPv4 address, explicit port).
 * 2. `npx cap sync android` with CAP_SERVER_URL set (build-time only; nothing is written to a
 *    tracked file).
 * 3. `gradlew assembleDebug` (com.greenride.ai.debug, launcher label "GreenRide DEBUG"; cleartext
 *    is allowed only by the debug source set's network security config).
 * 4. Reads assets/capacitor.config.json back out of the APK and refuses to report success unless
 *    it names the requested server with cleartext off.
 * 5. Writes docs/release/evidence/m9-android/build.json (commit, server URL, application id, APK
 *    sha256 and size, durations, JDK / AGP / Gradle versions) and prints the adb commands.
 *
 * Options: --server <url> (or CAP_SERVER_URL), --evidence <path>, --no-evidence.
 * It never installs anything and never talks to a device.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { inflateRawSync } from "node:zlib";

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = resolve(webRoot, "..");
const androidDir = join(webRoot, "android");
const isWindows = process.platform === "win32";

function fail(message) {
  console.error(`[android:debug] ${message}`);
  process.exit(1);
}

function parseArgs(argv) {
  const out = { server: process.env.CAP_SERVER_URL, evidence: undefined, writeEvidence: true };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--server") out.server = argv[++i];
    else if (arg.startsWith("--server=")) out.server = arg.slice("--server=".length);
    else if (arg === "--evidence") out.evidence = argv[++i];
    else if (arg === "--no-evidence") out.writeEvidence = false;
    else if (arg === "--help" || arg === "-h") {
      console.log(
        "Usage: npm run android:debug -- --server http://localhost:8085 [--evidence <path>] [--no-evidence]",
      );
      process.exit(0);
    } else fail(`unknown option ${arg}`);
  }
  return out;
}

/** Runs a fixed command line. Only constant strings go through the shell; values travel in env. */
function run(label, command, args, options) {
  const started = performance.now();
  console.log(`[android:debug] ${label}: ${[command, ...args].join(" ")}`);
  // Windows needs a shell for npx.cmd / gradlew.bat; the line is built from constants only.
  const result = isWindows
    ? spawnSync([command, ...args].join(" "), { stdio: "inherit", shell: true, ...options })
    : spawnSync(command, args, { stdio: "inherit", ...options });
  const ms = Math.round(performance.now() - started);
  if (result.error) fail(`${label} could not start: ${result.error.message}`);
  if (result.status !== 0) fail(`${label} failed (exit ${result.status}) after ${ms} ms`);
  return ms;
}

function capture(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: "utf8", ...options });
  if (result.error || result.status !== 0) return undefined;
  return `${result.stdout ?? ""}${result.stderr ?? ""}`.trim();
}

/** Reads one stored or deflated entry from a zip/APK (no external tar or unzip needed). */
export function readZipEntry(buffer, entryName) {
  let eocd = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("not a zip file (no end-of-central-directory record)");
  const count = buffer.readUInt16LE(eocd + 10);
  let p = buffer.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    if (buffer.readUInt32LE(p) !== 0x02014b50) throw new Error("corrupt zip central directory");
    const method = buffer.readUInt16LE(p + 10);
    const compressedSize = buffer.readUInt32LE(p + 20);
    const nameLength = buffer.readUInt16LE(p + 28);
    const extraLength = buffer.readUInt16LE(p + 30);
    const commentLength = buffer.readUInt16LE(p + 32);
    const localOffset = buffer.readUInt32LE(p + 42);
    const name = buffer.toString("utf8", p + 46, p + 46 + nameLength);
    if (name === entryName) {
      const start =
        localOffset +
        30 +
        buffer.readUInt16LE(localOffset + 26) +
        buffer.readUInt16LE(localOffset + 28);
      const data = buffer.subarray(start, start + compressedSize);
      if (method === 0) return data;
      if (method === 8) return inflateRawSync(data);
      throw new Error(`unsupported zip compression method ${method} for ${entryName}`);
    }
    p += 46 + nameLength + extraLength + commentLength;
  }
  return undefined;
}

function sdkDir() {
  const fromEnv = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  if (fromEnv && existsSync(fromEnv)) return fromEnv;
  const props = join(androidDir, "local.properties");
  if (existsSync(props)) {
    const line = readFileSync(props, "utf8")
      .split(/\r?\n/)
      .find((l) => l.startsWith("sdk.dir="));
    if (line) {
      const dir = line.slice("sdk.dir=".length).replace(/\\:/g, ":").replace(/\\\\/g, "\\");
      if (existsSync(dir)) return dir;
    }
  }
  if (isWindows && process.env.LOCALAPPDATA) {
    const dir = join(process.env.LOCALAPPDATA, "Android", "Sdk");
    if (existsSync(dir)) return dir;
  }
  return undefined;
}

function aapt2Path(sdk) {
  if (!sdk) return undefined;
  const toolsDir = join(sdk, "build-tools");
  if (!existsSync(toolsDir)) return undefined;
  const versions = readdirSync(toolsDir).sort((a, b) =>
    b.localeCompare(a, undefined, { numeric: true }),
  );
  for (const v of versions) {
    const candidate = join(toolsDir, v, isWindows ? "aapt2.exe" : "aapt2");
    if (existsSync(candidate)) return candidate;
  }
  return undefined;
}

function nscCleartext(aapt2, apk) {
  if (!aapt2) return null;
  const dump = capture(aapt2, [
    "dump",
    "xmltree",
    "--file",
    "res/xml/network_security_config.xml",
    apk,
  ]);
  if (!dump) return null;
  const match = /cleartextTrafficPermitted[^=]*=(true|false)/.exec(dump);
  return match ? match[1] === "true" : null;
}

function badging(aapt2, apk) {
  if (!aapt2) return {};
  const dump = capture(aapt2, ["dump", "badging", apk]) ?? "";
  return {
    package: /package: name='([^']+)'/.exec(dump)?.[1],
    versionName: /versionName='([^']*)'/.exec(dump)?.[1],
    label: /application-label:'([^']*)'/.exec(dump)?.[1],
  };
}

function jdkVersion() {
  const javaHome = process.env.JAVA_HOME;
  if (javaHome && existsSync(join(javaHome, "release"))) {
    const release = readFileSync(join(javaHome, "release"), "utf8");
    const runtime = /^JAVA_RUNTIME_VERSION="([^"]+)"/m.exec(release)?.[1];
    const vendor = /^IMPLEMENTOR="([^"]+)"/m.exec(release)?.[1];
    if (runtime) return [vendor, runtime].filter(Boolean).join(" ");
  }
  const out = capture("java", ["-version"]);
  return out?.split(/\r?\n/)[0];
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.server?.trim()) {
    fail("give the dev server, e.g. `npm run android:debug -- --server http://localhost:8085`");
  }

  // Same validation the Capacitor CLI applies when it loads capacitor.config.ts.
  process.env.CAP_SERVER_URL = args.server.trim();
  let server;
  try {
    const { resolveServer } = await import(
      pathToFileURL(join(webRoot, "capacitor.config.ts")).href
    );
    server = resolveServer(process.env);
  } catch (err) {
    fail(err?.message || String(err));
  }
  const env = { ...process.env, CAP_SERVER_URL: server.url };
  const startedAt = new Date();
  const totalStart = performance.now();

  const capSyncMs = run("cap sync", "npx", ["cap", "sync", "android"], { cwd: webRoot, env });

  const syncedPath = join(androidDir, "app", "src", "main", "assets", "capacitor.config.json");
  const synced = JSON.parse(readFileSync(syncedPath, "utf8"));
  if (synced.server?.url !== server.url || synced.server?.cleartext !== false) {
    fail(
      `synced capacitor.config.json has server ${JSON.stringify(synced.server)}, expected ${server.url} with cleartext false`,
    );
  }

  // Absolute path: cmd.exe may be configured not to search the current directory
  // (NoDefaultCurrentDirectoryInExePath).
  const gradle = isWindows ? `"${join(androidDir, "gradlew.bat")}"` : "./gradlew";
  const assembleMs = run("gradle", gradle, ["assembleDebug", "--console=plain"], {
    cwd: androidDir,
    env,
  });

  const outDir = join(androidDir, "app", "build", "outputs", "apk", "debug");
  const metadata = JSON.parse(readFileSync(join(outDir, "output-metadata.json"), "utf8"));
  const element = metadata.elements?.[0];
  const apkPath = join(outDir, element?.outputFile ?? "app-debug.apk");
  const apk = readFileSync(apkPath);
  const sha256 = createHash("sha256").update(apk).digest("hex");

  const packaged = JSON.parse(
    readZipEntry(apk, "assets/capacitor.config.json")?.toString("utf8") ?? "null",
  );
  if (!packaged || packaged.server?.url !== server.url || packaged.server?.cleartext !== false) {
    fail(
      `the APK's assets/capacitor.config.json has server ${JSON.stringify(packaged?.server)}, expected ${server.url} with cleartext false`,
    );
  }

  const aapt2 = aapt2Path(sdkDir());
  const badge = badging(aapt2, apkPath);
  const debugNscCleartext = nscCleartext(aapt2, apkPath);

  const agp = /com\.android\.tools\.build:gradle:([\w.-]+)/.exec(
    readFileSync(join(androidDir, "build.gradle"), "utf8"),
  )?.[1];
  const gradleVersion = /gradle-([\d.]+)-(?:all|bin)\.zip/.exec(
    readFileSync(join(androidDir, "gradle", "wrapper", "gradle-wrapper.properties"), "utf8"),
  )?.[1];
  const capCli = JSON.parse(
    readFileSync(join(webRoot, "node_modules", "@capacitor", "cli", "package.json"), "utf8"),
  ).version;
  const commit = capture("git", ["rev-parse", "HEAD"], { cwd: repoRoot });
  const dirty = capture("git", ["status", "--porcelain", "--untracked-files=no"], {
    cwd: repoRoot,
  });
  const totalMs = Math.round(performance.now() - totalStart);

  const evidence = {
    kind: "debug build (not a release; never distributed)",
    builtAt: startedAt.toISOString(),
    commit: commit ?? null,
    workingTreeHasUncommittedChanges: dirty === undefined ? null : dirty.length > 0,
    serverUrl: server.url,
    packagedCapacitorServer: packaged.server,
    applicationId: metadata.applicationId,
    versionName: element?.versionName ?? null,
    versionCode: element?.versionCode ?? null,
    launcherLabel: badge.label ?? null,
    debugNetworkSecurityConfigCleartext: debugNscCleartext,
    apk: {
      path: relative(repoRoot, apkPath).split("\\").join("/"),
      sizeBytes: apk.length,
      sha256,
    },
    durationsMs: { capSync: capSyncMs, assembleDebug: assembleMs, total: totalMs },
    toolchain: {
      jdk: jdkVersion() ?? null,
      agp: agp ?? null,
      gradle: gradleVersion ?? null,
      capacitorCli: capCli,
      node: process.version,
    },
  };

  if (args.writeEvidence) {
    const target = resolve(
      args.evidence ?? join(repoRoot, "docs", "release", "evidence", "m9-android", "build.json"),
    );
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, `${JSON.stringify(evidence, null, 2)}\n`);
    console.log(
      `[android:debug] evidence written to ${relative(repoRoot, target).split("\\").join("/")}`,
    );
  }

  const adb = isWindows ? '"%LOCALAPPDATA%\\Android\\Sdk\\platform-tools\\adb.exe"' : "adb";
  const port = (u) => new URL(u).port;
  console.log(`
[android:debug] built ${evidence.apk.path} (${(apk.length / 1048576).toFixed(1)} MB, sha256 ${sha256})
  application id ${metadata.applicationId}, loads ${server.url}

Install and connect, from the repository root (USB debugging on, RSA prompt accepted on the phone):
  ${adb} devices
  ${adb} install -r ${evidence.apk.path}
  ${adb} reverse tcp:${port(server.url)} tcp:${port(server.url)}
  ${adb} reverse tcp:5055 tcp:5055
Remove afterwards:
  ${adb} reverse --remove-all
  ${adb} uninstall ${metadata.applicationId}

The synced android config now points at ${server.url}. Before any release build run
\`npx cap sync android\` WITHOUT CAP_SERVER_URL (the release guard refuses otherwise).`);
}

await main();
