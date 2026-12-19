#!/usr/bin/env node
// Idempotently applies Vaim branding, repository URLs, Vietnamese defaults,
// offline workshop safety defaults, and convenience scripts on top of upstream files.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONFIG_PATH = path.join(ROOT, "scripts", "upstream-sync.config.json");
const CONFIG = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
const VAIM = CONFIG.vaim;

const args = process.argv.slice(2);
const DRY_RUN = args.includes("--dry-run");
const keepVersionArg = args.find((a) => a.startsWith("--keep-version="));
const KEEP_VERSION = keepVersionArg ? keepVersionArg.slice("--keep-version=".length).trim() : "";

const changed = [];

function detectEol(text) {
  return text.includes("\r\n") ? "\r\n" : "\n";
}

function normalizeEol(text, eol) {
  return text.replace(/\r?\n/g, eol);
}

function updateTextFile(relPath, transform) {
  const fullPath = path.join(ROOT, relPath);
  if (!fs.existsSync(fullPath)) return false;
  const raw = fs.readFileSync(fullPath, "utf8");
  const eol = detectEol(raw);
  const unix = raw.replace(/\r\n/g, "\n");
  const nextUnix = transform(unix);
  if (typeof nextUnix !== "string" || nextUnix === unix) return false;
  const out = normalizeEol(nextUnix, eol);
  if (!DRY_RUN) fs.writeFileSync(fullPath, out, "utf8");
  changed.push(relPath);
  return true;
}

function replaceBrandTokens(text) {
  return text
    .replace(/\bOPENVAIM\b/g, VAIM.upperName)
    .replace(/\bopenVaim\b/g, VAIM.name)
    .replace(/\bOpenAim\b/g, VAIM.name);
}

function replaceAllBrandTokens(text) {
  return replaceBrandTokens(text)
    .replace(/\bAIMTRAINER\b/g, VAIM.upperName)
    .replace(/\bAimTrainer\b/g, VAIM.name);
}

function transformPackageJson(unix) {
  const pkg = JSON.parse(unix);
  const version = KEEP_VERSION || pkg.version;

  pkg.name = VAIM.packageName;
  pkg.productName = VAIM.name;
  pkg.version = version;
  pkg.description = "Vaim — VALORANT aim trainer with real maps, recoil and movement accuracy";

  pkg.scripts = pkg.scripts || {};
  pkg.scripts.prebuild = "node ../scripts/build-scenarios.mjs";
  pkg.scripts["build:pack"] = "node ../scripts/build-update-pack.mjs";
  pkg.scripts.verify = "node ../scripts/verify-vaim.mjs";
  pkg.scripts.overlay = "node ../scripts/apply-vaim-overlay.mjs";
  pkg.scripts["sync:check"] = "node ../scripts/sync-upstream.mjs --check";
  pkg.scripts["sync:apply"] = "node ../scripts/sync-upstream.mjs --apply";

  pkg.build = pkg.build || {};
  pkg.build.appId = VAIM.appId;
  pkg.build.productName = VAIM.name;
  if (Array.isArray(pkg.build.files)) {
    pkg.build.files = pkg.build.files.filter((f) => f !== "content-list.json");
  }
  pkg.build.extraResources = [
    { from: "../base", to: "base" },
    { from: "../site_meta.json", to: "site_meta.json" },
    {
      from: "site",
      to: "site",
      filter: ["**/*", "!**/source.json"],
    },
  ];
  pkg.build.portable = { ...(pkg.build.portable || {}), artifactName: VAIM.portableName };
  pkg.build.nsis = {
    ...(pkg.build.nsis || {}),
    artifactName: VAIM.installerName,
    shortcutName: VAIM.name,
  };

  const hadTrailingNewline = unix.endsWith("\n");
  return JSON.stringify(pkg, null, 2) + (hadTrailingNewline ? "\n" : "");
}

