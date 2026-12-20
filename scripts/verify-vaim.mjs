#!/usr/bin/env node
// Verifies syntax, scenarios, unit tests, worker hot-patch anchors,
// Vaim brand/language integrity, and reports any missing Vietnamese i18n keys.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONFIG = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts", "upstream-sync.config.json"), "utf8"));
const VAIM = CONFIG.vaim;

const args = process.argv.slice(2);
const STRICT_I18N = args.includes("--strict-i18n");
const WRITE_MISSING_I18N = args.includes("--write-missing-i18n");

const failures = [];
const warnings = [];

function fail(section, msg) {
  failures.push(`[${section}] ${msg}`);
}

function readUtf8(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

function runNode(scriptArgs) {
  return execFileSync(process.execPath, scriptArgs, {
    cwd: ROOT,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

// 1. JS syntax checks
console.log("1/7 Checking JS syntax...");
const jsCheckDirs = ["app", "app/i18n", "scripts", "workshop/src", "workshop/test"];
let checkedJsCount = 0;
for (const dir of jsCheckDirs) {
  const fullDir = path.join(ROOT, dir);
  if (!fs.existsSync(fullDir)) continue;
  for (const entry of fs.readdirSync(fullDir, { withFileTypes: true })) {
    if (!entry.isFile() || !/\.(js|cjs|mjs)$/.test(entry.name)) continue;
    const rel = path.posix.join(dir, entry.name);
    try {
      runNode(["--check", rel]);
      checkedJsCount++;
    } catch (err) {
      fail("SYNTAX", `${rel}: ${err.stderr || err.message}`);
    }
  }
}
console.log(`    OK (${checkedJsCount} files checked)`);

// 2. Local require() and main.js asset checks
console.log("2/7 Checking local app module imports and assets...");
const REQUIRE_SKIP_FILES = new Set(["app/flyable-route.cjs"]);
let checkedRequires = 0;
let checkedMainAssets = 0;
for (const dir of ["app", "app/i18n"]) {
  const fullDir = path.join(ROOT, dir);
  if (!fs.existsSync(fullDir)) continue;
  for (const entry of fs.readdirSync(fullDir, { withFileTypes: true })) {
    if (!entry.isFile() || !/\.(js|cjs)$/.test(entry.name)) continue;
    const rel = path.posix.join(dir, entry.name);
    if (REQUIRE_SKIP_FILES.has(rel)) continue;
    const fullPath = path.join(fullDir, entry.name);
    const lines = fs.readFileSync(fullPath, "utf8").split(/\r?\n/);
    for (const line of lines) {
      if (/^\s*(\/\/|\*)/.test(line)) continue;
      for (const m of line.matchAll(/(?<![.\w])require\(\s*["'](\.\.?\/[^"']+)["']\s*\)/g)) {
        const target = m[1];
        const base = path.resolve(path.dirname(fullPath), target);
        const candidates = [
          base,
          `${base}.js`,
          `${base}.cjs`,
          `${base}.json`,
          path.join(base, "index.js"),
          path.join(base, "index.cjs"),
        ];
        checkedRequires++;
        if (!candidates.some((c) => fs.existsSync(c))) {
          fail("REQUIRE", `${rel} -> require("${target}") target file is missing`);
        }
      }
    }
  }
}

const mainJsRaw = readUtf8("app/main.js");
const mainAssetRefs = new Set();
for (const m of mainJsRaw.matchAll(/fs\.readFileSync\(\s*path\.join\(\s*__dirname\s*,\s*["']([^"']+\.(?:js|cjs|css))["']\s*\)/g)) {
  mainAssetRefs.add(m[1]);
}
for (const arrayName of ["THEME_CSS", "VALORANT_IMPORT_JS"]) {
  const block = mainJsRaw.match(new RegExp(`const\\s+${arrayName}\\s*=\\s*\\[([\\s\\S]*?)\\]`));
  if (block) {
    for (const m of block[1].matchAll(/["']([^"']+\.(?:js|cjs|css))["']/g)) {
      mainAssetRefs.add(m[1]);
    }
  }
}
for (const file of mainAssetRefs) {
  checkedMainAssets++;
  if (!fs.existsSync(path.join(ROOT, "app", file))) {
    fail("ASSET", `app/main.js references missing file app/${file}`);
  }
}
console.log(`    OK (${checkedRequires} require(s) and ${checkedMainAssets} main.js asset(s) resolved)`);

// 3. Scenario validation
console.log("3/7 Validating scenarios...");
try {
  const out = runNode(["scripts/build-scenarios.mjs", "--check"]).trim();
  console.log(`    OK (${out})`);
} catch (err) {
  fail("SCENARIOS", (err.stderr || err.stdout || err.message).trim());
}

// 4. Unit tests
console.log("4/7 Running unit tests...");
const unitTests = [
  ["scripts/test-release-updates.cjs"],
  ["scripts/test-valorant-import.cjs"],
];
if (fs.existsSync(path.join(ROOT, "workshop/test/worker.test.mjs"))) {
  unitTests.push(["--test", "workshop/test/worker.test.mjs"]);
} else {
  console.log("    SKIP (workshop/test/worker.test.mjs not present in public checkout)");
}
for (const testArgs of unitTests) {
  const label = testArgs[testArgs.length - 1];
  try {
    const out = runNode(testArgs);
    const passMatch = out.match(/# pass (\d+)/);
    const failMatch = out.match(/# fail (\d+)/);
    console.log(`    OK (${label}: pass=${passMatch?.[1] ?? "?"}, fail=${failMatch?.[1] ?? "0"})`);
  } catch (err) {
    fail("UNIT-TEST", `${label} failed:\n${err.stderr || err.stdout || err.message}`);
  }
}

// 5. Worker hot-patch anchor checks (mirrors app/worker-test-main.cjs assertions)
console.log("5/7 Verifying worker hot-patch anchors...");
const BUNDLE_PREFIXES = ["app/site/next/js", "app/site/_assets/r20261021-1/next/js"];
const ANCHOR_CHECKS = [
  {
    files: BUNDLE_PREFIXES.map((p) => `${p}/BiMsX6Xn.js`),
    exact: [
      { str: "function lU(n){return Hv(n).then(e=>{const t=e.clone(!0);return Ev(t),t})}", count: 1 },
      { str: "t_=70,mA=2,EA=1", count: 1 },
      { str: "lowLatency:!0,lowLatencyRev:mA", count: 1 },
      { str: "function q_(n){const[e,t,i]=dg(n.enemyHighlightColor)", count: 1 },
    ],
  },
  {
    files: BUNDLE_PREFIXES.map((p) => `${p}/Dc2Dm9E6.js`),
    exact: [
      { str: "'__name':'HallSwitch','props':{'label':{},'hint':{},", count: 1 },
      { str: "bz('span',nc,[cw['local']?", count: 1 },
    ],
  },
  {
    files: BUNDLE_PREFIXES.map((p) => `${p}/OkAdunfX.js`),
    exact: [
      { str: "function Jy(e,t,n,s={}){", count: 1 },
      { str: "function Bs(G){const ge=n.value?.buy(G)??!1,qe=Lt(),gt=zt.value;return ge&&qe&&gt&&dn.value?.remember(qe.shareCode,G,gt.original),ge}", count: 1 },
      { str: 'function v(b){if(oo(b)){s.buy(b)?(u.value=b,c.value=null):c.value="Detained: you cannot change gear now";return}if(b===r.value){p(!0);return}if(!s.buy(b)){c.value="Detained: you cannot change gear now";return}r.value=b,p(!0)}', count: 1 },
      { str: "s.scheduler??(me?_h():void 0)", count: 1 },
      { str: "globalThis.__aimDrillPreparation={engine:Xu,", count: 1 },
    ],
  },
  {
    files: ["app/site/local/threaded-game-bridge.mjs"],
    exact: [
      { str: "pointerEvents:'none'});host.appendChild(badge);", count: 1 },
      { str: "on(window,'keydown',e=>{if(e.code!=='F8'", count: 1 },
      { str: "on(window,'keydown',e=>{if(e.code!=='F9'", count: 1 },
    ],
  },
  {
    files: ["app/site/local/recording-clock.mjs"],
    exact: [{ str: "installRecordingKeys();", count: 1 }],
  },
  {
    files: ["app/site/aim-ui/scenario-loading.mjs"],
    exact: [{ str: "export function runScenarioLoading(prepare, workshop = null) {", count: 1 }],
  },
];

let anchorCount = 0;
for (const group of ANCHOR_CHECKS) {
  for (const rel of group.files) {
    if (!fs.existsSync(path.join(ROOT, rel))) {
      fail("ANCHOR", `Missing target file: ${rel}`);
      continue;
    }
    const content = readUtf8(rel);
    for (const rule of group.exact) {
      const actual = content.split(rule.str).length - 1;
      anchorCount++;
      if (actual !== rule.count) {
        fail("ANCHOR", `${rel}: expected ${rule.count}x for "${rule.str.slice(0, 60)}...", found ${actual}`);
      }
    }
  }
}
console.log(`    OK (${anchorCount} anchors verified)`);

// 6. Brand, Language & Config integrity
console.log("6/7 Checking Vaim brand, language, and config integrity...");
const requiredAssets = [
  "app/build/icon.ico",
  "app/build/icon.png",
  "app/build/installer.nsh",
  "app/site/local/vaim-logo.png",
  "app/i18n/vi.json",
  "app/i18n/css-content.cjs",
  "app/i18n/runtime.js",
  "app/update-release-source.cjs",
  "app/brand-name.js",
  "app/language.js",
];
for (const rel of requiredAssets) {
  if (!fs.existsSync(path.join(ROOT, rel))) fail("BRAND", `Missing protected asset: ${rel}`);
}

const pkg = JSON.parse(readUtf8("app/package.json"));
if (pkg.name !== VAIM.packageName) fail("BRAND", `app/package.json name=${pkg.name}, expected ${VAIM.packageName}`);
if (pkg.productName !== VAIM.name) fail("BRAND", `app/package.json productName=${pkg.productName}, expected ${VAIM.name}`);
if (pkg.build?.appId !== VAIM.appId) fail("BRAND", `app/package.json build.appId=${pkg.build?.appId}, expected ${VAIM.appId}`);
if (pkg.build?.portable?.artifactName !== VAIM.portableName) fail("BRAND", `app/package.json portable artifactName mismatch`);
if (pkg.build?.nsis?.artifactName !== VAIM.installerName) fail("BRAND", `app/package.json nsis artifactName mismatch`);
if (pkg.build?.nsis?.shortcutName !== VAIM.name) fail("BRAND", `app/package.json nsis shortcutName mismatch`);
if (/content-list\.mjs|copy-vc-runtime\.mjs/.test(pkg.scripts?.prebuild || "")) {
  fail("CONFIG", "app/package.json prebuild must not invoke thin-installer scripts (content-list/copy-vc-runtime)");
}
const extraResStr = JSON.stringify(pkg.build?.extraResources || []);
if (/!aim-maps|!aim-viewmodel|native-push|vc-runtime/.test(extraResStr)) {
  fail("CONFIG", "app/package.json extraResources must stay standalone (no native-push or excluded map/viewmodel assets)");
}

const mainJs = readUtf8("app/main.js");
if (!/const LANG_CODES = \["vi",/.test(mainJs)) fail("I18N", 'app/main.js LANG_CODES must put "vi" first');
if (!/let c = "vi";/.test(mainJs) || !mainJs.includes('localStorage.getItem("aim-ui-lang")')) {
  fail("I18N", 'app/main.js LANG_HEAD must default to "vi"');
}
if (!mainJs.includes('localStorage.getItem("al-hall-theme-v1") === "light"')) {
  fail("CONFIG", 'app/main.js LANG_HEAD must reset al-hall-theme-v1 from "light" to "dark"');
}
const themeEsportsCss = readUtf8("app/theme-esports.css");
if (!themeEsportsCss.includes("force-dark-settings-v1")) {
  fail("CONFIG", "app/theme-esports.css missing force-dark-settings-v1 .hall-light override");
}
if (themeEsportsCss.includes(".es-shotgraph-seg button.is-on { background: #ff4655;")) {
  fail("CONFIG", "app/theme-esports.css .es-shotgraph-seg must match .hall-choice-options style");
}
if (!mainJs.includes('path.join(app.getPath("appData"), "Vaim")')) fail("BRAND", 'app/main.js userData must be "Vaim"');
const workshopApiOnline = String(VAIM.workshopApiOnline || "").trim().replace(/\/$/, "");
const discordClientId = String(VAIM.discordClientId || "").trim();
const workshopConfigured = Boolean(workshopApiOnline && discordClientId);
const expectedWorkshopEnabledLine = workshopConfigured
  ? 'const COMMUNITY_WORKSHOP_ENABLED = process.env.AIM_COMMUNITY_WORKSHOP !== "0";'
  : 'const COMMUNITY_WORKSHOP_ENABLED = process.env.AIM_COMMUNITY_WORKSHOP === "1";';

if (!mainJs.includes(expectedWorkshopEnabledLine)) {
  fail("CONFIG", `app/main.js COMMUNITY_WORKSHOP_ENABLED must match upstream-sync.config.json (${expectedWorkshopEnabledLine})`);
}
if (!mainJs.includes("WORKSHOP_HIDE_CSS") || !mainJs.includes('.hall-tab[data-action="tab-pw"]')) {
  fail("CONFIG", "app/main.js missing WORKSHOP_HIDE_CSS offline tab/account hiding");
}
if (!/\.\.\.\(COMMUNITY_WORKSHOP_ENABLED \? \[[\s\S]*?"COMMUNITY WORKSHOP"/.test(mainJs)) {
  fail("CONFIG", "app/main.js UI_SCRIPTS must gate Workshop scripts behind COMMUNITY_WORKSHOP_ENABLED");
}
if (!/async function workshopPicture\([^)]*\)\s*\{\s*if \(!WORKSHOP_API_BASE\) return null;/.test(mainJs)) {
  fail("CONFIG", "app/main.js workshopPicture must short-circuit when WORKSHOP_API_BASE is empty");
}
if (!mainJs.includes(`const WORKSHOP_API_ONLINE = ${JSON.stringify(workshopApiOnline)};`) || mainJs.includes("aimtrainer-workshop.aimtw-hub.workers.dev")) {
  fail("CONFIG", `app/main.js WORKSHOP_API_ONLINE must match config (${JSON.stringify(workshopApiOnline)}) and not reference upstream worker`);
}
if (!mainJs.includes(`const DISCORD_CLIENT_ID = process.env.AIM_DISCORD_CLIENT_ID || ${JSON.stringify(discordClientId)};`)) {
  fail("CONFIG", "app/main.js DISCORD_CLIENT_ID must match upstream-sync.config.json");
}
if (mainJs.includes("1569347030931738865")) {
  fail("CONFIG", "app/main.js must not hardcode upstream Discord Client ID");
}
if (!mainJs.includes("workshopEnabled: !!WORKSHOP_API_BASE")) {
  fail("CONFIG", "app/main.js aim:shell:info must expose workshopEnabled: !!WORKSHOP_API_BASE");
}
const preloadJs = readUtf8("app/preload.js");
if (!preloadJs.includes("shellInfo.workshopEnabled")) {
  fail("CONFIG", "app/preload.js must gate workshop exposure behind shellInfo.workshopEnabled");
}

const lobbyBar = readUtf8("app/lobby-bar.js");
if (!lobbyBar.includes(VAIM.discordInvite)) fail("BRAND", `app/lobby-bar.js missing Discord invite ${VAIM.discordInvite}`);
if (/ko-fi\.com\/openvaim/i.test(lobbyBar)) fail("BRAND", "app/lobby-bar.js must not link upstream Ko-fi");

if (fs.existsSync(path.join(ROOT, "app/leaderboards.js")) && /ko-fi\.com\/openvaim/i.test(readUtf8("app/leaderboards.js"))) {
  fail("BRAND", "app/leaderboards.js must not link upstream Ko-fi");
}
if (fs.existsSync(path.join(ROOT, "app/discord-status.js"))) {
  const ds = readUtf8("app/discord-status.js");
  if (ds.includes("1579873327684653249") || ds.includes("epuUNRYgTF") || ds.includes("unkwsr/open-aim")) {
    fail("BRAND", "app/discord-status.js must not contain upstream Discord client ID, invite, or repo");
  }
}
if (fs.existsSync(path.join(ROOT, "app/update-release-source.cjs"))) {
  const urs = readUtf8("app/update-release-source.cjs");
  if (!urs.includes(VAIM.repo) || urs.includes("unkwsr/open-aim") || /openVaim/i.test(urs)) {
    fail("BRAND", "app/update-release-source.cjs must target Vaim repo without openVaim references");
  }
}
if (fs.existsSync(path.join(ROOT, "app/site/local/native-game-bridge.mjs"))) {
  const ngb = readUtf8("app/site/local/native-game-bridge.mjs");
  if (!/native load failed[\s\S]{0,160}toWeb\(/.test(ngb)) {
    fail("CONFIG", "app/site/local/native-game-bridge.mjs must fall back to web engine when native engine fails");
  }
}

const backupsJs = readUtf8("app/backups.js");
if (!backupsJs.includes(VAIM.backupsDir)) fail("BRAND", `app/backups.js missing ${VAIM.backupsDir}`);

const updaterJs = readUtf8("app/release-updates.js");
if (!updaterJs.includes(VAIM.repo) || !updaterJs.includes(VAIM.installerName) || updaterJs.includes("unkwsr/open-aim")) {
  fail("BRAND", `app/release-updates.js must target ${VAIM.repo} and ${VAIM.installerName}`);
}
if (!updaterJs.includes("hooks.closeServer") || !updaterJs.includes("app.exit(0)")) {
  fail("UPDATER", "app/release-updates.js must close server/window and fallback-exit cleanly on update");
}

const updaterUiJs = readUtf8("app/release-updates-ui.js");
if (/open-aim|openVaim/i.test(updaterUiJs)) {
  fail("BRAND", "app/release-updates-ui.js must not reference open-aim or openVaim");
}

const nsisScript = readUtf8("app/build/installer.nsh");
for (const macro of ["!macro customRemoveFiles", "!macro customUnInstallCheck", "!macro customUnInstallCheckCurrentUser"]) {
  if (!nsisScript.includes(macro)) {
    fail("UPDATER", `app/build/installer.nsh missing ${macro}`);
  }
}
if (nsisScript.includes("un.atomicRMDir")) {
  fail("UPDATER", "app/build/installer.nsh must not invoke un.atomicRMDir");
}

if (!mainJs.includes("closeHttpServer") || !mainJs.includes("{ closeServer: closeHttpServer }")) {
  fail("UPDATER", "app/main.js must wire closeHttpServer into release-updates.register");
}

if (!fs.existsSync(path.join(ROOT, "scripts/build-update-pack.mjs"))) {
  fail("UPDATER", "Missing scripts/build-update-pack.mjs");
} else {
  const buildPackJs = readUtf8("scripts/build-update-pack.mjs");
  if (!buildPackJs.includes("VAIM.repo") && !buildPackJs.includes(VAIM.repo)) {
    fail("UPDATER", "scripts/build-update-pack.mjs must target Vaim repo");
  }
  if (!buildPackJs.includes("-manifest.json") || !buildPackJs.includes("-pack-") || buildPackJs.includes("unkwsr/open-aim") || /openVaim/i.test(buildPackJs)) {
    fail("UPDATER", "scripts/build-update-pack.mjs has unbranded or invalid pack/manifest references");
  }
}

for (const protectedFile of [
  "workshop/",
  "landing/",
  "app/build/installer.nsh",
  "app/release-updates.js",
  "app/release-updates-ui.js",
  "app/patch-update.js",
  "app/patch-apply.cjs",
  "app/update-release-source.cjs",
  "scripts/build-update-pack.mjs",
  "scripts/test-release-updates.cjs",
]) {
  if (!CONFIG.protectedPaths.includes(protectedFile)) {
    fail("CONFIG", `scripts/upstream-sync.config.json protectedPaths must include ${protectedFile}`);
  }
}
const gitignoreRaw = readUtf8(".gitignore");
for (const hiddenEntry of ["/workshop/", ".wrangler/"]) {
  if (!gitignoreRaw.split(/\r?\n/).some((line) => line.trim() === hiddenEntry)) {
    fail("CONFIG", `.gitignore must ignore ${hiddenEntry}`);
  }
}
if (fs.existsSync(path.join(ROOT, "docs/WORKSHOP_SETUP.md"))) {
  fail("CONFIG", "docs/WORKSHOP_SETUP.md must be kept out of public docs/");
}
for (const orphan of [
  "CustomSkins",
  "app/game-files.js",
  "app/game-files-preload.js",
  "app/custom-skins.js",
  "app/skin-files.js",
  "app/skin-github.js",
  "app/skin-progress.js",
  "app/skin-progress-preload.cjs",
  "app/skin-updates.js",
  "app/auto-equip-setting.js",
  "app/native-round.js",
  "app/native-round-ui.js",
  "app/native-video-setting.js",
  "app/skip-death-setting.js",
  "app/studio-rebuild.mjs",
]) {
  if (fs.existsSync(path.join(ROOT, orphan))) {
    fail("CONFIG", `Unused upstream artifact should be removed: ${orphan}`);
  }
}
if (!Array.isArray(CONFIG.ignoredUpstreamPaths)) {
  fail("CONFIG", "scripts/upstream-sync.config.json missing ignoredUpstreamPaths array");
}

if (fs.existsSync(path.join(ROOT, "app/patch-update.js"))) {
  const patchUpdate = readUtf8("app/patch-update.js");
  if (!patchUpdate.includes(VAIM.repo) || patchUpdate.includes("unkwsr/open-aim") || patchUpdate.includes(".openvaim-update")) {
    fail("BRAND", `app/patch-update.js must target ${VAIM.repo} without .openvaim-update`);
  }
}

if (fs.existsSync(path.join(ROOT, "app/patch-apply.cjs"))) {
  const patchApply = readUtf8("app/patch-apply.cjs");
  if (patchApply.includes("openVaim.exe") || patchApply.includes("AimTrainer.exe")) {
    fail("BRAND", "app/patch-apply.cjs must use Vaim.exe / vaim.exe");
  }
  if (!patchApply.includes("recoverInterruptedPatch") || !patchApply.includes("require.main === module")) {
    fail("UPDATER", "app/patch-apply.cjs must export recoverInterruptedPatch and guard CLI execution");
  }
}

  if (/id:\s*"cypher"|v\s*===\s*"cypher"/i.test(readUtf8("app/agent-picker.js"))) {
    fail("CONFIG", "app/agent-picker.js must gate Cypher out on WebGL2 standalone while hiding [data-kb-group=\"cypher\"]");
  }
  if (!readUtf8("app/agent-picker.js").includes('data-kb-group=\\"cypher\\"')) {
    fail("CONFIG", "app/agent-picker.js must hide Cypher's Controls tab via [data-kb-group=\"cypher\"]");
  }
  if (/'cypher'/.test(readUtf8("app/site/local/neon-kit.mjs"))) {
    fail("CONFIG", "app/site/local/neon-kit.mjs pickedAgent must not allow 'cypher' on WebGL2 standalone");
  }
  if (/LOCK_AGENTS = \[[^\]]*"cypher"/.test(readUtf8("app/studio/drill.js"))) {
    fail("CONFIG", "app/studio/drill.js LOCK_AGENTS must not include 'cypher' on WebGL2 standalone");
  }
  if (!/^\s*bait:\s*'/m.test(readUtf8("app/studio/studio.js"))) {
    fail("CONFIG", "app/studio/studio.js ICON must define bait icon to prevent 'undefined' in toolbar");
  }
  if (!readUtf8("app/i18n/runtime.js").includes("àáảãạăằắẳẵặâầấẩẫậđ")) {
    fail("I18N", "app/i18n/runtime.js must detect Vietnamese diacritics as already-translated in multi-sentence lookup");
  }
  // v1.2.1 WebGL2 production hardening guards
  if (!mainJs.includes("NATIVE_ONLY_HIDE_CSS") || !mainJs.includes('[data-setting="nvidiaReflex"]') || !mainJs.includes('[data-setting="rawInputBuffer"]') || !mainJs.includes('[data-setting="scrollWeaponSwitch"]')) {
    fail("CONFIG", "app/main.js must hide unsupported settings (nvidiaReflex, rawInputBuffer, scrollWeaponSwitch)");
  }
  if (preloadJs.includes('ipcRenderer.send("aim:shell:vsync"')) {
    fail("CONFIG", "app/preload.js must not send unhandled aim:shell:vsync IPC");
  }
  if (!readUtf8("app/movement-hud.js").includes("const MOVE_HUD_ENABLED = true;")) {
    fail("CONFIG", "app/movement-hud.js must enable MOVE_HUD_ENABLED on WebGL2");
  }
  if (!readUtf8("app/leaderboards.js").includes("window.__aimDesktop?.native && r?.run")) {
    fail("CONFIG", "app/leaderboards.js must gate Watch replay button behind window.__aimDesktop?.native");
  }
  const collectionJs = readUtf8("app/collection.js");
  if (/prelude-vandal-(green|white|blue)/.test(collectionJs)) {
    fail("CONFIG", "app/collection.js must not expose unsupported Prelude chroma variants");
  }
  const drillJs = readUtf8("app/studio/drill.js");
  if (/SMOKE_AGENTS\s*=\s*\[[^\]]*"cypher"/.test(drillJs)) {
    fail("CONFIG", "app/studio/drill.js SMOKE_AGENTS must exclude 'cypher' on WebGL2");
  }
  if (!drillJs.includes("doc.rules.playerAgent = round.lockAgent;") || !drillJs.includes("const trackDamage = 0;")) {
    fail("CONFIG", "app/studio/drill.js must emit playerAgent for lockAgent and clamp trackDamage = 0 on WebGL2");
  }
  const studioJs = readUtf8("app/studio/studio.js");
  if (!studioJs.includes('Object.entries(MOVES).filter(([move]) => move !== "bait")') || studioJs.includes('["crosshair", "When I aim at a bot"]')) {
    fail("CONFIG", "app/studio/studio.js must gate out unsupported Baiter/crosshairTrigger creation UI");
  }
  if (!readUtf8("app/site/local/threaded-game-bridge.mjs").includes("s.agent='omen'")) {
    fail("CONFIG", "app/site/local/threaded-game-bridge.mjs must enforce lockAgent and sanitize cypher smokes to omen");
  }

  const themeCss = readUtf8("app/theme-esports.css");
if (!themeCss.includes('html[data-aim-lang="vi"]') || !themeCss.includes(VAIM.footerText)) {
  fail("BRAND", "app/theme-esports.css missing Vietnamese heading rule or Vaim footer token");
}

const startupJs = readUtf8("app/startup-screen.js");
if (!startupJs.includes(`>VAIM<`) || !startupJs.includes("Đang tải")) {
  fail("BRAND", "app/startup-screen.js missing VAIM corner mark or Vietnamese loading check");
}

const strayTargets = [];
for (const entry of fs.readdirSync(path.join(ROOT, "app"), { withFileTypes: true })) {
  if (entry.isFile() && /\.(js|cjs|css)$/.test(entry.name)) strayTargets.push(`app/${entry.name}`);
}
strayTargets.push(
  "app/i18n/ko.json",
  "app/i18n/ja.json",
  "app/i18n/zh.json",
  "app/studio/index.html",
  "app/studio/studio.js",
  "base/next/js/De9yqluI.js",
  "base/_assets/r20261021-1/next/js/De9yqluI.js",
  "app/site/aim-ui/scenario-loading.mjs",
  "app/site/next/js/ChJ6FlD4.js",
  "app/site/next/js/Dc2Dm9E6.js",
  "app/site/next/js/index.uPZ7wDgX.js",
  "app/site/_assets/r20261021-1/next/js/ChJ6FlD4.js",
  "app/site/_assets/r20261021-1/next/js/Dc2Dm9E6.js",
  "app/site/_assets/r20261021-1/next/js/index.uPZ7wDgX.js"
);
for (const rel of strayTargets) {
  if (!fs.existsSync(path.join(ROOT, rel))) continue;
  const content = readUtf8(rel);
  if (/openVaim/i.test(content)) {
    fail("BRAND", `Found unbranded "openVaim" in ${rel}`);
  }
}
for (const rel of [
  "app/flyable-route.cjs",
  "app/startup-profiler.cjs",
  "app/studio/studio.js",
  "app/site/local/threaded-game-bridge.mjs",
]) {
  if (!fs.existsSync(path.join(ROOT, rel))) continue;
  if (/\bAimTrainer\b/i.test(readUtf8(rel))) {
    fail("BRAND", `Found legacy "AimTrainer" in ${rel}`);
  }
}
console.log("    OK");

// 7. Vietnamese i18n coverage diff
console.log("7/7 Checking Vietnamese i18n coverage vs ko/ja/zh...");
const viDict = JSON.parse(readUtf8("app/i18n/vi.json"));
const referenceKeys = new Set();
for (const ref of ["app/i18n/ko.json", "app/i18n/ja.json", "app/i18n/zh.json"]) {
  if (!fs.existsSync(path.join(ROOT, ref))) continue;
  for (const key of Object.keys(JSON.parse(readUtf8(ref)))) referenceKeys.add(key);
}
const missingVi = [...referenceKeys].filter((k) => !(k in viDict) || !viDict[k]);
if (missingVi.length > 0) {
  const msg = `${missingVi.length} key(s) present in ko/ja/zh are missing or empty in app/i18n/vi.json`;
  if (STRICT_I18N) fail("I18N", msg);
  else warnings.push(msg);
  console.log(`    WARN (${msg})`);
  for (const sample of missingVi.slice(0, 20)) console.log(`      - ${sample}`);
  if (missingVi.length > 20) console.log(`      ... and ${missingVi.length - 20} more`);
  if (WRITE_MISSING_I18N) {
    const outObj = Object.fromEntries(missingVi.map((k) => [k, ""]));
    const outFile = path.join(ROOT, "scripts", "missing-vi-keys.json");
    fs.writeFileSync(outFile, JSON.stringify(outObj, null, 2) + "\n", "utf8");
    console.log(`    Wrote scripts/missing-vi-keys.json`);
  }
} else {
  console.log(`    OK (0 missing keys across ${referenceKeys.size} reference keys; vi.json has ${Object.keys(viDict).length} keys)`);
}

if (warnings.length) {
  console.log(`\nWarnings: ${warnings.length}`);
}

if (failures.length) {
  console.error(`\nFAILED (${failures.length} error(s)):`);
  for (const item of failures) console.error(`  - ${item}`);
  process.exit(1);
}

console.log("\nVERIFY_VAIM_PASS: All checks passed.");
