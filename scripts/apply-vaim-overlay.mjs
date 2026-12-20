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
  const nativeOnlyHideCss = 'const NATIVE_ONLY_HIDE_CSS = `\n  [data-setting="nvidiaReflex"], [data-setting="rawInputBuffer"], [data-setting="scrollWeaponSwitch"] { display: none !important; }\n`;';
  if (!out.includes("const COMMUNITY_WORKSHOP_ENABLED")) {
    out = out.replace(
      /(\n)(const HIDE_CSS = `)/,
      `$1const COMMUNITY_WORKSHOP_ENABLED = ${workshopEnabledExpr};\n${workshopHideCss}\n${nativeOnlyHideCss}\n$2`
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
    if (!out.includes("const NATIVE_ONLY_HIDE_CSS")) {
      out = out.replace(
        /(const WORKSHOP_HIDE_CSS = COMMUNITY_WORKSHOP_ENABLED \? "" : `[\s\S]*?`;\n)/,
        `$1${nativeOnlyHideCss}\n`
      );
    } else {
      out = out.replace(
        /const NATIVE_ONLY_HIDE_CSS = `[\s\S]*?`;/,
        nativeOnlyHideCss
      );
    }
  }
  if (!out.includes("${WORKSHOP_HIDE_CSS}")) {
    out = out.replace(
      /(aside\.aim-game-credit,\s*details\.contact-credit\s*\{\s*display:\s*none\s*!important;\s*\}\n)(`;)/,
      "$1${WORKSHOP_HIDE_CSS}$2"
    );
  }
  if (!out.includes("${NATIVE_ONLY_HIDE_CSS}")) {
    out = out.replace(
      "(${WORKSHOP_HIDE_CSS})(`;)",
      "$1${NATIVE_ONLY_HIDE_CSS}$2"
    );
    out = out.replace(
      "${WORKSHOP_HIDE_CSS}`",
      "${WORKSHOP_HIDE_CSS}${NATIVE_ONLY_HIDE_CSS}`"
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
  // Strip unused upstream engine/skin-updater hooks (not shipped in Vaim standalone build).
  out = out
    .replace(/^const NATIVE_VIDEO_SETTING_JS = [^\n]*\n/m, "")
    .replace(/^const AUTO_EQUIP_SETTING_JS = [^\n]*\n/m, "")
    .replace(/^const NATIVE_ROUND_UI_JS = [^\n]*\n/m, "")
    .replace(/^const SKIP_DEATH_SETTING_JS = [^\n]*\n/m, "")
    .replace(/^let customSkinCatalog;\n/m, "")
    .replace(/^  \["NATIVE ROUND", NATIVE_ROUND_UI_JS\],\n/m, "")
    .replace(/^  \["NATIVE VIDEO SETTING", NATIVE_VIDEO_SETTING_JS\],\n/m, "")
    .replace(/^  \["AUTO EQUIP SETTING", AUTO_EQUIP_SETTING_JS\],\n/m, "")
    .replace(/^  \["SKIP DEATH SETTING", SKIP_DEATH_SETTING_JS\],\n/m, "")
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
  // Standalone build: fetch exact Studio source copy from Vaim Workshop backend when available.
  out = out.replace(
    /\/\/ The engine reads the published scene back into a Studio drill \(aimval-engine\.exe --studio-import\)\.\nasync function rebuildStudioDrill\(published, doc, target\) \{[\s\S]*?\n\}\n/,
    [
      "// WebGL2 standalone: fetch exact Studio source copy from Vaim Workshop backend when available.",
      "async function rebuildStudioDrill(_published, _doc, target) {",
      "  if (!WORKSHOP_API_BASE) return null;",
      "  try {",
      "    const res = await workshopRequest(`/v1/scenes/${target}/source`);",
      "    const drill = res?.data?.drill;",
      "    if (!drill || !Array.isArray(drill.items)) return null;",
      "    const copy = { ...drill };",
      "    delete copy.code; delete copy.shareCode; delete copy.createTime;",
      "    return copy;",
      "  } catch {",
      "    return null;",
      "  }",
      "}",
      "",
    ].join("\n")
  );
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
  if (!out.includes('localStorage.getItem("al-hall-theme-v1")')) {
    out = out.replace(
      /(const LANG_HEAD = `[^`]*?if \(\$\{JSON\.stringify\(LANG_CODES\)\}\.includes\(saved\)\) c = saved;)( } catch \{\})/,
      '$1 if (localStorage.getItem("al-hall-theme-v1") === "light") localStorage.setItem("al-hall-theme-v1", "dark");$2'
    );
  }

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
    .replace(/const teaserHtml\s*=\s*\(\)\s*=>\s*`[\s\S]*?`;/, 'const teaserHtml = () => "";')
    .replace(
      /\$\{r\?\.run && r\.rank <= 10 \? `<button type="button" class="es-lba-watch" data-watch=/,
      '${window.__aimDesktop?.native && r?.run && r.rank <= 10 ? `<button type="button" class="es-lba-watch" data-watch='
    );
  return replaceBrandTokens(out);
}

