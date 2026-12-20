#!/usr/bin/env node
// Controlled upstream sync from unkwsr/open-aim into Vaim.
// Compares git blob SHAs by scope, protects Vaim-owned files, reapplies Vaim overlay,
// rebuilds scenarios/training-set.json, and runs verify-vaim.mjs.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONFIG_PATH = path.join(ROOT, "scripts", "upstream-sync.config.json");
const STATE_PATH = path.join(ROOT, "scripts", "upstream-sync.state.json");
const CONFIG = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));

const args = process.argv.slice(2);
if (args.includes("--help") || args.includes("-h")) {
  console.log(`Usage: node scripts/sync-upstream.mjs [options]

Modes:
  --check             Fetch upstream and preview changes by scope (default, read-only)
  --apply             Sync changed files in selected scopes, reapply Vaim overlay & verify

Options:
  --only=<scopes>     Comma-separated scopes: ${Object.keys(CONFIG.scopes).join(", ")}
  --ref=<git-ref>     Upstream ref (default: ${CONFIG.upstream.remote}/${CONFIG.upstream.branch})
  --no-fetch          Skip 'git fetch' and use local cached upstream ref
  --allow-dirty          Allow --apply when git working tree has uncommitted changes
  --allow-new-app-files  Allow --apply to add new code modules under app/ after manual review
  --delete-removed       Also delete tracked files removed upstream (within selected scopes, non-protected)
  --help, -h             Show this help message
`);
  process.exit(0);
}

const APPLY = args.includes("--apply");
const NO_FETCH = args.includes("--no-fetch");
const ALLOW_DIRTY = args.includes("--allow-dirty");
const ALLOW_NEW_APP_FILES = args.includes("--allow-new-app-files");
const DELETE_REMOVED = args.includes("--delete-removed");

const refArg = args.find((a) => a.startsWith("--ref="));
const UPSTREAM_REF = refArg
  ? refArg.slice("--ref=".length).trim()
  : `${CONFIG.upstream.remote}/${CONFIG.upstream.branch}`;

const onlyArg = args.find((a) => a.startsWith("--only="));
const ALL_SCOPES = Object.keys(CONFIG.scopes);
const SELECTED_SCOPES = onlyArg
  ? onlyArg
      .slice("--only=".length)
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  : ALL_SCOPES;

for (const scope of SELECTED_SCOPES) {
  if (!ALL_SCOPES.includes(scope)) {
    console.error(`Unknown scope "${scope}". Valid scopes: ${ALL_SCOPES.join(", ")}`);
    process.exit(1);
  }
}

