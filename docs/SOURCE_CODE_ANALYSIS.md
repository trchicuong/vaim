# Tài Liệu Kiến Trúc và Phân Tích Kỹ Thuật Mã Nguồn Vaim

- **Phiên bản baseline:** Vaim `v1.2.1`
- **Repository mục tiêu:** `trchicuong/vaim` (`AppId`: `vn.trchicuong.vaim`)
- **Nguồn gốc kỹ thuật:** Kế thừa và phát triển từ mã nguồn mở [unkwsr/open-aim](https://github.com/unkwsr/open-aim) (MIT License) cùng nền tảng web lõi và ý tưởng ban đầu từ [ishoutu.cn/aim](https://ishoutu.cn/aim).
- **Mục đích:** Tài liệu đặc tả kiến trúc kỹ thuật chuẩn dành cho lập trình viên bảo trì, kiểm thử, sửa lỗi và phát triển mở rộng hệ thống Vaim (Desktop Offline, Web Static và Community Workshop).

---

## Mục Lục

1. [Tổng Quan Hệ Thống và Kiến Trúc Tổng Thể](#1-tổng-quan-hệ-thống-và-kiến-trúc-tổng-thể)
2. [Lớp Electron Main Process, Boot Sequence và Local HTTP Server](#2-lớp-electron-main-process-boot-sequence-và-local-http-server)
3. [Game Engine, Runtime Đa Luồng và Asset Pipeline](#3-game-engine-runtime-đa-luồng-và-asset-pipeline)
4. [Lớp Injected Renderer UI, Branding và Hệ Thống Theme](#4-lớp-injected-renderer-ui-branding-và-hệ-thống-theme)
5. [Hệ Thống Studio và Đặc Tả Schema Scenario v2](#5-hệ-thống-studio-và-đặc-tả-schema-scenario-v2)
6. [Hệ Thống Đa Ngôn Ngữ và Quy Tắc Phát Triển I18N](#6-hệ-thống-đa-ngôn-ngữ-và-quy-tắc-phát-triển-i18n)
7. [Chính Sách Mạng, Feature Flag Workshop và Đặc Tả API Backend](#7-chính-sách-mạng-feature-flag-workshop-và-đặc-tả-api-backend)
8. [Kiến Trúc Mở Rộng Sang Web Static](#8-kiến-trúc-mở-rộng-sang-web-static)
9. [Quy Trình Phát Triển, Kiểm Thử và Đóng Gói](#9-quy-trình-phát-triển-kiểm-thử-và-đóng-ói)
10. [Rủi Ro Kỹ Thuật, Bảo Mật và Phạm Vi Bản Quyền](#10-rủi-ro-kỹ-thuật-bảo-mật-và-phạm-vi-bản-quyền)

---

## 1. Tổng Quan Hệ Thống và Kiến Trúc Tổng Thể

### 1.1. Mô Hình Kiến Trúc

Vaim được xây dựng theo kiến trúc **Desktop Wrapper kết hợp Local HTTP Overlay Server, Dedicated Web Worker Engine và Standalone Studio**, gồm 4 lớp tách biệt:

- **Lớp Web Game Nền (`base/`):** Bộ web app nền (Vue 3, Pinia, Vue Router, Element Plus, Three.js WebGL2) đóng vai trò fallback tĩnh cho HTML entry, cấu trúc trang sảnh và các tài nguyên gốc không bị ghi đè.
- **Lớp Nâng Cấp Engine và Assets (`app/site/`):** Ghi đè trực tiếp lên `base/` theo cùng URL path. Chứa 12 bản đồ 3D VALORANT, 3 đấu trường Aim Rush/Reflex, mô hình vũ khí và viewmodel tay/skin, hệ thống animation ADS (`aim-ads/`), occlusion/PVS, worker đa luồng (`app/site/local/`) và các bundle đã vá sẵn.
- **Lớp Electron Shell và UI Injection (`app/`):** Khởi tạo máy chủ HTTP cục bộ trên `127.0.0.1`, áp cơ chế phân giải file overlay (`app/site/` trước, `base/` sau), giả lập các endpoint cục bộ (`/api/local/*`, `/prod-api/*`), kiểm soát tường lửa mạng và tiêm CSS/JS vào trang renderer để cung cấp Theme Esports, Match Lobby, Playlists, Đa ngôn ngữ, Collection, Target Workshop, Rank Bot, Nhập cài đặt VALORANT, Sao lưu và Auto-Updater (hỗ trợ cả Delta Patch).
- **Lớp Studio (`app/studio/`):** Trình dựng bài tập độc lập phục vụ tại `/studio/` (viết thuần DOM và Three.js, không dùng Vue), biên dịch cấu hình bài tập thành JSON chuẩn `schemaVersion: 2` để chạy thử trong game hoặc lưu cục bộ, kèm trình xem Standing Hitboxes 3D và bộ dựng ảnh bìa 3D.

```mermaid
flowchart TD
    Boot["Khoi dong Electron: worker-test-main.cjs (Packaged) / main.js (Dev)"] --> PatchFS["Hot-patch fs.readFileSync 7 file game (worker-test-main.cjs)"]
    Boot --> Backup["backups.onStartup() + Request Single-Instance Lock"]
    Boot --> Server["Local HTTP Server 127.0.0.1:8000 (Dev: 8137)"]
    Server --> Overlay["Static Overlay: app/site/ -> fallback base/ + site_meta.json"]
    Server --> LocalAPI["Local API: /prod-api/..., /api/local/..., training-set.json"]
    Server --> WorkshopGate["Workshop Proxy (tuy chon qua workshopApiOnline/discordClientId hoac AIM_COMMUNITY_WORKSHOP)"]
    Boot --> Window["BrowserWindow -> http://localhost:PORT/aim"]
    Window --> Inject["Inject CSS (theme-esports, match-lobby, playlist, ui, offline...) + JS Batch (UI_SCRIPTS)"]
    Inject --> MainThread["Main Thread: Vue 3 Lobby + Match Lobby + Playlists + Web Audio + Raw Mouse (SharedArrayBuffer)"]
    MainThread <-->|"OffscreenCanvas + postMessage + Atomics Ring"| Worker["Dedicated Web Worker: worker-game-entry.mjs (128-tick Sim + WebGL2 Render)"]
    Window --> Studio["Studio (/studio/): 2D Canvas + 3D Three.js + Detailed Map + Hitboxes -> drill.js compile()"]
```

### 1.2. Cấu Trúc Thư Mục Thực Tế

| Đường dẫn        | Số lượng / Quy mô                                                 | Vai trò kỹ thuật                                                                                                                                                                                           |
| ---------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app/`           | Shell & injected scripts                                          | Electron main/preload, server HTTP cục bộ, updater & delta patcher (`update-release-source.cjs`), backups, VALORANT import, Audio Mix, Gun Buddies (`buddy-collection.js`), Leaderboards (`leaderboards.js`), Movement HUD & Map Color Grade (`movement-hud.*`), Discord Rich Presence tùy chọn (`discord-status.*`), toàn bộ injected JS/CSS, drill tweaks/plans và `training-set.json`. |
| `app/build/`     | 3 file (`icon.ico`, `icon.png`, `installer.nsh`)                  | Icon ứng dụng đa kích thước và script tùy biến NSIS Uninstaller.                                                                                                                                                                                                                                                                                                                      |
| `app/i18n/`      | 6 file (`runtime.js`, `css-content.cjs`, `vi/ko/ja/zh.json`)      | Bộ dịch DOM/CSS/Canvas runtime (`css-content.cjs` tách chuỗi CSS `content: "..."`) và 4 gói từ điển đa ngôn ngữ.                                                                                                                                                                                                                                                                      |
| `app/site/`      | Lớp asset & engine chính                                          | Lớp overlay game: `aim-maps/`, `aim-viewmodel/` (gồm Gun Buddies 3D `gun-buddy*.mjs/json/bin/png`), `aim-ads/`, `aim-audio/`, `aim-occlusion/`, `aim-ui/`, `media/` (`loudness-trims.json`, `default-vandal/`), `local/` (gồm engine Worker WebGL2 và fallback `toWeb()` tại `native-game-bridge.mjs`), `next/`, `_assets/`, favicons và manifest. |
| `app/studio/`    | 21 file mã nguồn + `icons/` + `vendor/`                           | Trình tạo bài tập Studio (2D, 3D, Detailed, `boxyards.js`, `card-picture.js`, `hitbox-preview.*`, `drill.js` compiler, Three.js MIT vendor và 2 script test).                                                                                                                                                                                                                         |
| `base/`          | Lớp nền web game                                                  | Giao diện web nền (`aim/__self__`, `aim/studio`, `_assets/r20261021-1/`, `aim-agents/`, `aim-weapons/`, `aim-maps/`, `next/`).                                                                                                                                                                                                                                                        |
| `scenarios/`     | 119 file JSON                                                     | Các kịch bản luyện tập tích hợp sẵn; được biên dịch thành `app/training-set.json`.                                                                                                                                                                                                                                                                                                    |
| `scripts/`       | 9 file                                                            | `build-scenarios.mjs`, `build-update-pack.mjs`, bộ sync/overlay/verify (`sync-upstream.mjs`, `apply-vaim-overlay.mjs`, `verify-vaim.mjs`, `upstream-sync.*`) và unit test (`test-release-updates.cjs`, `test-valorant-import.cjs`).                                                                                                                                                  |
| `docs/`          | 2 file + `images/` (11 ảnh)                                       | Tài liệu kỹ thuật hệ thống ([SOURCE_CODE_ANALYSIS.md](SOURCE_CODE_ANALYSIS.md)), quy trình đồng bộ ([UPSTREAM_SYNC.md](UPSTREAM_SYNC.md)) và bộ ảnh minh họa cho `README.md`.                                                                                                                                                                                                         |
| `site_meta.json` | 4.400 dòng                                                        | Bảng ánh xạ MIME và header mặc định (`cross-origin-resource-policy: same-origin`) cho các route của web game.                                                                                              |

---

## 2. Lớp Electron Main Process, Boot Sequence và Local HTTP Server

### 2.1. Khác Biệt Entry Point Giữa Dev và Bản Packaged

`app/package.json` cấu hình hai điểm khởi chạy khác nhau cho hai môi trường:

- **Chế độ Development (`npm start`):** Chạy `app/main.js` (`"main": "main.js"`). Dữ liệu người dùng cô lập vào `test-data/Vaim` trên cổng `8137`.
- **Chế độ Đóng gói Release (`npm run build`):** `build.extraMetadata.main` (`app/package.json:26-28`) ghi đè entry point thành **`app/worker-test-main.cjs`**.

`app/worker-test-main.cjs` thực hiện các bước sau trước khi biên dịch và chạy `app/main.js` qua `Module._compile`:

1. **Bọc `fs.readFileSync` để vá nóng trên RAM (kèm `assert.equal` nghiêm ngặt) trên 7 file runtime (`worker-test-main.cjs`):**
   - `BiMsX6Xn.js` (cả hai thư mục `next/js/` và `_assets/r20261021-1/next/js/`): Móc `lU` vào `globalThis.__aimPrepareMapSections(t)` trên worker thread, chuyển mặc định Low-latency sang tắt (`mA=2 -> 3`, `lowLatency:!1`), và export `q_ as __aimApplyEnemyOutline`.
   - `Dc2Dm9E6.js` (cả hai bản sao): Bổ sung prop `warn` cho component `HallSwitch` để giữ khớp chuỗi neo `assert.equal` (các dòng cài đặt Low-latency và Shadows cũ đã được gỡ bỏ ở `video-rows-v1`).
   - `OkAdunfX.js` (cả hai bản sao): Tiêm `import {createThreadedGame}` từ `/local/threaded-game-bridge.mjs`, chuyển `Jy` qua worker bridge khi ở main thread, chuyển hàm mua súng `buy()` thành `async/await`, export `__workerCreateGame` / `__workerGameAudio`, và nối `__aimWorkerScheduler` / `__aimWorkerScene`.
   - `app/site/local/threaded-game-bridge.mjs` (chỉ áp dụng khi `app.isPackaged === true`): Ẩn badge debug `"WORKER TEST..."` (`display: 'none'`) và vô hiệu hóa phím tắt chẩn đoán `F8` / `F9`.
   - `app/site/local/recording-clock.mjs` (chỉ áp dụng khi `app.isPackaged === true`): Gỡ bỏ `installRecordingKeys()` (phím slow-mo debug).
   - `app/site/aim-audio/arcane-sheriff.mjs`: Bọc toàn bộ module bằng `if(!globalThis.__aimWorkerThread)` để không khởi tạo Web Audio trong Worker.
   - `app/site/aim-ui/scenario-loading.mjs`: Chuyển hướng `runScenarioLoading` sang `globalThis.__aimWorkerRunLoading` trong Worker.
2. **Bật `SharedArrayBuffer` không cần header COOP/COEP:** Gọi `app.commandLine.appendSwitch('enable-features', 'SharedArrayBuffer')`.
3. **Thay thế dòng cấu hình trong `app/main.js`:** Tìm chính xác hai dòng `process.env.AIM_PROFILE = path.join(TEST_ROOT, "test-data");` và `process.env.AIM_PORT = "8137";` khi chạy với profile riêng của Worker Test (`!PACKAGED`), còn bản `PACKAGED` xóa `AIM_WORKER_PROBE` / `AIM_NATIVE_RENDER` và giữ nguyên profile thật.

### 2.2. Trình Tự Khởi Động (`app/main.js`)

`app/main.js` thực hiện chuỗi khởi tạo tuần tự:

1. **Thiết lập `userData` và `PORT`:**
   - Unpackaged: `AIM_PROFILE = <repo>/test-data`, `userData = <repo>/test-data/Vaim`, `PORT = 8137`.
   - Packaged: `userData = %APPDATA%\Vaim`, `PORT = 8000`. Hàm `pickPort()` ưu tiên tham số dòng lệnh `--port=<1024..65535>`, kế đến biến môi trường `AIM_PORT`, rồi mặc định `8000`.
2. **Nạp sẵn tài nguyên vào RAM:** Đọc đồng bộ `HIDE_CSS`, `WORKSHOP_HIDE_CSS`, `UI_CSS`, `THEME_CSS` (gộp `theme-esports.css`, `match-lobby.css`, `playlist.css`, `workshop-layout.css`, `movement-hud.css`), `OFFLINE_CSS`, danh sách script trong `UI_SCRIPTS`, từ điển `i18n`, `training-set.json`, `drill-names.json`, `enemy-ranks.json`, `drill-tweaks.json` và `aim-rush-room.json`.
3. **Khóa đơn tiến trình:** `app.requestSingleInstanceLock()` đảm bảo chỉ có 1 cửa sổ Vaim chạy; lần mở thứ hai kích hoạt `second-instance` để khôi phục và focus cửa sổ hiện tại.
4. **Cấu hình GPU và Chromium Switches:** Đọc `<userData>/shell-settings.json` (`{ vsync: false }`). Khi tắt VSync, bật `disable-gpu-vsync`, `force_high_performance_gpu`, vô hiệu `renderer-backgrounding` / `background-timer-throttling`, đặt cache GPU 256 MB / program cache 128 MB, và `force-prefers-no-reduced-motion`.
5. **Đăng ký IPC và Lifecycle:**
   - Trong `app.whenReady()`: Chạy `backups.onStartup()` trước khi Chromium mở LevelDB/IndexedDB, tắt menu (`Menu.setApplicationMenu(null)`), bật bộ lọc `onBeforeRequest`, kiểm tra thư mục `base/`, bật HTTP server trên `127.0.0.1:${PORT}`, mở `BrowserWindow` (`show: false`, khởi động toàn màn hình + khôi phục focus/fullscreen sau Alt+Tab, `preload.js`) và khởi tạo auto-updater (`release-updates.js`).
   - Trên sự kiện `dom-ready`: Trang `/studio/` chỉ tiêm `STARTUP_SCREEN_RUN`; trang game tiêm đồng thời 6 stylesheet + `STARTUP_SCREEN_RUN` trước khi gọi `win.show()` (fallback 3000ms ở `ready-to-show`), rồi thực thi `UI_SCRIPT_BATCH`.
   - **Cơ chế Fullscreen với phím `Esc`:** `preload.js` ghi đè `Element.prototype.requestFullscreen` để gọi IPC `aim:fullscreen` (`win.setFullScreen(true)`), nhờ đó phím `Esc` khi đang tập chỉ mở menu tạm dừng thay vì thoát toàn màn hình như HTML5 Fullscreen. `F11` bật/tắt fullscreen; `F12` bật DevTools (chỉ ở chế độ `!app.isPackaged`).

### 2.3. Kiến Trúc Local HTTP Server (`app/main.js`)

Server `http.createServer(handle)` chỉ chấp nhận phương thức `GET`, `HEAD` và endpoint `POST` hợp lệ (`/prod-api/api/v1/val/aimlab/pw/items/lookup`, cùng các endpoint ghi dữ liệu test chỉ mở khi `!app.isPackaged`).

- **Kiểm tra Host:** Chỉ chấp nhận `Host` là `localhost:${PORT}` hoặc `127.0.0.1:${PORT}`, ngăn chặn DNS Rebinding (trả `403`).
- **Kiểm tra đường dẫn `safeJoin()`:** Loại bỏ null byte `\0`, chuẩn hóa cả `/` và `\`, lọc phân đoạn `.` / `..` / phân đoạn chứa `:`, và xác minh đường dẫn đích nằm hoàn toàn trong thư mục gốc.
- **Đóng sạch trước khi cập nhật:** Hàm `closeHttpServer()` đóng socket keep-alive và HTTP server cục bộ trước khi khởi chạy bộ cài NSIS (kèm fallback `app.exit(0)`), tránh lỗi khóa tệp khi cài đè.
- **Thứ tự xử lý các route chính:**
  1. `POST /prod-api/api/v1/val/aimlab/pw/items/lookup` → trả về thông tin card bài tập Workshop từ feed cục bộ (`communityFeed.OK`).
  2. `GET /api/local/workshop/oauth/callback` → xử lý callback đăng nhập Discord OAuth2 (chỉ hoạt động khi bật `COMMUNITY_WORKSHOP_ENABLED`).
  3. Stub offline cho `/prod-api/api/v1/public/val/aimlab/polls`, `/api/local/ranking*`, `/api/local/account`, và trả `200` rỗng cho 5 file account/telemetry thuộc `REMOVED_SCRIPTS` / `REMOVED_STYLES`.
  4. `/studio/*` → phục vụ từ `app/studio/`, tự chèn `LANG_HEAD` ngay sau thẻ `<head>` đối với file `.html`.
  5. `/api/local/drill-plan`, `/api/local/drill-3d` (`drill-plan.js`, `drill-3d.js`) → tạo sơ đồ vị trí bot 2D cho Match Lobby và cache ảnh bìa 3D.
  6. Community Workshop Catalog & Images (`/prod-api/api/v1/public/val/aimlab/pw/items*`, `/pw/covers/*`, `/api/local/workshop/avatar/*`) → khi `COMMUNITY_WORKSHOP_ENABLED === false`, trả danh sách rỗng hoặc `null` tức thì mà không gọi mạng ngoài.
  7. `/prod-api/api/v1/public/val/aimlab/workshop` → gộp danh sách theo thứ tự: `[Studio drills cá nhân] + [downloadedList()] + [base/ list] + [app/training-set.json]`, áp dụng đổi tên từ `drill-names.json` và lọc ẩn từ `lobby-hidden.json`.
  8. `/api/local/drill-rename`, `/api/local/enemy-rank`, `/api/local/aim-rush-room`, `/api/local/drill-tweaks` → đọc/ghi tên drill, bậc rank bot, số lượng bot Aim Rush và tùy chỉnh vòng đấu (`round length` / `headshots only` / `tracking speed`).
  9. `/prod-api/api/v1/public/val/aimlab/scenes/<code>` → tìm scene theo thứ tự: `studio-store` (bao gồm `reviewPreview` và `recording`) → `downloads()` → `trainingSet` → `base/` → online Workshop (nếu bật), rồi áp biến đổi qua `aimRushRoom`, `drillShuffle.shuffleScene()`, `enemyRank.sceneWithRank()` và `drillTweaks.apply()`.
  10. Patch động `SHOT_LOOP_FROM` → `SHOT_LOOP_TO` trên `/next/js/OkAdunfX.js` để cung cấp dữ liệu phát bắn cho `window.__aimShot`.
  11. `/_aim_lang/<code>.js` → xuất payload `window.__aimLangPack` ghép với `app/i18n/runtime.js`.
  12. **Overlay Static Resolver:** Ưu tiên đọc từ `app/site/` (`MODS`); nếu không có mới tra trong `base/` (`OUT`). Trang `/aim*` được chèn `LANG_HEAD` sau `<head>`; nếu truy cập bằng trình duyệt thường (User-Agent không chứa `Electron/`), áp thêm `themedForBrowser()`.

### 2.4. Giao Diện IPC (`app/preload.js` và Main Process)

`app/preload.js` expose `window.__aimDesktop` qua `contextBridge` và `window.aimDesktop` qua `webFrame.executeJavaScript`:

| Nhóm IPC Channel                                                                                                            | Hướng            | Chức năng chính                                                                                                                                       | Module xử lý                                                           |
| --------------------------------------------------------------------------------------------------------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `aim:fullscreen`, `aim:app:quit`, `aim:shell:{info,vsync,restart}`, `aim:display:{get,set}`                                  | Renderer -> Main | Bật fullscreen cửa sổ, đóng app, đọc màn hình (Hz)/trạng thái `workshopEnabled`, lưu VSync, đổi Display mode (`0/1/2`), relaunch app                 | `app/main.js`                                                          |
| `aim:discord:*`                                                                                                             | Song hướng       | Bật/tắt và cập nhật Discord Rich Presence (tắt mặc định trừ khi có `discordClientId` / `AIM_DISCORD_RPC_ID`)                                          | `app/discord-status.js`, `app/discord-status-setting.js`               |
| `aim:updates:{state,check,directory,install,cancel,releases}`                                                               | Song hướng       | Kiểm tra GitHub release, tải **Delta patch** (`Vaim-manifest.json` + `Vaim-pack-*.bin`) hoặc fallback trình cài đặt `Vaim-Setup.exe` kèm kiểm SHA-256 | `app/release-updates.js`, `app/patch-update.js`, `app/patch-apply.cjs` |
| `aim:valorant:{choose,vsync}`                                                                                               | Song hướng       | Chọn tối đa 3 file config VALORANT và đồng bộ VSync                                                                                                   | `app/valorant-import-ipc.js`                                           |
| `aim:backups:{list,create,restore,export,import,open}`                                                                      | Song hướng       | Quản lý bản sao lưu trong `%APPDATA%\Vaim-Backups`                                                                                                    | `app/backups.js`                                                       |
| `aim:studio:{list,get,save,remove,record,clearRecording,runs,saveRun,renameRun,removeRun,bots,saveBot,renameBot,removeBot}` | Song hướng       | CRUD drill Studio, phiên recording Copycat, thư viện Runs & Bots                                                                                      | `app/studio-store.js`                                                  |
| `aim:hitsound:{pick,read}`                                                                                                  | Song hướng       | Chọn và đọc file hit sound cá nhân (`.ogg/.mp3/.wav`, tối đa 1 MB)                                                                                    | `app/main.js`                                                          |
| `aim:workshop:*` & `aim:playlist:{share,get}`                                                                               | Song hướng       | Chỉ expose trong `window.__aimDesktop.workshop` khi `shellInfo.workshopEnabled === true`                                                              | `app/main.js`, `app/preload.js`                                        |
| `aim:frame-log`, `aim:preparation:error`, `aim:performance:{start,append,last,stop,profile,flush,flushed}`                  | Song hướng       | Ghi log frame chậm, lỗi chuẩn bị map, dữ liệu profiling `.f64` / `.cpuprofile`                                                                        | `app/main.js`, `preparation-error-log.cjs`, `performance-recorder.cjs` |

### 2.5. Lưu Trữ Dữ Liệu, Sao Lưu, Delta Updater và Nhập Cấu Hình VALORANT

- **Phân vùng lưu trữ và Port:** `localStorage` và `IndexedDB` của Chromium nằm trong `%APPDATA%\Vaim` gắn theo origin `http://localhost:${PORT}`. Các thư mục và tệp metadata trong `<userData>` gồm `shell-settings.json`, `workshop-session.json`, `drill-names.json`, `enemy-ranks.json`, `drill-tweaks.json`, `aim-rush-room.json`, `lobby-hidden.json`, `release-updates.json`, `studio-drills/`, `studio-runs/`, `studio-bots/`, `workshop-downloads/`, `drill-3d/`, `custom-sounds/`, `diagnostics/`.
- **Sao lưu (`app/backups.js`):** Tự động tạo backup mỗi lần khởi động (giữ tối đa `KEEP_LAUNCH = 10` bản) vào `%APPDATA%\Vaim-Backups`. `PROFILE_ENTRIES` hiện sao lưu gồm: `Local Storage`, `IndexedDB`, `WebStorage`, `my-scenarios`, `studio-drills`, `studio-runs`, `studio-bots`, `shell-settings.json`. Khôi phục dùng cờ `restore-pending.json` và hoán đổi thư mục ở lần khởi động tiếp theo trước khi Chromium mở DB.
- **Hệ thống cập nhật 3 lớp (`app/build/installer.nsh`, `app/release-updates.js`, `app/patch-update.js`, `app/patch-apply.cjs`, `app/update-release-source.cjs`):** Chỉ kích hoạt tự cài đặt trên bản Windows NSIS đã cài. Truy vấn `https://api.github.com/repos/trchicuong/vaim/releases/latest` sau khi khởi động 10 giây và lặp mỗi 6 giờ (`User-Agent: "Vaim"`). Lớp 1 (`installer.nsh`) gỡ `un.atomicRMDir` và thêm thử lại/dọn thư mục cài cũ; Lớp 2 (`release-updates.js`) đóng sạch HTTP server (`closeHttpServer()`) và cửa sổ trước khi khởi chạy bộ cài (kèm fallback `app.exit(0)`); Lớp 3 (`patch-update.js` + `patch-apply.cjs` + `recoverInterruptedPatch`) tải byte range các file khác SHA-256 từ `Vaim-manifest.json` + `Vaim-pack-*.bin` vào `.vaim-update/` và hoán đổi nguyên tử khi thoát game (có rollback và fallback về `Vaim-Setup.exe`).
- **VALORANT Settings Import (`app/valorant-import*.js`):** Parser thuần JS đọc tối đa 3 file (`<= 2 MB/file`) từ `%LOCALAPPDATA%\VALORANT\Saved\Config`: `RiotUserSettings.ini`, `GameUserSettings.ini` và `BackupKeybinds.json`. Hỗ trợ xem trước, backup và Hoàn tác qua `localStorage["aim-valorant-import-undo-v1"]`.

---

## 3. Game Engine, Runtime Đa Luồng và Asset Pipeline

### 3.1. Chuỗi Nạp Bundle và Bản Đồ Các Chunk

1. **HTML Entry (`base/aim/__self__`):** Tiêm `LANG_HEAD` ở đầu `<head>`, nạp các script phụ trợ (`dom-work.js`, `valorant-difficulty.js`, `page-security.js`...) và module bootstrap `/i18n/runtime.r20261021-1.mjs`.
2. **Bootstrap (`base/_assets/r20261021-1/i18n/en-runtime.mjs`):** Gắn `html[data-aim-local]`, override font Canvas 2D mặc định và khởi động chunk ứng dụng chính `/_assets/r20261021-1/next/js/index.uPZ7wDgX.js`.
3. **Lưu ý kỹ thuật về hai bản sao bundle song song:** Hệ thống duy trì song song `app/site/next/js/` và `app/site/_assets/r20261021-1/next/js/`. Mọi bản vá thủ công hoặc tự động trên các bundle chung **bắt buộc phải áp dụng đồng bộ lên cả hai bản sao**.

| Chunk (`app/site/next/js/` và `_assets/...`) | Chức năng cốt lõi                                                                                                                                                                                                  |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `index.uPZ7wDgX.js`                          | Vue 3 Core, Pinia, Vue Router, Element Plus, `VITE_APP_TITLE: "Vaim"`, mount `#app`.                                                                                                                               |
| `BiMsX6Xn.js`                                | Three.js WebGL2 renderer, thông số vũ khí/giật/hồi tâm, ADS levels, hiệu ứng Máu (Blood) & hit, aspect ratio, shader viền địch (`alHlColor`), map loader và frustum cache (kèm hỗ trợ **Map Color Grade** và **Gun Buddies 3D** qua `gun-buddy.mjs`). |
| `CnrSARj_.js` (+ `.models.bin`)              | Simulation loop 128-tick: vật lý di chuyển, va chạm (`pawn`/`projectile`/`airWall`), hitscan & wallbang, kỹ năng 6 đặc vụ chơi được, Killjoy Lockdown, 6 loại smoke, dây đu (ropes), Waves, hành vi Hunter/Mirror và replay.                                |
| `OkAdunfX.js`                                | Game Session Controller: kết nối simulation, 3D scene, Web Audio, HUD, warmup, timeline và tracer. Export `__workerCreateGame` và `__workerGameAudio`.                                                             |
| `DXHU7cEs.js`                                | First-Person Viewmodel & Skin Renderer cho tay đặc vụ và toàn bộ dòng skin vũ khí/cận chiến, gắn animation graph ADS.                                                                                              |
| `ChJ6FlD4.js`                                | Giao diện Sảnh chính (`TopNav`, `SensitivityField`, `DesktopMenu`, `NavRail`, `FavoritesView`, lịch và biểu đồ tiến độ).                                                                                           |
| `Dc2Dm9E6.js`                                | Store cài đặt (`Toggle crouch`, `Refill shield`, `Next bot through walls`, `Blood`, `Auto trades`...), audio synth, keybinds, minimap, chấm điểm Pre-aim, Buy Menu và nhãn desktop (`'Vaim desktop'`).             |
| `Hwnlm6zD.js`                                | HUD trong trận (`KillBannerHud`, `RawInputNotice`, `AirWallHint`, `RopeHint`, `BotOrderOverlay`, `AimAidsPanel`) và phát sự kiện `aim-local-result`.                                                               |
| `BLcEqh__.js`, `BPUvDycd.js`, `D_iGclxB.js`  | Offline Favorites/Rankings (`BLcEqh__`), Catalog helpers & tính sao (`BPUvDycd`), Validator Schema v2 & dựng hình học khối (`D_iGclxB`).                                                                           |
| `DylGn4iT.js`                                | Module export URL logo (`/icon-aim-192.png`).                                                                                                                                                                      |
| `De9yqluI.js` (trong `base/`)                | Cấu hình tiêu đề, mô tả, SEO/meta tags (`Vaim`, `https://vaim.invalid`) và thẻ icon/manifest HTML.                                                                                                                 |

### 3.2. Kiến Trúc Đa Luồng (`app/site/local/`)

Trong bản đóng gói (hoặc khi chạy qua `worker-test-main.cjs`), engine mô phỏng và WebGL2 render chạy hoàn toàn trên **Dedicated Web Worker** (`name: 'Vaim simulation and rendering'`):

- **Main Thread Bridge (`threaded-game-bridge.mjs`):** Chuyển quyền điều khiển `<canvas class="al-stage-canvas">` qua `transferControlToOffscreen()` tới `/local/worker-game-entry.mjs?v=timeline-1`. Main thread giữ trách nhiệm xử lý Web Audio (`__workerGameAudio`), đồng bộ hai chiều `localStorage` qua hook `Storage.prototype` và nhận state HUD ~60 Hz.
- **Worker DOM Shim (`worker-game-dom.mjs`, `worker-game-wire.mjs`):** Giả lập DOM tối giản, `Image`, `Storage`, `ResizeObserver` ngay trong Worker.
- **Raw Mouse Ring Buffer (`shared-mouse-v1`, `mouse-retime-v1`):** Lắng nghe `pointerrawupdate` sau `requestPointerLock({ unadjustedMovement: true })`. Khi có `SharedArrayBuffer`, Main thread ghi trực tiếp vào ring buffer 1024 slot bằng `Atomics`; Worker gọi `drainMouse()` đầu mỗi frame và trước mọi thao tác bắn. Tùy chọn **Smooth aim** (`localStorage["aim-smooth-aim-v1"]`) nội suy chuyển động chuột theo cửa sổ ~2–3 ms.
- **Pacing & Phục Hồi GPU (`worker-game-scheduler.mjs`, `gpu-fence-recovery.mjs`):** Chế độ _Display-paced_ tự đo chu kỳ quét màn hình kèm watchdog chống Chromium bóp khung hình; chế độ _Unlimited_ đẩy chu kỳ vẽ bằng `MessageChannel`.

### 3.3. Hệ Thống Gameplay, Đặc Vụ Mới và Phân Biệt Độ Khó

- **Vũ khí & Loadout (`weapon-loadout.mjs`, `aim-ads/`):** Đầy đủ súng VALORANT tiêu chuẩn kèm hai vũ khí mới **Warden** và **Bandit**, Bucky chuột phải airburst, Bulldog ADS burst, Headhunter và Tour de Force.
- **Kỹ năng 6 Đặc vụ chơi được trên WebGL2 (`app/agent-picker.js`, `app/site/local/*-kit.mjs`):**
  - **Jett** (`jett-kit.mjs`, `jett-glide.mjs`, `jett-smoke.mjs`): Tailwind, Updraft, Cloudburst, Glide, Blade Storm.
  - **Neon** (`neon-kit.mjs`, `neon-hud.mjs`): High Gear & Slide.
  - **Chamber** (`chamber-kit.mjs`, `chamber-hud.mjs`): Headhunter Q & Tour de Force X.
  - **Reyna** (`reyna-kit.mjs`, `reyna-hud.mjs`, `reyna-display.mjs`): Devour (Q) & Dismiss (E) trên cầu linh hồn khi hạ bot.
  - **Iso** (`iso-kit.mjs`, `iso-hud.mjs`, `iso-display.mjs`, `iso-arena.mjs`): Double Tap (E) tạo giáp chắn và chế độ đấu đơn **Kill Contract**.
  - **Raze** (`raze-kit.mjs`, `raze-hud.mjs`, `raze-intercept.mjs`): Blast Pack (Q) & Showstopper (X), kèm kịch bản **Counter Raze Ult**.
  - Hỗ trợ khóa `No agent` / đặc vụ chơi được trong Studio và thực thi ngay trên WebGL2 qua `doc.rules.playerAgent` + `threaded-game-bridge.mjs` (`__aimDrillLock`).
  - _Cổng kiểm soát tính năng WebGL2 (`apply-vaim-overlay.mjs`, `verify-vaim.mjs`):_ Chủ động giữ bộ tính năng hoạt động ổn định trên kiến trúc WebGL2: 6 đặc vụ chơi được (`Jett`, `Neon`, `Chamber`, `Reyna`, `Iso`, `Raze`), smoke `Omen` trong Studio (tự sanitize `cypher` -> `omen` trong `threaded-game-bridge.mjs`), `Movement & Deadzone HUD` (`MOVE_HUD_ENABLED = true`), `Map Color Grade`, và ẩn/loại bỏ các tùy chọn upstream không khả dụng trên WebGL2 (`Cypher`, `Cypher Cage`, `Baiter` / `crosshairTrigger`, `trackDamage`, 3 chroma `Prelude to Chaos Vandal`, `nvidiaReflex`, `rawInputBuffer`, `scrollWeaponSwitch`, nút `Watch` replay, và IPC chết `aim:shell:vsync`).
- **Hành vi Bot, Waves & Utility:** Ngoài 10 behavior cốt lõi (`replay`, `strafe`, `sway`, `jump`, `path`, `cross`, `shooter`, `respawn`, `blink`, `decay`), bổ sung bot **Hunter** (dò đường thông minh qua cover), bot **Mirror** (phản chiếu chuyển động người chơi), **Auto trades** (`auto-trades.mjs`), **Hold dot** (`hold-dot.mjs`), **Bot ragdoll** (`bot-ragdoll.mjs`), 7 loại flash, 6 loại smoke và Killjoy Lockdown.
- **Phân biệt hai hệ thống Độ khó và Rank Bot:**
  1. `base/_assets/r20261021-1/js/valorant-difficulty.js`: Chỉ gán nhãn phân loại `Easy` / `Medium` / `Hard` trên dữ liệu gốc.
  2. `app/enemy-rank.js` + `app/enemy-rank-cards.js`: Hệ thống **10 bậc Rank Bot thực tế** (`off`, `iron` đến `radiant`) hiệu chỉnh thời gian phản ứng, `aimErrorDeg` và cơ chế end-on-death / heal-on-kill theo từng bài tập.

### 3.4. Hệ Thống Bản Đồ 3D, Pipeline Culling và Vùng Cấm Sửa

**Danh sách 12 bản đồ thực, 3 đấu trường và Trường bắn (`app/site/local-api/maps`):**

| Map ID       | Tên bản đồ          | Hỗ trợ Ropes | Dung lượng chuẩn (`bytes`) | Đặc điểm kỹ thuật                                                     |
| ------------ | ------------------- | ------------ | -------------------------- | --------------------------------------------------------------------- |
| `ascent`     | Ascent              | Không        | ~75.9 MB                   | Bản đồ tiêu chuẩn (16 bài tập)                                        |
| `bonsai`     | Split               | Có           | ~76.5 MB                   | Có `.ropes.json` (15 bài tập)                                         |
| `triad`      | Haven               | Không        | ~61.0 MB                   | Hỗ trợ culling `ranges` (`WEBGL_multi_draw`) (13 bài tập)             |
| `plummet`    | Summit              | Có           | ~91.8 MB                   | Có `.ropes.json` (6 bài tập)                                          |
| `jam`        | Lotus               | Có           | ~45.7 MB                   | Có `.ropes.json` (7 bài tập)                                          |
| `infinity`   | Abyss               | Có           | ~12.4 MB                   | Có `.ropes.json` (6 bài tập)                                          |
| `rook`       | Corrode             | Không        | ~82.6 MB                   | Hỗ trợ `ranges`, vá va chạm tại `map-collision-fixes.mjs` (8 bài tập) |
| `duality`    | Bind                | Không        | ~59.6 MB                   | Có teleporter logic theo scene (6 bài tập)                            |
| `juliett`    | Sunset              | Không        | ~67.9 MB                   | Bản đồ tiêu chuẩn (15 bài tập)                                        |
| `pitt`       | Pearl               | Không        | ~75.1 MB                   | Gom texture bằng `pearl-batching.mjs` (6 bài tập)                     |
| `port`       | Icebox              | Có           | ~55.5 MB                   | Có `.ropes.json` (6 bài tập)                                          |
| `canyon`     | Fracture            | Có           | ~45.9 MB                   | Mới ở v1.1.1, có `.ropes.json` (6 bài tập)                            |
| `aimrush1`   | Aim Rush — Layout 1 | Không        | ~295 KB                    | Đấu trường Aim Rush cấu hình nhiều bot                                |
| `aimrush2`   | Aim Rush — Layout 2 | Không        | ~211 KB                    | Đấu trường Aim Rush nhiều góc đẩy                                     |
| `fastreflex` | Aim Reflex          | Không        | ~915 KB                    | Đấu trường luyện phản xạ nhanh                                        |
| `training`   | Training range      | Không        | SVG + ~1.4 MB PNG          | Khu tập khối và đấu trường blank                                      |

**Quy tắc an toàn khi chỉnh sửa Game Engine & Minified Bundles:**

| Mức độ       | File / Thành phần                                                                                                                                                                                                                                                                 | Nguyên tắc kỹ thuật                                                                                                                                                                                                                                                                                              |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An toàn      | `app/*.js`, `app/*.css`, `app/studio/*`, `app/site/local/*.mjs`, `scenarios/*.json`                                                                                                                                                                                               | JavaScript/JSON chuẩn, kiểm thử trực tiếp bằng `npm start` và `npm run verify`.                                                                                                                                                                                                                                  |
| Cẩn trọng    | `ChJ6FlD4.js`, `Hwnlm6zD.js`, `De9yqluI.js`, `BLcEqh__.js`, `BPUvDycd.js`                                                                                                                                                                                                         | Phải sửa giống hệt trên cả 2 bản sao (`app/site/next/js/` và `app/site/_assets/r20261021-1/next/js/`). Giữ nguyên tên biến/export rút gọn.                                                                                                                                                                       |
| Vùng cấm sửa | `open-aim-aids` (`data-action`), `open-aim.invalid` (URL guard trong `CnrSARj_.js`, `Dc2Dm9E6.js`, `Hwnlm6zD.js`, `OkAdunfX.js`), hàm `getVersion()` nội bộ trong `index.uPZ7wDgX.js`, các chuỗi neo của `worker-test-main.cjs` trong `BiMsX6Xn.js`, `Dc2Dm9E6.js`, `OkAdunfX.js` | `open-aim-aids` là ID action DOM nội bộ; `open-aim.invalid` là nhánh rewrite đường dẫn cục bộ; `getVersion()` là version riêng của gói thư viện bên thứ ba; làm sai lệch chuỗi neo của `worker-test-main.cjs` khiến bản đóng gói `Vaim.exe` / `Vaim-Setup.exe` gặp `AssertionError` và crash ngay khi khởi động. |

---

## 4. Lớp Injected Renderer UI, Branding và Hệ Thống Theme

### 4.1. Danh Mục Injected Scripts (`UI_SCRIPTS`) và Stylesheets (`app/main.js:80-250`)

Toàn bộ CSS (`HIDE_CSS` tích hợp `WORKSHOP_HIDE_CSS`, `UI_CSS`, `THEME_CSS` gộp 4 stylesheet, `OFFLINE_CSS`, `VALORANT_IMPORT_CSS`, `RELEASE_UPDATES_CSS`) và danh sách script trong `UI_SCRIPTS` được tiêm tự động khi trang game sẵn sàng:

| Nhóm                    | File (`app/`)                                                                                                                                                                                      | Chức năng chính                                                                                                                                                         | DOM Hooks / Globals / Storage chính                                                  |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Core & Watch            | `page-watch.js`, `has-classes.js`, `smooth-scroll.js`                                                                                                                                              | `MutationObserver` dùng chung (tạm ngưng khi pointer lock) và class tối ưu hóa thay thế `:has()`                                                                        | `window.__aimWatchPage`                                                              |
| Ngôn ngữ & Thương hiệu  | `i18n/runtime.js`, `language.js`, `brand-name.js`                                                                                                                                                  | Bộ dịch DOM/CSS/Canvas 2D, tab Ngôn ngữ (`vi` đầu tiên & mặc định), gắn logo `/local/vaim-logo.png`                                                                     | `window.__aimLang`, `__aimLanguageTab`, `__aimBrandName`, LS: `aim-ui-lang`          |
| Lobby & Shell           | `startup-screen.js`, `lobby-bar.js`, `player-tools.js`, `interface-mode.js`, `exit-button.js`, `studio-launch.js`                                                                                  | Loading screen (`VAIM`), Top bar & menu Tools, Sens tools / Backups, Interface mode, nút Exit, mở Studio                                                                | `window.__aimStartupScreen`, `__aimLobbyBar`, `__aimTools`, `__aimExitButton`        |
| Match Lobby & Playlists | `match-lobby.js` (+ `.css`), `playlist.js` (+ `.css`), `drill-plan.js`                                                                                                                             | Sảnh chọn trận mới, thống kê giờ tập (`al-hours-played-v1`), sơ đồ vị trí bot 2D, danh sách tập nối tiếp (Playlists)                                                    | `window.__aimMatchLobby`, `__aimPlaylist`, `__aimHours`, LS: `es-ml-picks`           |
| `Kho đồ & Bài tập`      | `local-customization.js`, `collection.js`, `buddy-collection.js`, `target-workshop.js`, `enemy-rank-cards.js`, `aim-rush-bots-ui.js`, `key-layout.js`                                                                                                               | Skin vũ khí/cận chiến, tab **Buddies** (Gun Buddies 3D `buddy-preview.mjs` + `gun-buddy.mjs`, tự mở khóa khi khởi động và mỗi giờ), Target Workshop, Rank bot 10 cấp, chỉnh số bot Aim Rush, ánh xạ nhãn phím theo bố cục bàn phím (`key-layout.js`, hỗ trợ AZERTY/quốc tế)                                                                               | `window.__aimCollection`, `__aimTargetWorkshop`, `__aimEnemyRankCards`, `__aimKeyNames`, `__aimKeyCodes`, LS: `es-gun-buddy-*` |
| Workshop (Flagged)      | `community-workshop.js`, `workshop-layout.js` (+ `.css`), `workshop-3d-covers.js`, `leaderboards.js`                                                                                                     | **Chỉ nạp khi `COMMUNITY_WORKSHOP_ENABLED === true`:** trình duyệt & bố cục Community Workshop, tự tạo cover 3D, bảng xếp hạng Ranked Leaderboards 14 ngày                                                    | `window.__aimCommunityControls`, `__aimWorkshopLayout`                                       |
| Gameplay & HUD          | `agent-picker.js`, `video-settings.js`, `audio-mix.js`, `scope-zoom-setting.js`, `sniper-scopes.js`, `shooting-error.js`, `movement-hud.js` (+ `.css`), `hit-sound.js`, `fan-audio.js`, `angle-aids.js`, `advanced-tracers.js`, `frame-meter.js`, `discord-status-setting.js` | Đổi **6 đặc vụ (`N`)**; `video-settings.js` (`Display mode`, `Frame rate limit`, `Performance counter`, `Sky background`, `Map textures`, `Map lamps`, `Map culling`, `Compatibility preset`, `Smooth aim`, `Bot ragdoll`; đã gỡ hàng Web Anti-aliasing & Shadows cũ); `audio-mix.js` (âm lượng súng/kill 0–200% + `/media/loudness-trims.json` + `default-vandal/`); `movement-hud.js` (Movement/Deadzone HUD đã bật lại trên WebGL2 & Map Color Grade `Stock`/`Warm`/`High-vis`); Discord Rich Presence tùy chọn | `window.__aimAgentPicker`, `__aimVideoControls`, `__aimShotGraph`, `__aimFrameMeter`         |
| Tiện ích Desktop        | `valorant-import*.js`, `release-updates-ui.js`                                                                                                                                                     | Nhập cấu hình VALORANT và hộp thoại cập nhật / Delta patch                                                                                                              | Modal CSS (`valorant-import.css`, `release-updates.css`)                             |

_Lưu ý:_ `app/frame-log.js` chỉ được nạp khi `AIM_FRAME_LOG=1`; `performance-meter.mjs` chỉ nạp khi chạy unpackaged (`!app.isPackaged`).

### 4.2. Hệ Thống Icon, Favicon và Branding Vaim

Toàn bộ tài sản nhận diện thương hiệu của `Vaim` đã được đồng bộ xuyên suốt giữa lớp Desktop và Web:

- **Windows App Icon & Favicons:** `app/build/icon.ico` (multi-size ICO 4 frame), `app/build/icon.png`, `app/site/favicon.ico`, `app/site/favicon-aim.ico`.
- **PWA / Browser Icons & Manifest:** `app/site/favicon-aim-{16,32}.png`, `apple-touch-icon-aim.png`, `icon-aim-{192,512}.png`, `site-aim.webmanifest`, `app/studio/index.html` (`Vaim Studio`).
- **Logo Top Bar & Worker Thread Title:** Logo ngang `app/site/local/vaim-logo.png` (`.hall-brand-logo`), module `DylGn4iT.js`, tiêu đề Worker `'Vaim simulation and rendering'` tại `app/site/local/threaded-game-bridge.mjs` và `app/startup-profiler.cjs`, cùng tiêu đề trang `/flyable/` tại `app/flyable-route.cjs`.

### 4.3. Kiến Trúc Theme CSS và Quan Hệ Với `vi.css`

- **Hệ thống Theme Esports (`app/theme-esports.css`, `match-lobby.css`, `playlist.css`):** Sử dụng specificity `html[data-aim-local]:not(#es) body` để ghi đè bảng màu gốc (`--es-bg: #090b0f`, `--es-panel: #10131a`, `--es-text: #f4f5f7`, `--es-red: #ff4655`).
- **Override Font Tiếng Việt:** `Bahnschrift` thiếu các ký tự dấu kép tiếng Việt nên dễ bị fallback hỗn hợp. Cả `app/theme-esports.css` và `app/studio/studio.css` đều ép font `"Segoe UI", "Arial", sans-serif` (cùng `line-height: 1.2`) khi `html[data-aim-lang="vi"]` để hiển thị dấu tiếng Việt đầy đủ, đồng đều.

---

## 5. Hệ Thống Studio và Đặc Tả Schema Scenario v2

### 5.1. Kiến Trúc Studio (`app/studio/`)

Studio chạy độc lập tại `/studio/` với bộ module thuần DOM và Three.js riêng (gồm 21 file mã nguồn):

- **`studio.js`:** Quản lý thư viện bài tập (`My drills`, `Runs`), editor 2D top-down, Inspector, lịch sử Undo/Redo 200 bước, quy trình Copycat / Mirror và tự lưu nháp `sessionStorage["studio-active-draft-v1"]`. Nút Publish Community Workshop tự động ẩn khi `window.__aimDesktop.workshop` không tồn tại.
- **`drill.js`:** Chuẩn hóa dữ liệu (`normalize()`, `COMPILER`), kiểm tra hợp lệ (`problems()`), mô phỏng đường bay flash (thanh trượt tỉ lệ flash `5%–100%`, bước `5%`), tính khoảng không strafe, lập lịch Waves và biên dịch `compile()` ra cấu trúc `schemaVersion: 2` (hỗ trợ Hunter, Mirror, Auto trades, Hold dot).
- **`map-data.js`, `view3d.js`, `detailed-map.js`, `agent-models.js`, `map-solids.js`:** Dựng 2D/3D blockout từ `.minimap.json` + `.collision.json`; chế độ **Detailed** tải mesh và ánh sáng thật từ `BiMsX6Xn.js`, tải model đặc vụ từ `CnrSARj_.js`, dùng GPU pixel-picking đặt vật thể/bot chính xác lên bề mặt 3D thật.
- **`arena.js`, `boxyards.js`, `strafe.js`, `transform.js`, `studio-store.js`, `studio-launch.js`:** Dựng arena tùy chỉnh & Boxyard layouts, lưu trữ file JSON nguyên tử (`.tmp` -> `renameSync`) trong `<userData>/studio-drills/`, `studio-runs/`, `studio-bots/`.
- **`card-picture.js`, `card-picture-frame.html`, `hitbox-preview.*`, `hitbox-stand.json`:** Dựng ảnh bìa 3D từ góc nhìn tổng quan kịch bản và trình kiểm tra **Standing Hitboxes** 3D hiển thị đủ 22 khối trúng đạn (Head, Body + arms, Legs + feet) theo tỷ lệ thực của đặc vụ.

### 5.2. Đặc Tả Schema `doc` (`schemaVersion: 2`)

Toàn bộ **119 kịch bản** trong `scenarios/*.json` tuân thủ cấu trúc `{ "item": {...}, "scene": {...} }`, trong đó `scene.doc` là Object JSON (được `scripts/build-scenarios.mjs` chuỗi hóa thành string khi tạo `app/training-set.json`):

| Trường của `doc`                 | Kiểu               | Mô tả chi tiết                                                                                                                                                                                                                                                                                                                   |
| -------------------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `schemaVersion`                  | `number`           | Cố định bằng `2`.                                                                                                                                                                                                                                                                                                                |
| `meta`                           | `object`           | `{ id, name, seed, createdAt }`.                                                                                                                                                                                                                                                                                                 |
| `environment`                    | `object`           | `{ skyColor, fogNear, fogFar, ambientIntensity, keyLightIntensity, fogEnabled, map?, lightingVersion?, studioArenaSize? }`. Bỏ `map` khi dùng arena tự dựng.                                                                                                                                                                     |
| `blocks[]`                       | `array`            | Vật cản/công trình: `{ id, shape ("plane" \| "box" \| "ramp" \| "stairs" \| "opening" \| "cylinder" \| "hollow"), position: {x,y,z}, rotationY, size: {x,y,z}, color, collidable, bulletCollidable?, transparent?, surface?, surfaceStyle?, surfaceScale?, steps?, hole?, thickness?, openFaces? }`.                             |
| `playerSpawn` / `playerSpawns[]` | `object` / `array` | `{ position: {x,y,z}, yaw (rad) }`.                                                                                                                                                                                                                                                                                              |
| `actors[]`                       | `array`            | Template bot/mục tiêu: `{ id, name, body: { shape, headSize, bodyWidth, bodyHeight, look?, weapon?, motion?, radius? }, color, health?, hitSlow?, studioTargetContrast?, studioCrouch?, behaviors[] }`. Hỗ trợ `respawn`, `shooter`, `strafe`, `path`, `cross`, `jump`, `replay` (Copycat), `sway`, `decay`, `hunter`, `mirror`. |
| `spawners[]`                     | `array`            | Điểm sinh bot cố định/vùng/lưới (`kind: "fixed" \| "area" \| "grid"`): `actorTemplateId`, `position`, `size`, `maxAlive`, `spawnDelay`, `faceTarget`, `groundSnap`, `trigger?`, `afterKill?`.                                                                                                                                    |
| `dispatchers[]`                  | `array?`           | Điều phối bot theo lượt / ngẫu nhiên / wave / auto-trade: `routes[]`, `order`, `repeat?`, `maxAlive`, `interval`, `killDelay?`, `firstDelay?`, `trigger?`, `afterKill?`, `wave?`, `tradeD?`.                                                                                                                                     |
| `props[]`                        | `array?`           | Vật thể phụ (smoke...).                                                                                                                                                                                                                                                                                                          |
| `waves`                          | `object?`          | Cấu hình các đợt bot: `{ order, first, gap, limit, count, endRound?, hp, hpAmount?, ammo, total, plans[] }`.                                                                                                                                                                                                                     |
| `rules`                          | `object`           | `{ duration, scoring, weapon, playerMovable, fireMode, targetsInvincible?, playerDeath?, healOnKill?, healAmount?, headshotOnly?, trackNoFire?, holdDot?, ... }`.                                                                                                                                                                |

`scripts/build-scenarios.mjs --check` kiểm tra tên file phải khớp `/^[a-z0-9]+(-[a-z0-9]+)*\.json$/`, không trùng `shareCode` hoặc `name`, và `sceneKey === "set-" + shareCode`.

---

## 6. Hệ Thống Đa Ngôn Ngữ và Quy Tắc Phát Triển I18N

### 6.1. Cơ Chế Dịch Runtime (`app/i18n/runtime.js` và `app/language.js`)

Hệ thống dịch runtime không xâm lấn chuỗi gốc tiếng Anh trong mã nguồn:

1. `LANG_HEAD` (`app/main.js`) đọc `localStorage.getItem("aim-ui-lang")` với giá trị mặc định là `"vi"`, thiết lập `document.documentElement.lang` (`"zh"` ánh xạ sang `"zh-CN"`) và nạp đồng bộ `<script src="/_aim_lang/<code>.js">` trước khi ứng dụng Vue khởi tạo.
2. `app/main.js` hỗ trợ `LANG_CODES = ["vi", "en", "ko", "ja", "zh"]`; `app/language.js` đặt `{ id: "vi", name: "Tiếng Việt" }` ở vị trí đầu tiên.
3. `app/i18n/runtime.js` tra từ điển phẳng theo 6 tầng: `EXACT` -> `SHAPES` (khớp số `{}` và đảo vị trí `{1}` `{2}`) -> danh sách đánh số -> `PATTERNS` (wildcard `{}` đệ quy) -> `LOWER` -> `lookupLine` (tách từng câu theo `.!?;`).
4. Áp dụng tự động lên **4 kênh**: Text nodes (`TreeWalker` + `MutationObserver`), Attributes (`title`, `placeholder`, `aria-label`, `alt`, `input.value`), CSS `content: "..."` (`<style data-aim-lang-css>`), và Canvas 2D (`fillText`, `strokeText`, `measureText`).

| Bộ từ điển (`app/i18n/`) | Số key hiện có | Vai trò                                                                                 |
| ------------------------ | -------------: | --------------------------------------------------------------------------------------- |
| `vi.json`                |          4.817 | Ngôn ngữ mặc định (đứng đầu danh sách chọn), phủ 100% các key đối chiếu với `ko/ja/zh`. |
| `ko.json`                |          4.359 | Ngôn ngữ Hàn Quốc.                                                                      |
| `ja.json`                |          4.286 | Ngôn ngữ Nhật Bản.                                                                      |
| `zh.json`                |          4.358 | Ngôn ngữ Trung Quốc (Giản thể).                                                         |

### 6.2. Quy Tắc Bắt Buộc Khi Phát Triển Tính Năng Mới

- **Không khớp selector theo text DOM tiếng Anh cứng:** Khi `runtime.js` dịch DOM trước hoặc song song lúc script injected chạy, biểu thức tìm phần tử bằng `textContent` tiếng Anh thuần sẽ sai lệch. Luôn đối chiếu cả bản gốc lẫn giá trị trả về từ `window.__aimLang?.t?.(...)` hoặc dùng `data-*` attribute / class ổn định.
- **Bảo toàn placeholder và tên biến trong chuỗi:** Giữ nguyên token `{}`, `{1}`, `{2}` và thuật ngữ VALORANT quen thuộc (`Vandal`, `Phantom`, `ADS`, `eDPI`, `Crosshair`).
- **Kiểm tra phủ key bằng `--strict-i18n`:** Chạy `node scripts/verify-vaim.mjs --strict-i18n` để bảo đảm 0 key bị thiếu trong `app/i18n/vi.json`.

---

## 7. Chính Sách Mạng, Feature Flag Workshop và Đặc Tả API Backend

### 7.1. Cơ Chế Tường Lửa Offline và Feature Flag Community Workshop

- **Firewall Renderer (`app/main.js`):** `session.defaultSession.webRequest.onBeforeRequest` chặn toàn bộ request ra ngoài Internet từ renderer, chỉ cho phép `localhost:${PORT}` / `127.0.0.1:${PORT}` và các protocol nội bộ (`devtools:`, `data:`, `blob:`, `about:`, `chrome-extension:`, `chrome:`). Liên kết `http(s):` bên ngoài (Discord, trang Releases khi portable) chỉ được mở qua trình duyệt mặc định bằng `shell.openExternal()`.
- **Feature Flag `COMMUNITY_WORKSHOP_ENABLED` (`app/main.js`, `app/preload.js`, điều khiển bởi `scripts/upstream-sync.config.json`):**
  - Khi `vaim.workshopApiOnline` và `vaim.discordClientId` **đã được cấu hình** trong `upstream-sync.config.json`: Workshop bật mặc định (`process.env.AIM_COMMUNITY_WORKSHOP !== "0"`), có thể ép về Offline thuần bằng `AIM_COMMUNITY_WORKSHOP=0`.
  - Khi **để trống** (`""`): Workshop tắt mặc định (`process.env.AIM_COMMUNITY_WORKSHOP === "1"`).
  - Khi tắt:
    - `WORKSHOP_HIDE_CSS` (trong `HIDE_CSS`, specificity cao hơn `theme-esports.css`) ẩn `.hall-tab[data-action="tab-pw"]` và `.es-account-slot`.
    - `UI_SCRIPTS` không nạp **4** script: `COMMUNITY_WORKSHOP_JS`, `WORKSHOP_LAYOUT_JS`, `WORKSHOP_3D_JS`, `LEADERBOARDS_JS`.
    - `aim:shell:info` trả `workshopEnabled: !!WORKSHOP_API_BASE`; `app/preload.js` kiểm tra `shellInfo.workshopEnabled` để **không expose** `window.__aimDesktop.workshop` (nhờ vậy `lobby-bar.js`, `playlist.js` tự chuyển về mã playlist offline `PL1`, `match-lobby.js` bỏ qua tải downloads và `studio.js` ẩn nút Publish).
    - Các hàm/IPC `workshopRequest`, `workshopRead`, `approvedCommunityCards`, `workshopPicture` và `aim:workshop:avatar` đều short-circuit offline an toàn.

### 7.2. Đặc Tả Dịch Vụ Backend Community Workshop

Khi `COMMUNITY_WORKSHOP_ENABLED` được bật và trỏ tới `WORKSHOP_API_ONLINE` (hoặc `AIM_WORKSHOP_API`), client sử dụng luồng Discord OAuth2 PKCE (S256) với redirect URI `http://127.0.0.1:${PORT}/api/local/workshop/oauth/callback` và giao tiếp với các nhóm endpoint `/v1/` sau:

- **Hệ thống & Xác thực:** `/v1/health`, `/v1/auth/discord/exchange`, `/v1/me` (kèm mùa giải & thưởng Gun Buddies khi bật `SEASON_START`).
- **Danh mục, Bảng xếp hạng & Tài nguyên:** `/v1/workshop` (bài đã tải tự làm mới khi `updateTime` mới hơn qua `download-refresh-v1`), `/v1/boards`, `/v1/scenes/:code`, `/v1/scenes/:code/source` (lấy bản sao Studio phục vụ tạo bản sao và khôi phục chỉnh sửa bài tập trong Studio), `/v1/avatar/:handle`, like/scores/gzipped replay Top 10.
- **Tác giả, Coach, Playlist & Kiểm duyệt:** `/v1/own/*` (cập nhật bài tại chỗ giữ nguyên bảng xếp hạng `update-keeps-board-v1`), `/v1/coach/*`, `/v1/playlists/*`, và đầy đủ `/v1/mod/*` (duyệt bài, ẩn/hiện, ghim, xếp hạng, xóa, ban, cấp quyền coach, gỡ điểm, shadow ban 4 ngày và `POST /v1/mod/:code/resetboard`).

Mã nguồn và biến bí mật backend tự host được tách riêng ngoài repository công khai qua `.gitignore`.

### 7.3. Route Local Stub và Telemetry Đã Vô Hiệu Hóa

- Các endpoint chỉ phục vụ offline từ `app/main.js`: `/api/local/maps`, `/api/local/account`, `/api/local/ranking*`, `/api/local/enemy-rank`, `/api/local/drill-rename`, `/api/local/drill-plan`, `/api/local/drill-3d`, `/api/local/aim-rush-room`, `/api/local/drill-tweaks`, `/prod-api/api/v1/public/val/aimlab/{workshop,polls,scenes/*,pw/*}`.
- 5 tài nguyên tài khoản/telemetry cũ (`REMOVED_SCRIPTS`, `REMOVED_STYLES`) được trả HTTP `200` rỗng.

---

## 8. Kiến Trúc Mở Rộng Sang Web Static

### 8.1. Đặc Tính Tài Nguyên Tĩnh và Hạ Tầng Tách Tầng

Khi triển khai bản Web Static lên Internet, cần tách Frontend Static Host (~15–20 MB App Shell kèm header COOP/COEP `same-origin` / `require-corp` để dùng `SharedArrayBuffer`) và Object Storage / Asset CDN (`aim-maps/`, `aim-viewmodel/`, `media/`, `aim-audio/` với `Cross-Origin-Resource-Policy: cross-origin` và `Cache-Control: public, max-age=31536000, immutable`).

### 8.2. Những Việc Cần Thực Hiện Để Xuất Bản Web Static

1. **Bake Static Overlay:** Gộp `base/` làm nền và ghi đè `app/site/` lên trên. Áp trước các bản vá đang nằm trong `app/worker-test-main.cjs` và bản vá `SHOT_LOOP_FROM -> SHOT_LOOP_TO` từ `app/main.js` vào file tĩnh.
2. **Pre-inject UI và Ngôn ngữ:** Dùng hàm `themedForBrowser()` làm tham chiếu để nhúng sẵn `LANG_HEAD` (mặc định `vi`), CSS và `UI_SCRIPT_BATCH` (loại bỏ `exit-button.js` và `release-updates-ui.js`).
3. **Thay thế lớp Electron IPC & Server API:** Cung cấp JSON tĩnh cho danh sách workshop, chuyển đổi logic `enemyRank`, `drillTweaks`, `aimRushRoom`, `drillPlan`, `drillShuffle` sang client-side interceptor/worker và lưu dữ liệu Studio qua `IndexedDB`.

### 8.3. Ranh Giới Kỹ Thuật Giữa Desktop Electron và Web Browser

| Khả năng kỹ thuật               | Desktop Electron (`Vaim`)                                              | Web Browser thuần                                                            |
| ------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Tắt VSync và Unlimited FPS      | Hỗ trợ trực tiếp (`--disable-gpu-vsync`, `MessageChannel` loop)        | Bị giới hạn bởi tần số quét màn hình (`requestAnimationFrame`)               |
| Giữ Fullscreen khi nhấn `Esc`   | Dùng `win.setFullScreen(true)`, phím `Esc` chỉ mở menu Pause           | Không thể chặn: chuẩn bảo mật trình duyệt tự thoát Fullscreen khi nhấn `Esc` |
| Dữ liệu bền vững và Auto-Backup | Lưu cố định tại `%APPDATA%\Vaim` + tự sao lưu `%APPDATA%\Vaim-Backups` | Lưu tại trình duyệt, dễ mất khi xóa site data                                |
| Tải tài nguyên bản đồ nặng      | Sẵn toàn bộ trên đĩa, chạy 100% Offline                                | Tải từng bản đồ (~12–92 MB/map) qua CDN                                      |

---

## 9. Quy Trình Phát Triển, Kiểm Thử và Đóng Gói

### 9.1. Biến Môi Trường Điều Khiển Runtime

| Biến môi trường              | Giá trị / Định dạng           | Tác dụng                                                                                      |
| ---------------------------- | ----------------------------- | --------------------------------------------------------------------------------------------- |
| `AIM_PORT`                   | Số nguyên `1024..65535`       | Ghi đè cổng HTTP cục bộ (mặc định `8000` khi packaged, `8137` khi dev).                       |
| `AIM_PROFILE`                | Đường dẫn thư mục             | Ghi đè thư mục chứa `appData` và `userData` khi kiểm thử.                                     |
| `AIM_FRAME_LOG`              | `"1"`                         | Bật tiêm `app/frame-log.js` để ghi lại thông số các frame chậm vào `diagnostics/frame-logs/`. |
| `AIM_COMMUNITY_WORKSHOP`     | `"1"` hoặc `"0"`              | `"1"` để bật Workshop khi config rỗng; `"0"` để ép về Offline thuần khi đã cấu hình Production Workshop. |
| `AIM_WORKSHOP_API`           | URL `http(s)://...`           | Ghi đè địa chỉ Backend Community Workshop khi kiểm thử.                                                  |
| `AIM_DISCORD_CLIENT_ID`      | Chuỗi Client ID               | Ghi đè Discord OAuth2 Client ID cho tính năng đăng nhập Workshop.                                        |
| `AIM_DISCORD_RPC_ID`         | Chuỗi Application ID          | Bật Discord Rich Presence tùy chọn (`app/discord-status.js`).                                            |
| `VAIM_UPDATE_TEST_SERVER`    | URL `http://127.0.0.1:<port>` | Giả lập server GitHub Releases trong bộ test auto-updater / delta patch.                      |
| `AIM_UPDATE_PREVIEW_VERSION` | Chuỗi `X.Y.Z`                 | Dùng ở chế độ dev (`!app.isPackaged`) để xem thử hộp thoại cập nhật.                          |

### 9.2. Lệnh Chạy, Kiểm Thử, Đồng Bộ và Đóng Gói

Chạy trong thư mục `app/`:

- `npm start`: Tự động chạy `node ../scripts/build-scenarios.mjs` để tạo `app/training-set.json` rồi khởi động Electron bằng `app/main.js` (cổng `8137`, profile `test-data/Vaim`).
- `npm run check`: Chạy `node ../scripts/build-scenarios.mjs --check` xác thực toàn bộ 119 scenario trong `scenarios/`.
- `npm run verify`: Chạy `node ../scripts/verify-vaim.mjs` kiểm tra cú pháp JS, local imports/assets, 119 scenario, unit test, các chuỗi neo Worker và cấu hình thương hiệu/offline Vaim.
- `npm run build`: Chạy `prebuild` rồi gọi `electron-builder --win portable nsis` (Electron `^44.9.2`, electron-builder `^26.15.3`). Đóng gói `base/`, `app/site/` (lọc bỏ `**/source.json`), `site_meta.json`, dùng `worker-test-main.cjs` làm entry và xuất ra `app/dist/Vaim.exe` (Portable) cùng `app/dist/Vaim-Setup.exe` (NSIS Installer).

Chạy ở thư mục gốc repository:

- `node scripts/verify-vaim.mjs --strict-i18n`: Xác thực đầy đủ 7 bước và yêu cầu 0 key Tiếng Việt bị thiếu.
- `node scripts/apply-vaim-overlay.mjs --dry-run`: Kiểm tra tính idempotent của lớp phủ thương hiệu và cấu hình offline.
- `npx electron app/worker-test-main.cjs`: Kiểm thử trực tiếp luồng Worker + các bản hot-patch `assert.equal` trước khi đóng gói release.

### 9.3. Checklist Kiểm Tra Trước Khi Phát Hành Bản Mới

1. Chạy `node scripts/apply-vaim-overlay.mjs --dry-run` (bảo đảm `0 file(s) would be updated.`).
2. Chạy `node scripts/verify-vaim.mjs --strict-i18n` (bảo đảm toàn bộ 7 bước đạt chuẩn, `0` key thiếu).
3. Kiểm tra thực tế bằng `npx electron app/worker-test-main.cjs` để bảo đảm không có chuỗi neo nào trong `BiMsX6Xn.js`, `Dc2Dm9E6.js`, `OkAdunfX.js` bị gãy `assert.equal`.
4. Kiểm tra trong game ở cả chế độ Tiếng Việt (`vi`) và Tiếng Anh (`en`), đồng thời test cả hai chế độ Workshop ON và Offline thuần (`AIM_COMMUNITY_WORKSHOP=0`): Match Lobby, Playlists (`PL1...` / `PL-...`), 6 đặc vụ (Jett, Neon, Chamber, Reyna, Iso, Raze), **Gun Buddies 3D**, **Audio Mix**, **Map Color Grade**, **Movement HUD**, **Display mode**, đổi ngôn ngữ, Collection, Target Workshop, Studio 2D/3D/Detailed/Hitboxes, Copycat, khóa `No agent` và Nhập cấu hình VALORANT.

---

## 10. Rủi Ro Kỹ Thuật, Bảo Mật và Phạm Vi Bản Quyền

### 10.1. Các Điểm Dễ Phát Sinh Lỗi Khi Bảo Trì

- **Độ nhạy của Hot-Patch (`app/worker-test-main.cjs`):** Vì bản release sử dụng `worker-test-main.cjs` làm entry và kiểm tra chính xác bằng `assert.equal()`, mọi chỉnh sửa vô tình chạm vào chuỗi đích trong `BiMsX6Xn.js`, `Dc2Dm9E6.js`, `OkAdunfX.js`, `threaded-game-bridge.mjs`, `recording-clock.mjs` hoặc `scenario-loading.mjs` sẽ làm ứng dụng đóng ngay lúc khởi động dù `npm start` vẫn chạy bình thường.
- **Sai lệch giữa 2 bản sao bundle:** Chỉnh sửa chỉ trong `app/site/next/js/` mà bỏ sót `app/site/_assets/r20261021-1/next/js/` (hoặc ngược lại) có thể gây lệch hành vi giữa sảnh chính, màn chơi và Studio Detailed view.

### 10.2. Hạng Mục Cải Tiến Bảo Mật và Dữ Liệu

1. **Bổ sung `safeJoin` cho Backup IPC (`app/backups.js`):** Khóa chặt định dạng `id` hoặc áp dụng `safeJoin` giống `main.js` trong `aim:backups:restore` và `aim:backups:export`.
2. **Mở rộng phạm vi sao lưu (`app/backups.js`):** `studio-runs/`, `studio-bots/` và `shell-settings.json` đã được đưa vào `PROFILE_ENTRIES`; có thể cân nhắc bổ sung thêm `drill-tweaks.json`, `aim-rush-room.json`, `custom-sounds/`.
3. **Chuẩn hóa kiểm tra `senderFrame` trên mọi kênh IPC:** Áp dụng đồng nhất như đã làm trên `aim:updates:*`, `aim:valorant:*` và `aim:app:quit`.
4. **Mã hóa Token Workshop khi mở lại Backend:** Bọc token trong `workshop-session.json` bằng `electron.safeStorage` nếu kích hoạt lại Community Workshop trực tuyến.

### 10.3. Phạm Vi Giấy Phép và Bản Quyền Tài Nguyên

- Mã nguồn shell Electron, giao diện bổ sung, Studio và các kịch bản trong kho lưu trữ này được phát hành theo giấy phép **MIT** ([LICENSE](../LICENSE)), kế thừa từ dự án gốc [unkwsr/open-aim](https://github.com/unkwsr/open-aim) (`Copyright (c) 2026 unkwsr`) và tiếp tục phát triển cho Vaim (`Copyright (c) 2026 trchicuong`).
- Lớp nền web game trong `base/` cùng ý tưởng và kỹ thuật nén bản đồ ban đầu có nguồn gốc từ [ishoutu.cn/aim](https://ishoutu.cn/aim).
- Các tài nguyên mô hình 3D, bản đồ, vũ khí, nhân vật và hiệu ứng thuộc quyền sở hữu trí tuệ của **Riot Games**. Ứng dụng chỉ phục vụ mục đích phi thương mại cho cộng đồng luyện tập kỹ năng cá nhân, không liên kết và không được bảo trợ bởi Riot Games.
