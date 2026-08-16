#!/usr/bin/env node
/**
 * Generates (and verifies) the E2EE transparency manifest.
 *
 * Every file under public/e2ee/ is served byte-for-byte as it exists in git —
 * no bundling, no minification — so its SHA-384 is a stable, reproducible
 * identifier that anyone can check with `sha384sum` against both the published
 * repository and the live server.
 *
 *   node scripts/e2ee-manifest.mjs          # write public/e2ee/MANIFEST.json
 *   node scripts/e2ee-manifest.mjs --check  # fail if it is stale (CI / pre-deploy)
 */

import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const e2eeDir = join(here, "..", "public", "e2ee");
const manifestPath = join(e2eeDir, "MANIFEST.json");
const MANIFEST_NAME = "MANIFEST.json";

/** SHA-384, base64 — the same encoding Subresource Integrity uses. */
function sriHash(buf) {
  return "sha384-" + createHash("sha384").update(buf).digest("base64");
}

/** Hex SHA-384, so a plain `sha384sum` matches without conversion. */
function hexHash(buf) {
  return createHash("sha384").update(buf).digest("hex");
}

function gitCommit() {
  try {
    return execSync("git rev-parse HEAD", { cwd: here, stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return null;
  }
}

const files = readdirSync(e2eeDir)
  .filter((f) => f !== MANIFEST_NAME)
  .sort(); // sorted so the manifest is deterministic

const entries = {};
for (const f of files) {
  const buf = readFileSync(join(e2eeDir, f));
  entries[f] = {
    bytes: buf.length,
    integrity: sriHash(buf),
    sha384: hexHash(buf),
  };
}

const manifest = {
  // Bump when the wire format changes; mirrors E2EE_VERSION in e2ee-core.js.
  e2eeVersion: 1,
  // Provenance for the vendored dependency, so its digest can also be checked
  // against the upstream npm package rather than taken on trust from us.
  vendored: {
    "libsodium-sumo.js": "libsodium-sumo@0.8.4 (npm, dist/modules-sumo)",
    "libsodium-wrappers.js": "libsodium-wrappers-sumo@0.8.4 (npm, dist/modules-sumo)",
  },
  commit: gitCommit(),
  files: entries,
};

const serialized = JSON.stringify(manifest, null, 2) + "\n";

if (process.argv.includes("--check")) {
  let current = null;
  try {
    current = readFileSync(manifestPath, "utf8");
  } catch {
    console.error("MANIFEST.json is missing — run: node scripts/e2ee-manifest.mjs");
    process.exit(1);
  }
  // Compare file digests only. The commit changes every commit, which would
  // otherwise make this fail constantly for no security-relevant reason.
  const prev = JSON.parse(current);
  const drifted = files.filter(
    (f) => prev.files?.[f]?.sha384 !== entries[f].sha384,
  );
  const removed = Object.keys(prev.files ?? {}).filter((f) => !files.includes(f));
  if (drifted.length || removed.length) {
    console.error("E2EE manifest is STALE. Changed:", [...drifted, ...removed].join(", "));
    console.error("Run: node scripts/e2ee-manifest.mjs");
    process.exit(1);
  }
  console.log(`E2EE manifest OK (${files.length} files)`);
  process.exit(0);
}

writeFileSync(manifestPath, serialized);
console.log(`wrote ${MANIFEST_NAME}`);
for (const [name, e] of Object.entries(entries)) {
  console.log(`  ${name}  ${e.bytes} bytes`);
  console.log(`    ${e.sha384}`);
}
