#!/usr/bin/env node
/**
 * Derive the Android versionCode deterministically from the version name.
 *
 * Convention (see DEPLOY.md "VersionCode convention"):
 *     versionCode = major*1_000_000 + minor*10_000 + patch*100 + stage
 *     stage: alpha.N = N (1-29), beta.N = 30+N, rc.N = 60+N, final = 90
 *
 * Examples: 0.1.0 -> 10090, 0.2.0-rc.1 -> 20061, 0.2.0-rc.2 -> 20062,
 * 0.2.0 -> 20090, 0.2.1-alpha.1 -> 20101, 1.0.0 -> 1000090.
 *
 * Android decides update vs downgrade by this integer only, and Expo does not
 * derive it from `version` in this bare/prebuild workflow. Deriving it from the
 * semver name makes the code reproducible on every machine and branch with no
 * shared counter to race on. The release workflow runs this script after
 * `expo prebuild` (which copies the placeholder from app.json into gradle), so
 * the shipped APK always carries the derived value. Locally, run it after a
 * version bump to keep app.json in sync:
 *
 *     node scripts/set-android-version-code.mjs [VERSION]
 *
 * VERSION defaults to expo.version from app.json. Updates app.json
 * (android.versionCode) and android/app/build.gradle when those files exist.
 * Flags: --app-json <path>, --build-gradle <path>.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const MAX_ANDROID_VERSION_CODE = 2_100_000_000;
const SEMVER = /^(\d+)\.(\d+)\.(\d+)(?:-(alpha|beta|rc)\.(\d+))?$/;
const STAGE_BASE = { alpha: 0, beta: 30, rc: 60 };
const FINAL_STAGE = 90;

export function computeVersionCode(version) {
  const match = SEMVER.exec(version);
  if (!match) {
    throw new Error(
      `Unsupported version ${JSON.stringify(version)}; expected X.Y.Z or X.Y.Z-(alpha|beta|rc).N`,
    );
  }
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  if (minor > 99 || patch > 99) {
    throw new Error(
      `Unsupported version ${JSON.stringify(version)}; minor and patch must be <= 99`,
    );
  }
  let stage;
  if (match[4] === undefined) {
    stage = FINAL_STAGE;
  } else {
    const stageNum = Number(match[5]);
    if (stageNum < 1 || stageNum > 29) {
      throw new Error(`Unsupported prerelease number in ${JSON.stringify(version)}; expected 1-29`);
    }
    stage = STAGE_BASE[match[4]] + stageNum;
  }
  const code = major * 1_000_000 + minor * 10_000 + patch * 100 + stage;
  if (code < 1 || code > MAX_ANDROID_VERSION_CODE) {
    throw new Error(
      `Derived versionCode ${code} out of Android range for ${JSON.stringify(version)}`,
    );
  }
  return code;
}

function updateAppJson(path, code) {
  if (!existsSync(path)) return false;
  const text = readFileSync(path, "utf8");
  const next = text.replace(/"versionCode"\s*:\s*\d+/, `"versionCode": ${code}`);
  if (next === text) {
    throw new Error(`Could not find android.versionCode in ${path}`);
  }
  writeFileSync(path, next);
  return true;
}

function updateBuildGradle(path, code) {
  if (!existsSync(path)) return false;
  const text = readFileSync(path, "utf8");
  const next = text.replace(/\bversionCode\s+\d+/, `versionCode ${code}`);
  if (next === text) {
    throw new Error(`Could not find versionCode in ${path}`);
  }
  writeFileSync(path, next);
  return true;
}

function main(argv) {
  const positional = [];
  let appJsonPath = "app.json";
  let buildGradlePath = "android/app/build.gradle";
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--app-json") {
      appJsonPath = argv[++i];
    } else if (arg === "--build-gradle") {
      buildGradlePath = argv[++i];
    } else if (!arg.startsWith("--")) {
      positional.push(arg);
    } else {
      throw new Error(`Unknown flag ${arg}`);
    }
  }

  let version = positional[0];
  if (version === undefined) {
    if (!existsSync(appJsonPath)) {
      throw new Error("No VERSION argument and no app.json to read expo.version from");
    }
    version = JSON.parse(readFileSync(appJsonPath, "utf8")).expo.version;
  }

  const code = computeVersionCode(version);
  const updated = [];
  if (updateAppJson(appJsonPath, code)) updated.push(appJsonPath);
  if (updateBuildGradle(buildGradlePath, code)) updated.push(buildGradlePath);
  console.log(
    `${version} -> versionCode ${code}${updated.length ? ` (${updated.join(", ")})` : ""}`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2));
}