function git(gitArgs, { binary = false } = {}) {
  return execFileSync("git", gitArgs, {
    cwd: ROOT,
    encoding: binary ? "buffer" : "utf8",
    maxBuffer: 256 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function ensureUpstreamRemote() {
  const remotes = git(["remote"]).trim().split(/\r?\n/).filter(Boolean);
  if (!remotes.includes(CONFIG.upstream.remote)) {
    git(["remote", "add", CONFIG.upstream.remote, CONFIG.upstream.url]);
  }
  git(["remote", "set-url", "--push", CONFIG.upstream.remote, "DISABLED"]);
}

function patternToRegex(pattern) {
  if (pattern.endsWith("/")) {
    const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`^${escaped}`);
  }
  if (pattern.includes("*")) {
    const escaped = pattern
      .split("*")
      .map((seg) => seg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("[^/]*");
    return new RegExp(`^${escaped}$`);
  }
  const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^${escaped}$`);
}

const PROTECTED_MATCHERS = CONFIG.protectedPaths.map(patternToRegex);
const SCOPE_MATCHERS = Object.fromEntries(
  Object.entries(CONFIG.scopes).map(([name, pats]) => [name, pats.map(patternToRegex)])
);
const IGNORED_MATCHERS = (CONFIG.ignoredUpstreamPaths || []).map(patternToRegex);

function isProtected(relPath) {
  return PROTECTED_MATCHERS.some((re) => re.test(relPath));
}

function isIgnoredUpstream(relPath) {
  return IGNORED_MATCHERS.some((re) => re.test(relPath));
}

function scopeOf(relPath) {
  for (const scopeName of ALL_SCOPES) {
    if (SCOPE_MATCHERS[scopeName].some((re) => re.test(relPath))) {
      return scopeName;
    }
  }
  return "other";
}

function readTree(ref) {
  const raw = git(["ls-tree", "-r", "-z", ref]);
  const map = new Map();
  for (const record of raw.split("\0")) {
    if (!record) continue;
    const tab = record.indexOf("\t");
    if (tab < 0) continue;
    const meta = record.slice(0, tab);
    const relPath = record.slice(tab + 1);
    const parts = meta.split(/\s+/);
    if (parts[1] === "blob") {
      map.set(relPath, parts[2]);
    }
  }
  return map;
}

ensureUpstreamRemote();

if (!NO_FETCH) {
  console.log(`Fetching ${CONFIG.upstream.remote}/${CONFIG.upstream.branch}...`);
  git(["fetch", CONFIG.upstream.remote, CONFIG.upstream.branch]);
}

try {
  git(["rev-parse", "--verify", UPSTREAM_REF]);
} catch {
  console.error(
    `Cannot resolve ref "${UPSTREAM_REF}". Run without --no-fetch or run "git fetch ${CONFIG.upstream.remote} ${CONFIG.upstream.branch}" first.`
  );
  process.exit(1);
}

const upstreamCommit = git(["rev-parse", UPSTREAM_REF]).trim();
const upstreamDate = git(["show", "-s", "--format=%cI", upstreamCommit]).trim();

let previousState = null;
if (fs.existsSync(STATE_PATH)) {
  try {
    previousState = JSON.parse(fs.readFileSync(STATE_PATH, "utf8"));
  } catch {}
}

console.log(`Upstream ref : ${UPSTREAM_REF} (${upstreamCommit.slice(0, 7)}, ${upstreamDate})`);
if (previousState?.upstreamCommit) {
  console.log(`Last synced  : ${previousState.upstreamCommit.slice(0, 7)} (${previousState.syncedAt || "unknown"})`);
  if (previousState.upstreamCommit !== upstreamCommit) {
    try {
      const log = git([
        "log",
        "--oneline",
        "-n",
        "20",
        `${previousState.upstreamCommit}..${upstreamCommit}`,
      ]).trim();
      if (log) {
        console.log("\nUpstream commits since last sync:");
        for (const line of log.split(/\r?\n/)) console.log(`  ${line}`);
      }
    } catch {}
  }
}

const localTree = readTree("HEAD");
const upstreamTree = readTree(UPSTREAM_REF);

const buckets = new Map();
for (const key of [...ALL_SCOPES, "other", "protected-skipped", "ignored-skipped", "removed-upstream"]) {
  buckets.set(key, []);
}

for (const [relPath, oid] of upstreamTree.entries()) {
  const localOid = localTree.get(relPath);
  if (localOid === oid) continue;
  const kind = localOid ? "M" : "A";
  if (isProtected(relPath)) {
    buckets.get("protected-skipped").push({ kind, relPath, oid });
    continue;
  }
  if (isIgnoredUpstream(relPath)) {
    buckets.get("ignored-skipped").push({ kind, relPath, oid });
    continue;
  }
  const scope = scopeOf(relPath);
  buckets.get(scope).push({ kind, relPath, oid });
}

for (const [relPath] of localTree.entries()) {
  if (upstreamTree.has(relPath) || isProtected(relPath) || isIgnoredUpstream(relPath)) continue;
  const scope = scopeOf(relPath);
  if (SELECTED_SCOPES.includes(scope)) {
    buckets.get("removed-upstream").push({ kind: "D", relPath, scope });
  }
}

console.log(`\nDiff summary against HEAD (selected scopes: ${SELECTED_SCOPES.join(", ")}):`);
for (const [key, list] of buckets.entries()) {
  if (!list.length) continue;
  const tag = SELECTED_SCOPES.includes(key)
    ? "sync"
    : key === "protected-skipped"
      ? "protected"
      : key === "ignored-skipped"
        ? "ignored"
        : "skip";
  console.log(`  - ${key} [${tag}]: ${list.length} file(s)`);
  for (const item of list.slice(0, 12)) {
    console.log(`      ${item.kind} ${item.relPath}`);
  }
  if (list.length > 12) {
    console.log(`      ... and ${list.length - 12} more`);
  }
}

const unmappedAppFiles = buckets
  .get("other")
  .filter((item) => item.relPath.startsWith("app/") && !isIgnoredUpstream(item.relPath));

if (unmappedAppFiles.length > 0) {
  console.warn(`\n[WARNING] ${unmappedAppFiles.length} unmapped file(s) under app/ were skipped by scopes:`);
  for (const item of unmappedAppFiles) {
    console.warn(`  ! ${item.kind} ${item.relPath}`);
  }
  console.warn(
    "  Review these files: add runtime modules to scopes or intentionally skipped files to ignoredUpstreamPaths in scripts/upstream-sync.config.json."
  );
}

const toSync = SELECTED_SCOPES.flatMap((scope) => buckets.get(scope));
const ASSET_ONLY_PREFIXES = [
  "app/site/aim-maps/",
  "app/site/aim-viewmodel/",
  "app/site/aim-audio/",
  "app/site/aim-ads/",
  "app/site/aim-occlusion/",
  "app/site/media/",
  "app/site/local/loading/",
  "app/site/local/skins/",
];
const newAppFiles = toSync.filter(
  (item) =>
    item.kind === "A" &&
    item.relPath.startsWith("app/") &&
    !ASSET_ONLY_PREFIXES.some((prefix) => item.relPath.startsWith(prefix)) &&
    /\.(?:js|mjs|cjs|css)$/i.test(item.relPath)
);
const overlaidSet = new Set(CONFIG.overlaidFiles || []);
const touchedOverlaid = toSync.filter((item) => overlaidSet.has(item.relPath));
const removedUpstream = buckets.get("removed-upstream");

console.log("\n[FORK CHECKLIST]");
if (newAppFiles.length > 0) {
  console.log(`  - New app code modules (${newAppFiles.length}): review before syncing (add incompatible files to ignoredUpstreamPaths or pass --allow-new-app-files):`);
  for (const item of newAppFiles) console.log(`      + ${item.relPath}`);
} else {
  console.log("  - New app code modules: 0");
}
if (touchedOverlaid.length > 0) {
  console.log(`  - Overlaid Vaim files touched (${touchedOverlaid.length}): verify apply-vaim-overlay.mjs anchors & patches after sync:`);
  for (const item of touchedOverlaid) console.log(`      * ${item.relPath}`);
} else {
  console.log("  - Overlaid Vaim files touched: 0");
}
console.log(`  - Removed upstream files: ${removedUpstream.length} (kept unless --delete-removed is passed)`);

if (!APPLY) {
  console.log(`\n[CHECK] ${toSync.length} file(s) ready to sync. Run with --apply to update working tree.`);
  process.exit(0);
}

if (newAppFiles.length > 0 && !ALLOW_NEW_APP_FILES) {
  console.error(
    `\nAborting --apply: ${newAppFiles.length} new code module(s) under app/ require manual compatibility review.\n` +
      `Add incompatible files to ignoredUpstreamPaths in scripts/upstream-sync.config.json or re-run with --allow-new-app-files.`
  );
  process.exit(1);
}

if (!ALLOW_DIRTY) {
  const dirty = git(["status", "--porcelain"]).trim();
  if (dirty) {
    console.error("\nWorking tree has uncommitted changes. Commit/stash first or pass --allow-dirty.");
    process.exit(1);
  }
}

const currentPkg = JSON.parse(fs.readFileSync(path.join(ROOT, "app", "package.json"), "utf8"));
const savedVersion = currentPkg.version;

console.log(`\nSyncing ${toSync.length} file(s) from ${UPSTREAM_REF} (preserving version ${savedVersion})...`);
for (const item of toSync) {
  const dest = path.join(ROOT, item.relPath);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const content = git(["cat-file", "blob", item.oid], { binary: true });
  fs.writeFileSync(dest, content);
}

if (DELETE_REMOVED) {
  const removed = buckets.get("removed-upstream");
  const bundleRefs = [];
  for (const dir of ["app/site/next/js", "base/next/js"]) {
    const abs = path.join(ROOT, dir);
    if (!fs.existsSync(abs)) continue;
    for (const entry of fs.readdirSync(abs)) {
      if (entry.endsWith(".js") || entry.endsWith(".mjs")) {
        bundleRefs.push(fs.readFileSync(path.join(abs, entry), "utf8"));
      }
    }
  }
  for (const item of removed) {
    const baseName = path.basename(item.relPath);
    const stillReferenced = bundleRefs.some((src) => src.includes(baseName));
    if (stillReferenced) {
      console.warn(`[WARNING] Skipping delete of ${item.relPath}: still referenced by local bundle JS.`);
      continue;
    }
    const target = path.join(ROOT, item.relPath);
    if (fs.existsSync(target)) fs.unlinkSync(target);
  }
  if (removed.length) console.log(`Processed ${removed.length} file(s) removed upstream.`);
}

console.log("\nApplying Vaim overlay...");
execFileSync(process.execPath, ["scripts/apply-vaim-overlay.mjs", `--keep-version=${savedVersion}`], {
  cwd: ROOT,
  stdio: "inherit",
});

if (fs.existsSync(path.join(ROOT, "scripts", "build-scenarios.mjs"))) {
  console.log("\nRebuilding app/training-set.json...");
  execFileSync(process.execPath, ["scripts/build-scenarios.mjs"], {
    cwd: ROOT,
    stdio: "inherit",
  });
}

console.log("\nChecking overlay idempotency...");
execFileSync(process.execPath, ["scripts/apply-vaim-overlay.mjs", "--dry-run"], {
  cwd: ROOT,
  stdio: "inherit",
});

fs.writeFileSync(
  STATE_PATH,
  JSON.stringify(
    {
      upstreamRepo: CONFIG.upstream.url,
      upstreamRef: UPSTREAM_REF,
      upstreamCommit,
      upstreamDate,
      syncedAt: new Date().toISOString(),
      syncedScopes: SELECTED_SCOPES,
      syncedFilesCount: toSync.length,
    },
    null,
    2
  ) + "\n",
  "utf8"
);

console.log("\nRunning verification...");
execFileSync(process.execPath, ["scripts/verify-vaim.mjs"], {
  cwd: ROOT,
  stdio: "inherit",
});

if (unmappedAppFiles.length > 0) {
  console.warn(`\n[WARNING] Remember to review ${unmappedAppFiles.length} unmapped file(s) under app/ listed above.`);
}

console.log("\nUpstream sync complete. Review changes with `git status` / `git diff` and test with `npm start` inside app/.");