function transformMainJs(unix) {
  let out = replaceBrandTokens(unix).replace(/\bAimTrainer\b/g, VAIM.name);

  out = out
    .replace(/app\.setPath\("userData",\s*path\.join\(process\.env\.AIM_PROFILE,\s*"[^"]+"\)\)/g,
      `app.setPath("userData", path.join(process.env.AIM_PROFILE, "${VAIM.userDataDir}"))`)
    .replace(/app\.setPath\("userData",\s*path\.join\(app\.getPath\("appData"\),\s*"[^"]+"\)\)/g,
      `app.setPath("userData", path.join(app.getPath("appData"), "${VAIM.userDataDir}"))`);

  const workshopApiOnline = String(VAIM.workshopApiOnline || "").trim().replace(/\/$/, "");
  const discordClientId = String(VAIM.discordClientId || "").trim();
  const workshopConfigured = Boolean(workshopApiOnline && discordClientId);
  const workshopEnabledExpr = workshopConfigured
    ? 'process.env.AIM_COMMUNITY_WORKSHOP !== "0"'
    : 'process.env.AIM_COMMUNITY_WORKSHOP === "1"';

  const workshopHideCss = 'const WORKSHOP_HIDE_CSS = COMMUNITY_WORKSHOP_ENABLED ? "" : `\n  html[data-aim-local]:not(#es) body .hall-topnav .hall-tab[data-action="tab-pw"],\n  html[data-aim-local]:not(#es) body .es-account-slot,\n  .hall-topnav .hall-tab[data-action="tab-pw"],\n  .es-account-slot { display: none !important; }\n`;';
  if (!out.includes("const COMMUNITY_WORKSHOP_ENABLED")) {
    out = out.replace(
      /(\n)(const HIDE_CSS = `)/,
      `$1const COMMUNITY_WORKSHOP_ENABLED = ${workshopEnabledExpr};\n${workshopHideCss}\n$2`
    );
  } else {
    out = out.replace(
      /const COMMUNITY_WORKSHOP_ENABLED\s*=.*;/,
      `const COMMUNITY_WORKSHOP_ENABLED = ${workshopEnabledExpr};`
    );
    out = out.replace(
      /const WORKSHOP_HIDE_CSS = COMMUNITY_WORKSHOP_ENABLED \? "" : `[\s\S]*?`;/,
      workshopHideCss
    );
  }
  if (!out.includes("${WORKSHOP_HIDE_CSS}")) {
    out = out.replace(
      /(aside\.aim-game-credit,\s*details\.contact-credit\s*\{\s*display:\s*none\s*!important;\s*\}\n)(`;)/,
      "$1${WORKSHOP_HIDE_CSS}$2"
    );
  }
  if (!/\.\.\.\(COMMUNITY_WORKSHOP_ENABLED \? \[/.test(out)) {
    out = out.replace(
      /(\n)(  \["COMMUNITY WORKSHOP", COMMUNITY_WORKSHOP_JS\],\n  \["WORKSHOP LAYOUT", WORKSHOP_LAYOUT_JS\],\n  \["WORKSHOP 3D COVERS", WORKSHOP_3D_JS\],)/,
      '$1  ...(COMMUNITY_WORKSHOP_ENABLED ? [\n    ["COMMUNITY WORKSHOP", COMMUNITY_WORKSHOP_JS],\n    ["WORKSHOP LAYOUT", WORKSHOP_LAYOUT_JS],\n    ["WORKSHOP 3D COVERS", WORKSHOP_3D_JS],\n    ["LEADERBOARDS", LEADERBOARDS_JS],\n  ] : []),'
    );
  }
  out = out.replace(/\n  \["LEADERBOARDS", LEADERBOARDS_JS\],(?=\n  \["TARGET WORKSHOP")/, "");
  out = out.replace(
    /(\.\.\.\(COMMUNITY_WORKSHOP_ENABLED \? \[[\s\S]*?    \["WORKSHOP 3D COVERS", WORKSHOP_3D_JS\],\n)(?!    \["LEADERBOARDS")/,
    '$1    ["LEADERBOARDS", LEADERBOARDS_JS],\n'
  );
  out = out.replace(
    /const WORKSHOP_API_ONLINE\s*=\s*"[^"]*";/,
    `const WORKSHOP_API_ONLINE = ${JSON.stringify(workshopApiOnline)};`
  );
  out = out.replace(
    /const WORKSHOP_API_BASE = \(process\.env\.AIM_COMMUNITY_WORKSHOP === "1"(\n\s*\? [\s\S]*?: "")\)\)?;/,
    'const WORKSHOP_API_BASE = (COMMUNITY_WORKSHOP_ENABLED$1);'
  );
  if (!/const WORKSHOP_API_BASE = \(COMMUNITY_WORKSHOP_ENABLED/.test(out)) {
    out = out.replace(
      /const WORKSHOP_API_BASE = \((process\.env\.AIM_WORKSHOP_API[\s\S]*?)\)\.replace\(\/\\\/\$\/,\s*""\);/,
      'const WORKSHOP_API_BASE = (COMMUNITY_WORKSHOP_ENABLED\n  ? ($1).replace(/\\/$/, "")\n  : "");'
    );
  }
  out = out.replace(
    /const WORKSHOP_API_BASE = \(COMMUNITY_WORKSHOP_ENABLED\n\s*\? \(process\.env\.AIM_WORKSHOP_API \|\| WORKSHOP_API_ONLINE\)\.replace\(\/\\\/\$\/, ""\)\n\s*: ""\);/,
    'const WORKSHOP_API_BASE = (COMMUNITY_WORKSHOP_ENABLED\n  ? (process.env.AIM_WORKSHOP_API ||\n  (app.isPackaged ? WORKSHOP_API_ONLINE : (WORKSHOP_API_ONLINE || "http://127.0.0.1:8138"))).replace(/\\/$/, "")\n  : "");'
  );
  // Bump local dev Workshop read timeout from 650 ms to 2500 ms so local Miniflare/D1 cold starts don't time out.
  out = out.replace(
    /const WORKSHOP_READ_TIMEOUT = \/\^http:\\\/\\\/\(\?:127\\\.0\\\.0\\\.1\|localhost\)\(\?:\:\|\\\/\|\$\)\/i\.test\(WORKSHOP_API_BASE\) \? 650 : 5000;/,
    'const WORKSHOP_READ_TIMEOUT = /^http:\\/\\/(?:127\\.0\\.0\\.1|localhost)(?::|\\/|$)/i.test(WORKSHOP_API_BASE) ? 2500 : 5000;'
  );
  // Strip unused Native C++ / Thin-Installer / D3D11 CustomSkins hooks (not shipped in WebGL2 standalone build).
  out = out
    .replace(/^const NATIVE_VIDEO_SETTING_JS = [^\n]*\n/m, "")
    .replace(/^const AUTO_EQUIP_SETTING_JS = [^\n]*\n/m, "")
    .replace(/^const NATIVE_ROUND_UI_JS = [^\n]*\n/m, "")
    .replace(/^let customSkinCatalog;\n/m, "")
    .replace(/^  \["NATIVE ROUND", NATIVE_ROUND_UI_JS\],\n/m, "")
    .replace(/^  \["NATIVE VIDEO SETTING", NATIVE_VIDEO_SETTING_JS\],\n/m, "")
    .replace(/^  \["AUTO EQUIP SETTING", AUTO_EQUIP_SETTING_JS\],\n/m, "")
    .replace(/\/\/ Collection runs in the lobby window\.[\s\S]*?function prepareLobbyScripts\(catalog\) \{[\s\S]*?\n\}\n/,
      'const UI_SCRIPT_BATCH = [["NATIVE SKIN CATALOG", "window.__aimFolderSkins = [];"], ...UI_SCRIPTS].map(([name, source]) => uiScriptRun(name, source)).join("\\n");\nconst BROWSER_BODY = `<script>${noCloseTag(STARTUP_SCREEN_RUN, "script")}</script><script>${noCloseTag(UI_SCRIPT_BATCH, "script")}</script>`;\n')
    .replace(/let UI_SCRIPT_BATCH, BROWSER_BODY;\n/, "")
    .replace(/  const thumbnail = customSkinCatalog\.thumbnail\(urlPath\);\n  if \(thumbnail\) return thumbnail;\n/, "")
    .replace(/  \/\/ game-files-v1:[\s\S]*?  if \(app\.isPackaged\) \{[\s\S]*?  \}\n/, "")
    .replace(/  const skinProgress = require\("\.\/skin-progress\.js"\)\.create\(BrowserWindow\);[\s\S]*?  \}\n/, "")
    .replace(/^  registerSkinLibrary\(\);\n/m, "")
    .replace(/^  skinProgress\.close\(\);\n/m, "")
    .replace(/^  gameFilesWindow\.close\(\);\n/m, "")
    .replace(/  \/\/ native-round-v1 \(bridge step 4\):[\s\S]*?\n  \}\);\n/, "");
  out = out
    .replace(/OPENVAIM_UPDATE_TEST_SERVER/g, "VAIM_UPDATE_TEST_SERVER")
    .replace(/appId:\s*"local\.aimtrainer\.offline"/g, `appId: "${VAIM.appId}"`);
  out = out.replace(
    /const DISCORD_CLIENT_ID\s*=\s*[^;]+;/,
    `const DISCORD_CLIENT_ID = process.env.AIM_DISCORD_CLIENT_ID || ${JSON.stringify(discordClientId)};`
  );
  out = out.replace(
    /(ipcMain\.handle\("aim:workshop:login",\s*async\s*\(\)\s*=>\s*\{\n)(?!\s*if \(!DISCORD_CLIENT_ID\))/,
    '$1  if (!DISCORD_CLIENT_ID) {\n    throw new Error("Discord sign-in is not configured yet.");\n  }\n'
  );
  out = out.replace(
    /(async function workshopRequest\([^)]*\)\s*\{\n)(?!\s*if \(![^)]*WORKSHOP_API_BASE)/,
    '$1  if (!WORKSHOP_API_BASE) { const failure = new Error("Community Workshop is currently disabled."); failure.offline = true; throw failure; }\n'
  );
  out = out.replace(
    /(async function workshopRead\([^)]*\)\s*\{\n)(?!\s*if \(![^)]*WORKSHOP_API_BASE)/,
    '$1  if (!WORKSHOP_API_BASE) return null;\n'
  );
  out = out.replace(
    /(function approvedCommunityCards\(\)\s*\{\n)(?!\s*if \(![^)]*WORKSHOP_API_BASE)/,
    '$1  if (!WORKSHOP_API_BASE) return Promise.resolve([]);\n'
  );
  out = out.replace(
    /(ipcMain\.handle\("aim:workshop:avatar",\s*async\s*\(\)\s*=>\s*\{\n)(?!\s*if \(!WORKSHOP_API_BASE\))/,
    '$1  if (!WORKSHOP_API_BASE) return { data: null };\n'
  );
  out = out.replace(
    /(async function workshopPicture\([^)]*\)\s*\{\n)(?!\s*if \(!WORKSHOP_API_BASE\))/,
    '$1  if (!WORKSHOP_API_BASE) return null;\n'
  );
  if (!out.includes("workshopEnabled:")) {
    out = out.replace(
      /(\binstalled:\s*app\.isPackaged[^\n]*\n)/,
      "$1    workshopEnabled: !!WORKSHOP_API_BASE,\n"
    );
  }

  out = out.replace(/const LANG_CODES\s*=\s*(\[[^\]]+\]);/, (full, arrText) => {
    try {
      const codes = JSON.parse(arrText);
      if (Array.isArray(codes)) {
        const supported = codes.filter((c) => c === "en" || fs.existsSync(path.join(ROOT, "app", "i18n", `${c}.json`)));
        const ordered = [VAIM.defaultLang, ...supported.filter((c) => c !== VAIM.defaultLang)];
        return `const LANG_CODES = ${JSON.stringify(ordered).replace(/,/g, ", ")};`;
      }
    } catch {}
    return full;
  });

  out = out.replace(
    /(const LANG_HEAD = `[^`]*?\blet c = ")[a-z-]+(";)/,
    `$1${VAIM.defaultLang}$2`
  );
  out = out.replace(
    /(const LANG_HEAD = `[^`]*?localStorage\.getItem\("aim-ui-lang"\)\s*\|\|\s*")[a-z-]+(")/,
    `$1${VAIM.defaultLang}$2`
  );

  if (!out.includes("function closeHttpServer()")) {
    out = out.replace(
      /let mainWindow = null;/,
      `let mainWindow = null;\nlet httpServer = null;\n\nfunction closeHttpServer() {\n  if (!httpServer) return;\n  const srv = httpServer;\n  httpServer = null;\n  try {\n    srv.close();\n    srv.closeAllConnections?.();\n  } catch {}\n}`
    );
  }
  out = out.replace(
    /(\n\s*)await startServer\(\);/,
    "$1httpServer = await startServer();"
  );
  if (!out.includes('app.once("will-quit", closeHttpServer);')) {
    out = out.replace(
      /(mainWindow = createWindow\(ORIGIN \+ START_PATH\);\n)/,
      '$1  app.once("will-quit", closeHttpServer);\n'
    );
  }
  out = out.replace(
    /require\("\.\/release-updates"\)\.register\(\(\)\s*=>\s*mainWindow\);/,
    'require("./release-updates").register(() => mainWindow, { closeServer: closeHttpServer });'
  );

  return out;
}

function transformBackupsJs(unix) {
  let out = unix.replace(/(?:openVaim|OpenAim|AimTrainer)-Backups/g, VAIM.backupsDir);
  out = out.replace(
    /path\.join\(app\.getPath\("appData"\),\s*"[^"]+-Backups"\)/g,
    `path.join(app.getPath("appData"), "${VAIM.backupsDir}")`
  );
  out = out.replace(/\bAimTrainer\b/g, VAIM.name).replace(/\ban Vaim backup\b/g, "a Vaim backup");
  return replaceBrandTokens(out);
}

function transformLobbyBarJs(unix) {
  let out = unix
    .replace(/const DISCORD_INVITE\s*=\s*"[^"]*";/, `const DISCORD_INVITE = "${VAIM.discordInvite}";`)
    .replace(/https:\/\/discord\.gg\/[A-Za-z0-9_-]+/g, VAIM.discordInvite)
    .replace(/https:\/\/ko-fi\.com\/openvaim/g, "")
    .replace(
      /(\n\s*)bar\.prepend\(supportLink\);\n\s*perkCard\(supportLink\);/,
      "$1if (false) { bar.prepend(supportLink); perkCard(supportLink); }"
    );
  return replaceBrandTokens(out);
}

function transformLeaderboardsJs(unix) {
  let out = unix
    .replace(/const KOFI\s*=\s*"[^"]*";/, 'const KOFI = "";')
    .replace(/const teaserHtml\s*=\s*\(\)\s*=>\s*`[\s\S]*?`;/, 'const teaserHtml = () => "";');
  return replaceBrandTokens(out);
}

function transformDiscordStatusJs(unix) {
  const discordClientId = String(VAIM.discordClientId || "").trim();
  let out = unix
    .replace(/const CLIENT_ID\s*=\s*[^;]+;/, `const CLIENT_ID = process.env.AIM_DISCORD_RPC_ID || ${JSON.stringify(discordClientId)};`)
    .replace(/https:\/\/discord\.gg\/[A-Za-z0-9_-]+/g, VAIM.discordInvite)
    .replace(/https:\/\/github\.com\/[^/"]+\/[^/"]+\/releases/g, `https://github.com/${VAIM.repo}/releases`)
    .replace(/"Join OpenVaim"/g, `"Join ${VAIM.name}"`)
    .replace(/"Download OpenVaim"/g, `"Download ${VAIM.name}"`)
    .replace(/(function connect\(n = 0\) \{\n)(?!\s*if \(!CLIENT_ID\))/, "$1  if (!CLIENT_ID) return;\n");
  return replaceBrandTokens(out);
}

function transformNativeGameBridgeMjs(unix) {
  let out = unix.replace(
    /log\("native load failed:", err\?\.message\);\n\s*\/\/ native-only-v1[^\n]*\n\s*throw err;/,
    [
      'log("native load failed, falling back to web engine:", err?.message);',
      '      toWeb(err?.message || "native engine unavailable");',
      '      return web.engine.prepareScenario(report, signal);',
    ].join("\n")
  );
  return replaceBrandTokens(out);
}

function transformReleaseUpdatesJs(unix) {
  let out = unix
    .replace(/https:\/\/api\.github\.com\/repos\/[^/"]+\/[^/"]+\/releases\/latest/g,
      `https://api.github.com/repos/${VAIM.repo}/releases/latest`)
    .replace(/https:\/\/github\.com\/[^/"]+\/[^/"]+\/releases\/download\//g,
      `https://github.com/${VAIM.repo}/releases/download/`)
    .replace(/https:\/\/github\.com\/[^/"]+\/[^/"]+\/releases/g,
      `https://github.com/${VAIM.repo}/releases`)
    .replace(/const MANIFEST_NAME\s*=\s*"[^"]*";/,
      `const MANIFEST_NAME = "${VAIM.name}-manifest.json";`)
    .replace(/const INSTALLER_NAMES\s*=\s*\[[^\]]*\];/,
      `const INSTALLER_NAMES = ["${VAIM.installerName}"];`)
    .replace(/const APP_EXE_NAMES\s*=\s*\[[^\]]*\];/,
      `const APP_EXE_NAMES = ["${VAIM.exeName}"];`)
    .replace(/"User-Agent":\s*"[^"]*"/g, `"User-Agent": "${VAIM.name}"`)
    .replace(/OPENVAIM_UPDATE_TEST_SERVER/g, "VAIM_UPDATE_TEST_SERVER")
    .replace(/(?:openVaim|OpenAim|AimTrainer)-Setup\.exe/g, VAIM.installerName)
    .replace(/\bAimTrainer\b/g, VAIM.name);
  return replaceBrandTokens(out);
}

function transformPatchUpdateJs(unix) {
  let out = unix
    .replace(/https:\/\/github\.com\/[^/"]+\/[^/"]+\/releases\/download\//g,
      `https://github.com/${VAIM.repo}/releases/download/`)
    .replace(/\.openvaim-update/g, ".vaim-update")
    .replace(/openVaim-pack-/g, `${VAIM.name}-pack-`)
    .replace(/openVaim-manifest\.json/g, `${VAIM.name}-manifest.json`)
    .replace(/\bAimTrainer\b/g, VAIM.name);
  return replaceBrandTokens(out);
}

function transformPatchApplyCjs(unix) {
  let out = unix
    .replace(/\["openVaim\.exe",\s*"AimTrainer\.exe"\]/g, `["${VAIM.portableName}", "${VAIM.exeName}"]`)
    .replace(/\.openvaim-update/g, ".vaim-update")
    .replace(/\bAimTrainer\b/g, VAIM.name);
  return replaceBrandTokens(out);
}

function transformTestReleaseUpdates(unix) {
  let out = unix
    .replace(/unkwsr\/open-aim/g, VAIM.repo)
    .replace(/(?:openVaim|OpenAim|AimTrainer)-Setup\\\.exe/g, VAIM.installerName.replace(".", "\\."))
    .replace(/(?:openVaim|OpenAim|AimTrainer)-Setup\.exe/g, VAIM.installerName)
    .replace(/AimTrainer\.exe/g, VAIM.portableName)
    .replace(/(?:openVaim|OpenAim)\.exe/g, VAIM.exeName)
    .replace(/OPENVAIM_UPDATE_TEST_SERVER/g, "VAIM_UPDATE_TEST_SERVER")
    .replace(/\bAimTrainer\b/g, VAIM.name);
  return replaceBrandTokens(out);
}

function transformStartupScreenJs(unix) {
  let out = unix.replace(
    /const CORNER\s*=\s*'<div class="su-corner"><i><\/i>[^<]*<\/div>';/,
    `const CORNER = '<div class="su-corner"><i></i>${VAIM.upperName}</div>';`
  );
  out = out.replace(/\/\^\(Loading\|(?![^/]*Đang tải)/, "/^(Loading|Đang tải|");
  return replaceBrandTokens(out);
}

function transformWorkerTestMain(unix) {
  let out = unix
    .replace(/test-data\/(?:openVaim|OpenAim|AimTrainer)/g, `test-data/${VAIM.userDataDir}`)
    .replace(/path\.join\(profile,\s*['"](?:openVaim|OpenAim|AimTrainer)['"]\)/g, `path.join(profile,'${VAIM.userDataDir}')`)
    .replace(/\bAimTrainer\b/g, VAIM.name);
  return replaceBrandTokens(out);
}

function transformThemeCss(unix) {
  let out = replaceBrandTokens(unix);
  if (!out.includes('html[data-aim-lang="vi"]')) {
    const viRule = [
      'html[data-aim-lang="vi"] {',
      '  --es-head: "Segoe UI", "Arial", sans-serif;',
      '}',
      'html[data-aim-lang="vi"]:not(#es) body :is(h1, h2, h3, .al-wk-hero-word, .al-wk-s-name, .hall-tab, .al-wk-chip, .al-wk-go, .al-wk-split-go, .hall-rail-quick, .hall-rail-cap, .hall-brand, .es-bar-btn, .es-bar-quick, .es-account-chip) {',
      '  font-stretch: normal !important;',
      '  line-height: 1.2;',
      '}',
    ].join("\n");
    out = out.replace(/(:root\s*\{[\s\S]*?\}\n)/, `$1\n${viRule}\n`);
  }
  out = out.replace(
    /--aim-local-footer:\s*"[^"]*"\s*!important;/g,
    `--aim-local-footer: "${VAIM.footerText}" !important;`
  );
  return out;
}

function transformI18nRuntime(unix) {
  let out = unix;
  if (!out.includes('"Tiếng Việt"')) {
    out = out.replace(/(const PROTECT\s*=\s*new Set\(\[)/, '$1"Tiếng Việt", ');
  }
  return out;
}

function rebrandI18nString(s) {
  return replaceBrandTokens(s)
    .replace(/\bAimTrainer\b/g, VAIM.name)
    .replace(/\ban Vaim backup\b/g, "a Vaim backup");
}

function transformI18nJson(unix) {
  const parsed = JSON.parse(unix);
  let mutated = false;
  const out = {};
  for (const [rawKey, rawVal] of Object.entries(parsed)) {
    const nextKey = rebrandI18nString(rawKey);
    const nextVal = typeof rawVal === "string" ? rebrandI18nString(rawVal) : rawVal;
    if (nextKey !== rawKey || nextVal !== rawVal) mutated = true;
    if (!(nextKey in out) || (!out[nextKey] && nextVal)) {
      out[nextKey] = nextVal;
    }
  }
  if (!mutated) return unix;
  const trailing = unix.endsWith("\n") ? "\n" : "";
  return JSON.stringify(out, null, 2) + trailing;
}

function transformDe9(unix) {
  let out = replaceBrandTokens(unix);
  out = out.replace(/https:\/\/open-aim\.invalid/g, "https://vaim.invalid");
  return out;
}

function transformPreloadJs(unix) {
  let out = unix;
  // Strip unused D3D11 CustomSkins and Native C++ IPC bridges from renderer contextBridge.
  out = out
    .replace(/\n  skins:\s*\{\n[\s\S]*?\n  \},(?=\n  \/\/ From release 1\.3\.0:)/, "")
    .replace(/\n  \/\/ native-round-v1[^\n]*\n  native:\s*\{\n[\s\S]*?\n  \},(?=\n  \/\/ exit-button-v1)/, "");
  if (!out.includes("shellInfo.workshopEnabled")) {
    const shellDecl = 'const shellInfo = ipcRenderer.sendSync("aim:shell:info");';
    if (out.includes(shellDecl)) {
      out = out.replace(/\n?const shellInfo = ipcRenderer\.sendSync\("aim:shell:info"\);\n*/g, "\n");
      out = out.replace(
        'contextBridge.exposeInMainWorld("__aimDesktop", {',
        `${shellDecl}\n\ncontextBridge.exposeInMainWorld("__aimDesktop", {`
      );
    }
    out = out.replace(
      /\n(  workshop:\s*\{[\s\S]*?\n  \},)(?=\n  (?:\/\/ Desktop frame settings|setVsync:))/,
      "\n  ...(shellInfo.workshopEnabled ? {\n$1\n  } : {}),"
    );
  }
  return out;
}

function transformVideoSettingsJs(unix) {
  // Fix upstream ReferenceError bug: renderAntiAliasing was removed with the web AA row.
  let out = unix.replace(/renderLamps\(\);renderAntiAliasing\(\);/g, "renderLamps();");
  // Restore standalone Display mode row above Resolution (previously injected by deleted native-video-setting.js).
  if (!out.includes("aim-display-mode-row")) {
    const displaySnippet = [
      " function addDisplayModeControl(){",
      "  const api=window.__aimDesktop?.display;if(!api)return;",
      "  const options=[[0,'Fullscreen'],[1,'Windowed fullscreen'],[2,'Windowed']];",
      "  const readDisplay=()=>{try{const m=Number(api.get());return [0,1,2].includes(m)?m:1;}catch{return 1;}};",
      "  const paintDisplay=(row)=>{const cur=String(readDisplay());for(const b of row.querySelectorAll('button')){const on=b.dataset.displayMode===cur;b.classList.toggle('is-active',on);b.setAttribute('aria-checked',String(on));}};",
      "  for(const res of document.querySelectorAll('.hall-field[data-setting=\"resolution\"]')){",
      "   let row=res.parentElement?.querySelector(':scope > [data-setting=\"displayMode\"]');",
      "   if(!row){",
      "    const scope=[...res.attributes].filter(a=>a.name.startsWith('data-v-')).map(a=>a.name);",
      "    row=document.createElement('div');row.className='hall-field hall-choice aim-display-mode-row';row.dataset.setting='displayMode';",
      "    row.innerHTML='<span class=\"hall-field-text\"><b>Display mode</b><small>Fullscreen takes the screen over. Windowed fullscreen is borderless. Windowed is a normal window.</small></span><div class=\"hall-choice-options\" role=\"radiogroup\" aria-label=\"Display mode\"></div>';",
      "    for(const [val,label] of options){const b=document.createElement('button');b.type='button';b.role='radio';b.dataset.displayMode=String(val);b.textContent=label;b.onclick=()=>{try{api.set(val);}catch{}try{const nv=JSON.parse(lsGet(nvKey)||'{}');nv.display=val;lsSet(nvKey,JSON.stringify(nv));}catch{}paintDisplay(row);};row.lastElementChild.append(b);}",
      "    for(const el of [row,...row.querySelectorAll('*')])for(const a of scope)el.setAttribute(a,'');",
      "    res.before(row);",
      "   }",
      "   paintDisplay(row);",
      "  }",
      " }",
    ].join("\n");
    out = out.replace(
      " function addVideoControls(){",
      displaySnippet + "\n function addVideoControls(){"
    );
    out = out.replace(
      "window.__aimWatchPage(()=>{if(addQueued)return;addQueued=true;requestAnimationFrame(()=>{addQueued=false;addVideoControls()})},{childList:true,subtree:true});addVideoControls();",
      "window.__aimWatchPage(()=>{if(addQueued)return;addQueued=true;requestAnimationFrame(()=>{addQueued=false;addVideoControls();addDisplayModeControl()})},{childList:true,subtree:true});addVideoControls();addDisplayModeControl();"
    );
  }
  return replaceBrandTokens(out);
}

updateTextFile("app/package.json", transformPackageJson);
updateTextFile("app/main.js", transformMainJs);
updateTextFile("app/preload.js", transformPreloadJs);
updateTextFile("app/backups.js", transformBackupsJs);
updateTextFile("app/lobby-bar.js", transformLobbyBarJs);
updateTextFile("app/leaderboards.js", transformLeaderboardsJs);
updateTextFile("app/discord-status.js", transformDiscordStatusJs);
updateTextFile("app/video-settings.js", transformVideoSettingsJs);
updateTextFile("app/movement-hud.css", replaceBrandTokens);
updateTextFile("app/release-updates.js", transformReleaseUpdatesJs);
updateTextFile("app/release-updates-ui.js", (u) =>
  replaceBrandTokens(u).replace(/official open-aim GitHub repository/g, `official ${VAIM.name} GitHub repository`)
);
updateTextFile("app/patch-update.js", transformPatchUpdateJs);
updateTextFile("app/patch-apply.cjs", transformPatchApplyCjs);
updateTextFile("scripts/test-release-updates.cjs", transformTestReleaseUpdates);
updateTextFile("app/exit-button.js", replaceBrandTokens);
updateTextFile("app/startup-screen.js", transformStartupScreenJs);
updateTextFile("app/worker-test-main.cjs", transformWorkerTestMain);
updateTextFile("app/startup-profiler.cjs", replaceAllBrandTokens);
updateTextFile("app/hit-sound.js", replaceAllBrandTokens);
updateTextFile("app/flyable-route.cjs", replaceAllBrandTokens);
updateTextFile("app/theme-esports.css", transformThemeCss);
updateTextFile("app/studio/index.html", (u) =>
  replaceBrandTokens(u.replace(/<title>[^<]*<\/title>/i, `<title>${VAIM.name} Studio</title>`))
);
updateTextFile("app/studio/studio.js", replaceAllBrandTokens);
updateTextFile("app/i18n/runtime.js", transformI18nRuntime);

for (const langFile of ["app/i18n/ko.json", "app/i18n/ja.json", "app/i18n/zh.json"]) {
  updateTextFile(langFile, transformI18nJson);
}

for (const rel of [
  "app/site/local/threaded-game-bridge.mjs",
  "app/site/local/native-game-bridge.mjs",
  "app/site/local/potato.mjs",
  "app/site/next/js/ChJ6FlD4.js",
  "app/site/next/js/Dc2Dm9E6.js",
  "app/site/next/js/index.uPZ7wDgX.js",
  "app/site/next/js/performance-diagnostics.mjs",
  "app/site/_assets/r20261021-1/next/js/ChJ6FlD4.js",
  "app/site/_assets/r20261021-1/next/js/Dc2Dm9E6.js",
  "app/site/_assets/r20261021-1/next/js/index.uPZ7wDgX.js",
  "app/site/_assets/r20261021-1/next/js/performance-diagnostics.mjs",
  "base/_assets/r20261021-1/i18n/local-mode.mjs",
]) {
  const fn = rel.endsWith("native-game-bridge.mjs")
    ? transformNativeGameBridgeMjs
    : rel.endsWith("threaded-game-bridge.mjs")
      ? replaceAllBrandTokens
      : replaceBrandTokens;
  updateTextFile(rel, fn);
}

for (const rel of [
  "base/next/js/De9yqluI.js",
  "base/_assets/r20261021-1/next/js/De9yqluI.js",
]) {
  updateTextFile(rel, transformDe9);
}

const scenariosDir = path.join(ROOT, "scenarios");
if (fs.existsSync(scenariosDir)) {
  for (const file of fs.readdirSync(scenariosDir).filter((f) => f.endsWith(".json")).sort()) {
    updateTextFile(path.posix.join("scenarios", file), (unix) =>
      unix.replace(/"authorNickname"\s*:\s*"(?:openVaim|OpenAim|unkwsr)"/g, `"authorNickname": "${VAIM.name}"`)
    );
  }
}

console.log(
  `[${DRY_RUN ? "DRY-RUN" : "OVERLAY"}] ${changed.length} file(s) ${DRY_RUN ? "would be updated" : "updated"}${
    changed.length ? ":\n  - " + changed.join("\n  - ") : "."
  }`
);