function transformMovementHudJs(unix) {
  return unix.replace(
    /const MOVE_HUD_ENABLED = false;/,
    "const MOVE_HUD_ENABLED = true;"
  );
}

function transformCollectionJs(unix) {
  let out = unix;
  for (const id of ["prelude-vandal-green", "prelude-vandal-white", "prelude-vandal-blue"]) {
    out = out.replace(new RegExp(`\\n      \\{ id: "${id}",[^\\n]*\\},`), "");
  }
  return out;
}

function transformThreadedGameBridgeMjs(unix) {
  let out = replaceAllBrandTokens(unix);
  out = out.replace(
    "loadScene(doc){lastScene=doc;prepared=false;refreshPreferences();notify('loadScene',[doc,openingLoadout()])}",
    "loadScene(doc){const sanitized=doc&&typeof doc==='object'?JSON.parse(JSON.stringify(doc)):doc;let locked=null;if(sanitized?.rules){if(typeof sanitized.rules.lockAgent==='string'&&sanitized.rules.lockAgent){locked=sanitized.rules.lockAgent==='cypher'?'jett':sanitized.rules.lockAgent;sanitized.rules.lockAgent=locked;if(!sanitized.rules.playerAgent)sanitized.rules.playerAgent=locked;}if(sanitized.rules.playerAgent==='cypher')sanitized.rules.playerAgent='jett';}globalThis.__aimDrillLock=locked?{agent:locked}:null;for(const k of ['smokes','utilities']){if(Array.isArray(sanitized?.[k]))for(const s of sanitized[k])if(s&&s.agent==='cypher')s.agent='omen';}lastScene=sanitized;prepared=false;refreshPreferences();notify('loadScene',[sanitized,openingLoadout()])}"
  );
  if (!out.includes("globalThis.__aimDrillLock=null;if(window.__aimDrillPreparation===preparation)")) {
    out = out.replace(
      "if(window.__aimDrillPreparation===preparation)",
      "globalThis.__aimDrillLock=null;if(window.__aimDrillPreparation===preparation)"
    );
  }
  return out;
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

function transformAgentPickerJs(unix) {
  let out = replaceBrandTokens(unix);
  // Cypher's playable kit is unsupported in the WebGL2 renderer; gate out.
  out = out.replace(
    /\n    \/\/ Cypher:[^\n]*\n    \{ id: "cypher",[\s\S]*?\},(?=\n  \];)/,
    ""
  );
  out = out.replace(
    / \|\| v === "cypher"/g,
    ""
  );
  out = out.replace(
    /\n    else if \(code === "Digit7" \|\| code === "Numpad7"\) pick\(AGENTS\[6\]\.id\);/,
    ""
  );
  out = out.replace(
    /, "Digit7"/g,
    ""
  );
  out = out.replace(
    /, "Numpad7"/g,
    ""
  );
  out = out.replace(
    /const kbCss = hideRules \+ ` \{ display: none !important; \}/,
    'const kbCss = "[data-kb-group=\\"cypher\\"], " + hideRules + ` { display: none !important; }'
  );
  return out;
}

function transformNeonKitMjs(unix) {
  return unix
    .replace(/ \|\| option === 'cypher'/g, "")
    .replace(/ \|\| v === 'cypher'/g, "");
}

function transformStudioDrillJs(unix) {
  let out = unix
    .replace(
      /(export const LOCK_AGENTS = \[[^\]]*?),\s*"cypher"(\];)/,
      "$1$2"
    )
    .replace(
      'export const SMOKE_AGENTS = [["omen", "Omen"], ["cypher", "Cypher"]];',
      'export const SMOKE_AGENTS = [["omen", "Omen"]];'
    )
    .replace(
      /const trackDamage = noGun && Number\.isFinite\(round\.trackDamage\) && round\.trackDamage > 0 \? Math\.min\(1000, Math\.round\(round\.trackDamage\)\) : 0;/,
      "const trackDamage = 0; // WebGL2 pure tracking does not apply trackDamage"
    );
  if (!out.includes("doc.rules.playerAgent = round.lockAgent;")) {
    out = out.replace(
      "  if (LOCK_AGENTS.includes(round.lockAgent)) doc.rules.lockAgent = round.lockAgent;\n",
      "  if (LOCK_AGENTS.includes(round.lockAgent)) doc.rules.lockAgent = round.lockAgent;\n  if (LOCK_AGENTS.includes(round.lockAgent)) doc.rules.playerAgent = round.lockAgent;\n"
    );
  }
  return out;
}

function transformStudioJs(unix) {
  let out = replaceAllBrandTokens(unix);
  if (!/^\s*bait:\s*'/m.test(out)) {
    out = out.replace(
      /(  peek: '<path[^>]*\/><circle[^>]*\/><path[^>]*\/>',)\n/,
      `$1\n  bait: '<circle cx="8" cy="6" r="2.2"/><path d="M8 8.2v6M8 14.2l-2 5.5M8 14.2l2 5.5M5.5 10.5h5"/><circle cx="17" cy="11" r="3" stroke-dasharray="2 1.5"/><path d="M17 6v2M17 14v2M12 11h2M20 11h2"/>',\n`
    );
  }
  // Gate out Baiter (crosshairTrigger) from creation menus while keeping MOVES.bait readable for legacy drills.
  out = out
    .replace(
      'Object.entries(MOVES).map(([move, m]) => tool("bot", move, move, "ic-bot", m.short, m.tip)),',
      'Object.entries(MOVES).filter(([move]) => move !== "bait").map(([move, m]) => tool("bot", move, move, "ic-bot", m.short, m.tip)),'
    )
    .replace(
      'field("What it does", seg(Object.entries(MOVES).map(([k, v]) => [k, v.short, v.label]), botKind(b), (v) => changeMove(b, v)))),',
      'field("What it does", seg(Object.entries(MOVES).filter(([k]) => k !== "bait").map(([k, v]) => [k, v.short, v.label]), botKind(b), (v) => changeMove(b, v)))),'
    )
    .replace(
      '  for (const [move, m] of Object.entries(MOVES)) {',
      '  for (const [move, m] of Object.entries(MOVES).filter(([k]) => k !== "bait")) {'
    )
    .replace(
      '    const groups = Object.entries(MOVES).map(([move, m]) => {',
      '    const groups = Object.entries(MOVES).filter(([k]) => k !== "bait").map(([move, m]) => {'
    )
    .replace(
      '...(b.bait ? [] : [["crosshair", "When I aim at a bot"]])',
      '/* crosshairTrigger omitted */'
    )
    .replace(
      /      r\.goal === "track" && r\.noGun === true \? field\("Damage", slider\(0, 1000, 25, r\.trackDamage \|\| 0, \(v\) => \(v \? `\$\{v\} HP\/s` : "Off"\), \(dd, v\) => \(dd\.round\.trackDamage = v\)\),\n        \(r\.trackDamage \|\| 0\) > 0 \? `Bots lose \$\{r\.trackDamage\} HP every second you hold on them\$\{r\.headZones === true \? " \(head: double\)" : ""\}, then die and come back\. 150 HP bot = \$\{\(150 \/ r\.trackDamage\)\.toFixed\(1\)\} s\.` : "Off: bots can't die, you only score time on target\."\) : null,/,
      "      null, /* trackDamage omitted */"
    );
  return out;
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
  out = out.replace(/\n  --aim-local-footer: "Vaim · Luyện tập cục bộ" !important;/g, "");
  out = out.replace(
    /(:root,\s*html\[data-aim-local\]\s*\{\s*--aim-local-footer:\s*)"[^"]*"(\s*!important;\s*\})/,
    `$1"${VAIM.footerText}"$2`
  );
  if (!out.includes('html[data-aim-local][data-aim-lang="vi"]')) {
    out = out.replace(
      /(:root,\s*html\[data-aim-local\]\s*\{\s*--aim-local-footer:\s*"[^"]*"\s*!important;\s*\})/,
      `$1\nhtml[data-aim-local][data-aim-lang="vi"] { --aim-local-footer: "Vaim · Luyện tập cục bộ" !important; }`
    );
  }
  if (!out.includes("force-dark-settings-v1")) {
    const forceDarkBlock = [
      "/* force-dark-settings-v1: neutralize base HallView.css .hall-light Settings toggle overrides */",
      "html[data-aim-local]:not(#es) body :is(.hall-root, .hall-portal).hall-light :is(.st-view, .st-rows) {",
      "  --st-line: rgb(255 255 255 / 8%) !important;",
      "  --st-line-2: rgb(255 255 255 / 13%) !important;",
      "  --st-well: rgb(0 0 0 / 26%) !important;",
      "  --st-good: #3fbf8a !important;",
      "}",
      "html[data-aim-local]:not(#es) body :is(.hall-root, .hall-portal).hall-light .st-rows .hall-switch:not(.is-on) .hall-switch-track {",
      "  background: var(--st-line-2) !important;",
      "}",
      "html[data-aim-local]:not(#es) body :is(.hall-root, .hall-portal).hall-light .st-rows .hall-switch:not(.is-on) .hall-switch-track i {",
      "  background: #d9dde1 !important;",
      "}",
      "html[data-aim-local]:not(#es) body :is(.hall-root, .hall-portal).hall-light :is(.st-seg button.is-active, .st-rows .hall-choice-options button.is-active, .st-rows .hall-crosshair-tabs button.is-active) {",
      "  color: var(--h-text) !important;",
      "  background: color-mix(in srgb, var(--h-accent) 20%, transparent) !important;",
      "  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--h-accent) 62%, transparent) !important;",
      "}",
    ].join("\n");
    out = out.replace(
      "  --al-studio-go: var(--es-red);\n}",
      `  --al-studio-go: var(--es-red);\n}\n${forceDarkBlock}`
    );
  }
  out = out.replace(
    [
      '.es-shotgraph-seg { display: flex; flex: none; }',
      '.es-shotgraph-seg button { height: 34px; padding: 0 12px; border: 1px solid #272d39; background: #171b23; color: #d6d9df; font: 700 13px "Bahnschrift", "Segoe UI", sans-serif; font-stretch: 75%; text-transform: uppercase; cursor: pointer; }',
      '.es-shotgraph-seg button + button { border-left: none; }',
      '.es-shotgraph-seg button:hover { color: #fff; background: #1e232d; }',
      '.es-shotgraph-seg button.is-on { background: #ff4655; border-color: #ff4655; color: #fff; }',
    ].join("\n"),
    [
      '.es-shotgraph-seg { display: flex; flex: none; gap: 2px; padding: 3px; background: var(--st-well, rgb(0 0 0 / 26%)); box-shadow: inset 0 0 0 1px var(--st-line, rgb(255 255 255 / 8%)); }',
      '.es-shotgraph-seg button { min-width: 50px; height: 30px; padding: 0 11px; border: 0; background: transparent; color: var(--h-text-muted, #9aa1ae); font: 700 12.5px var(--es-head, "Segoe UI", sans-serif); white-space: nowrap; cursor: pointer; transition: color .15s, background .15s; }',
      '.es-shotgraph-seg button:hover { color: var(--h-text, #f4f5f7); }',
      '.es-shotgraph-seg button.is-on { color: var(--h-text, #f4f5f7); background: color-mix(in srgb, var(--h-accent, #ff4655) 20%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--h-accent, #ff4655) 62%, transparent); }',
    ].join("\n")
  );
  return out;
}

function transformI18nRuntime(unix) {
  let out = unix;
  if (!out.includes('"Tiếng Việt"')) {
    out = out.replace(/(const PROTECT\s*=\s*new Set\(\[)/, '$1"Tiếng Việt", ');
  }
  out = out.replace(
    /\/\[぀-ヿ㐀-鿿가-힯\\p\{Script=Cyrillic\}\]\/u\.test\(part\)/,
    '/[぀-ヿ㐀-鿿가-힯\\p{Script=Cyrillic}àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/iu.test(part)'
  );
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
  // Strip unused upstream skin/native IPC bridges from renderer contextBridge.
  out = out
    .replace(/\n  skins:\s*\{\n[\s\S]*?\n  \},(?=\n  \/\/ From release 1\.3\.0:)/, "")
    .replace(/\n  \/\/ native-round-v1[^\n]*\n  native:\s*\{\n[\s\S]*?\n  \},(?=\n  \/\/ exit-button-v1)/, "")
    .replace('setVsync: (on) => ipcRenderer.send("aim:shell:vsync", on === true),', "setVsync: () => {},");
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

function transformBuddyPreviewMjs(unix) {
  if (unix.includes("function binStem(stem)")) return unix;
  return unix.replace(
    [
      "function loadWeapon(stem) {",
      "  return Promise.all([",
      "    fetch(base + stem + '.json').then(r => (r.ok ? r.json() : Promise.reject(Error(stem + ' json ' + r.status)))),",
      "    fetch(base + stem + '.bin').then(r => (r.ok ? r.arrayBuffer() : Promise.reject(Error(stem + ' bin ' + r.status)))),",
      "  ]).then(([data, bin]) => ({ data, bin }));",
      "}",
    ].join("\n"),
    [
      "function binStem(stem) {",
      "  if (stem === 'holo-meridian-level-2') return 'holo-meridian';",
      "  if (stem === 'gaia-vandal-blue') return 'gaia-vandal-white';",
      "  if (stem === 'champions-vandal-mvp') return 'champions-vandal';",
      "  if (/^kuronami-vandal-/.test(stem)) return 'kuronami-vandal-white';",
      "  if (/^legion-vandal-v[123]$/.test(stem)) return 'legion-vandal';",
      "  if (/^mystbloom-phantom/.test(stem)) return 'mystbloom-phantom';",
      "  if (/^ayakashi-phantom/.test(stem)) return 'ayakashi-phantom';",
      "  return stem;",
      "}",
      "",
      "function loadWeapon(stem) {",
      "  return Promise.all([",
      "    fetch(base + stem + '.json').then(r => (r.ok ? r.json() : Promise.reject(Error(stem + ' json ' + r.status)))),",
      "    fetch(base + binStem(stem) + '.bin').then(r => (r.ok ? r.arrayBuffer() : Promise.reject(Error(stem + ' bin ' + r.status)))),",
      "  ]).then(([data, bin]) => ({ data, bin }));",
      "}",
    ].join("\n")
  );
}

updateTextFile("app/package.json", transformPackageJson);
updateTextFile("app/main.js", transformMainJs);
updateTextFile("app/preload.js", transformPreloadJs);
updateTextFile("app/backups.js", transformBackupsJs);
updateTextFile("app/lobby-bar.js", transformLobbyBarJs);
updateTextFile("app/leaderboards.js", transformLeaderboardsJs);
updateTextFile("app/discord-status.js", transformDiscordStatusJs);
updateTextFile("app/discord-status-setting.js", replaceBrandTokens);
updateTextFile("app/video-settings.js", transformVideoSettingsJs);
updateTextFile("app/site/aim-viewmodel/buddy-preview.mjs", transformBuddyPreviewMjs);
updateTextFile("app/collection.js", transformCollectionJs);
updateTextFile("app/movement-hud.js", transformMovementHudJs);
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
updateTextFile("app/agent-picker.js", transformAgentPickerJs);
updateTextFile("app/studio/index.html", (u) =>
  replaceBrandTokens(u.replace(/<title>[^<]*<\/title>/i, `<title>${VAIM.name} Studio</title>`))
);
updateTextFile("app/studio/drill.js", transformStudioDrillJs);
updateTextFile("app/studio/studio.js", transformStudioJs);
updateTextFile("app/i18n/runtime.js", transformI18nRuntime);

for (const langFile of ["app/i18n/ko.json", "app/i18n/ja.json", "app/i18n/zh.json"]) {
  updateTextFile(langFile, transformI18nJson);
}

for (const rel of [
  "app/site/local/threaded-game-bridge.mjs",
  "app/site/local/native-game-bridge.mjs",
  "app/site/local/neon-kit.mjs",
  "app/site/local/potato.mjs",
  "app/site/aim-ui/scenario-loading.mjs",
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
    : rel.endsWith("neon-kit.mjs")
      ? transformNeonKitMjs
      : rel.endsWith("threaded-game-bridge.mjs")
        ? transformThreadedGameBridgeMjs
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
