# Vaim

> Ứng dụng luyện tập ngắm bắn VALORANT trên 12 bản đồ thực với độ giật súng và độ chính xác di chuyển thực tế. Phần luyện tập cốt lõi chạy **Offline 100%**, hỗ trợ **Community Workshop & Bảng Xếp Hạng** tùy chọn, giao diện Tiếng Việt mặc định và trình tự tạo bài tập **Studio 3D**.

[Tải cho Windows](https://github.com/trchicuong/vaim/releases/latest/download/Vaim-Setup.exe) | [Tính năng chính](#tổng-quan) | [Discord cộng đồng](https://discord.gg/DGK4tCvVWy) | [Tự tạo bài tập](#tự-tạo-bài-tập) | [Chạy từ mã nguồn](#chạy-từ-mã-nguồn) | [Tài liệu kỹ thuật](docs/SOURCE_CODE_ANALYSIS.md) | [Releases](https://github.com/trchicuong/vaim/releases)

![Luyện tập đối đầu bot trên Sunset với RGX Vandal](docs/images/hero-sunset.png)

---

## Tổng quan

Đi đúng các tuyến di chuyển thực tế và kiểm tra từng góc kê quen thuộc như trong trận đấu xếp hạng. Vaim tích hợp **119 bài tập** trên **12 bản đồ VALORANT** (**Abyss**, **Ascent**, **Bind**, **Corrode**, **Fracture**, **Haven**, **Icebox**, **Lotus**, **Pearl**, **Split**, **Summit**, **Sunset**), 3 đấu trường **Aim Rush / Aim Reflex** và **Trường bắn (Range)**.

- **Pre-aim:** Di chuyển theo tuyến và kê sẵn từng góc phổ biến trước khi chạm mặt đối thủ.
- **Retake và Giữ Site:** Phòng thủ hoặc chiếm lại site trên 12 bản đồ thực, hỗ trợ dây đu (zipline) ở 6/12 bản đồ (Split, Summit, Lotus, Abyss, Icebox, Fracture).
- **Chống Flash (Anti-flash):** Bot tung flash từ bộ kỹ năng đặc vụ rồi swing ngay để rèn phản xạ quay né và bắn trả.
- **Aim Rush & Aim Reflex:** Luyện phản xạ dọn nhiều bot tràn vào liên tục trên 3 đấu trường (`Layout 1`, `Layout 2`, `Boxyard`), hỗ trợ chỉnh số lượng bot và chỉ tính Headshot.
- **Tracking & Đấu kỹ năng Đặc vụ:** Bám tâm mục tiêu di chuyển cắt ngang / bật nhảy (`Bot Tracking`, `Bot Tracking 360`, `Air Tracking`) cùng đấu đơn **Iso Ult (Kill Contract)** và **Counter Raze Ult**.
- **Cơ bản (Target Workshop):** Bắn mục tiêu lưới (gridshot), đa mục tiêu và tracking chuẩn 103 deg FOV.
- **10 bậc Rank bot:** Chọn từ `Off` và **Iron đến Radiant** cho từng bài tập, mỗi bậc rank lưu kỷ lục riêng trên máy.

## Match Lobby, Playlists và Community Workshop

- **Match Lobby:** Chọn bản đồ trực quan qua bảng chọn nghiêng (Slanted Map Picker), xem trước sơ đồ 2D vị trí bot spawn, chỉnh nhanh bậc Rank, thời lượng vòng đấu (`30s` đến `5 phút`), chế độ **Chỉ tính Headshot** hoặc số lượng bot ngay trước khi bắt đầu.
- **Playlists:** Gom nhiều bài tập thành chuỗi khởi động chạy nối tiếp tự động (đếm ngược chuyển bài, xáo trộn thứ tự). Hỗ trợ cả mã playlist **offline (`PL1...`)** lẫn mã chia sẻ **trực tuyến (`PL-...`)**.
- **Community Workshop & Ranked Leaderboards (tùy chọn khi đăng nhập Discord):** Duyệt và tải bài tập cộng đồng, đăng bài tự tạo từ Studio 3D, đua bảng xếp hạng 14 ngày (Top 100), sử dụng công cụ Coach/Moderator và nhận thưởng Gun Buddies theo mùa.

## Tự tạo bài tập

Chọn một trong 12 bản đồ có sẵn hoặc tự dựng khu tập từ đầu trong **Studio (Creator)**:

![Chế độ 3D chi tiết trong Studio: đặt bot quanh bậc thang và cửa trên bản đồ Sunset](docs/images/studio-sunset.png)

| Tinh chỉnh bot                                                                                        | Xây dựng vật cản                                                                                   |
| ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| ![Điều chỉnh nhảy, ngồi, làm chậm khi trúng đạn và flash của bot](docs/images/studio-bot-options.png) | ![Dựng tường, thùng gỗ, cầu thang, dốc và tường cửa sổ trong Studio](docs/images/studio-build.png) |
| Tùy chỉnh nhảy, ngồi, hiệu ứng chậm khi trúng đạn, flash và hành vi Hunter / Mirror / Auto trades.    | Tự dựng vị trí che chắn bằng tường, thùng, cầu thang, dốc và ô cửa sổ.                             |

- Chuyển linh hoạt giữa góc nhìn **2D**, **3D gọn** và **3D chi tiết (Detailed)** của bản đồ gốc để đặt bot bám sát bề mặt thật.
- Kết hợp hành vi bot **Holder**, **Strafer**, **Peeker**, **Runner**, **Rusher**, **Hunter** (tìm đường quanh vật cản, wide swing, jiggle, crouch/jump peek); hỗ trợ **Waves**, **Auto trades**, điểm giữ tâm **Hold dot**, khóa bài tập không kỹ năng (**No agent**) và dựng ảnh bìa 3D.
- **Copycat & Mirror bots:** Ghi lại chính chuyển động của bạn (strafe, ngồi, nhảy, nhịp bắn) vào **Runs library**, hoặc bật **Mirror** để bot phản chiếu trực tiếp chuyển động.
- **Standing Hitboxes 3D:** Kiểm tra trực quan 22 vùng va chạm đầu, thân và chân theo từng ngoại hình đặc vụ.

![Bot Copycat kèm lộ trình di chuyển đã ghi, điều khiển phát lại và lưu vào Runs library](docs/images/studio-copycat.png)

## Đặc vụ, Skin, Gun Buddies 3D và Ngắm bắn

- Nhấn **N** trong trận để đổi nhanh **7 đặc vụ**: **Jett**, **Neon**, **Chamber**, **Reyna**, **Iso**, **Raze** và **Cypher** (`Trapwire`, `Cyber Cage`, `Spycam`).
- Đổi skin vũ khí và cận chiến ngay trong **menu tạm dừng (`Esc`)** mà không cần chơi lại vòng; hỗ trợ kho skin đa dạng cho `Ghost`, `Sheriff`, `Vandal`, `Phantom`, `Guardian`, `Operator` và `Melee`.
- **Tab Gun Buddies 3D:** Gắn và xoay xem trước 3D móc treo súng (**Immortal**, **Radiant**) riêng cho từng vũ khí (Ghost, Sheriff, Vandal, Phantom, Guardian, Operator).
- Hỗ trợ **Warden**, **Bandit**, ngắm **ADS** trên súng trường/SMG/súng nặng và ống ngắm **Sniper zoom 2x** cho Marshal, Outlaw, Operator.

| Ngắm ADS                                                                             | Ống ngắm Sniper                                                                    |
| ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| ![Ngắm qua tâm điểm phát sáng trên RGX Vandal tại Sunset](docs/images/rifle-ads.png) | ![Hai mục tiêu trên Sunset nhìn qua ống ngắm Sniper](docs/images/sniper-scope.png) |
| Hoạt ảnh ngắm ADS cho súng trường, SMG và súng nặng.                                 | Ống ngắm Sniper cho Marshal, Outlaw và Operator.                                   |

| Gaia White Vandal                                | BlastX Phantom                            | Damascus Steel Karambit                                       |
| ------------------------------------------------ | ----------------------------------------- | ------------------------------------------------------------- |
| ![Gaia White Vandal](docs/images/gaia-white.png) | ![BlastX Phantom](docs/images/blastx.png) | ![Kiểm tra Damascus Steel Karambit](docs/images/karambit.png) |

## Hiệu năng, Âm thanh và Tùy biến

- **Dedicated Web Worker 128-tick:** Dựng hình WebGL 2 trên `OffscreenCanvas` tách khỏi luồng giao diện, hỗ trợ nhập chuột độ trễ thấp qua `SharedArrayBuffer`.
- **Hiển thị & Điều khiển:** Khởi động toàn màn hình và tự lấy lại focus sau Alt+Tab; tùy chọn **Display mode** (`Fullscreen` / `Windowed fullscreen` / `Windowed`), `F11` chuyển nhanh, phím `Esc` tạm dừng không thoát toàn màn hình; giới hạn FPS (`Match display` / `Unlimited` / `30–1000 FPS`); bật/tắt **cuộn chuột đổi súng**, phím đổi nhanh vũ khí vừa dùng và tùy chọn **tự động tập lại khi bị bot hạ**.
- **Hình ảnh & Tối ưu máy yếu:** **Map Color Grade** (`Stock` / `Warm` / `High-vis`), **Movement & Deadzone HUD**, **Smooth aim**, **Map culling**, **Map textures (Flat)**, **Map lamps (2 nearest)**, **Sky background**, **Compatibility preset**, **Bot ragdoll** và **Blood**.
- **Audio Mix & Phân tích:** Hai thanh trượt tách riêng âm lượng tiếng súng và tiếng hạ gục (`0–200%`), chuẩn hóa độ lớn giữa các skin, bộ tiếng Default Vandal mới, **Shooting-error graph** và **Replay 2D**.

## Tiếng Việt mặc định, Cấu hình VALORANT và Sao lưu

- **Giao diện Tiếng Việt mặc định:** Đặt Tiếng Việt làm ngôn ngữ khởi đầu (hơn **4.817 chuỗi** đã dịch, phủ 100%, hỗ trợ chuyển sang English, 한국어, 日本語, 中文 trong _Cài đặt > Ngôn ngữ_).
- **Nhập cài đặt từ VALORANT:** Đọc trực tiếp file cấu hình để nhập độ nhạy (hipfire, ADS, Scope), tâm ngắm (crosshair), phím tắt và VSync, kèm xem trước và Hoàn tác.
- **Sens tools:** Tính eDPI, cm/360 và quy đổi độ nhạy từ CS2, Apex Legends, Overwatch 2, Call of Duty, Destiny 2.
- **Offline cốt lõi, Sao lưu tự động & Cập nhật gọn nhẹ:** Toàn bộ bài tập gốc, Studio 3D, kỷ lục và cài đặt luôn hoạt động Offline 100%, lưu tại `%APPDATA%\Vaim` và tự động sao lưu mỗi lần khởi động sang `%APPDATA%\Vaim-Backups` (bao gồm cả lượt chạy/bot Studio và `shell-settings.json`, giữ 10 bản gần nhất). Khi có bản mới, ứng dụng hỗ trợ tự cập nhật nhanh **Delta Patch** an toàn kèm cơ chế tự phục hồi nếu bị gián đoạn.

![Sens tools: tính eDPI, cm/360 và quy đổi độ nhạy từ game khác](docs/images/sens-tools.png)

_Quy đổi nhanh độ nhạy từ CS2, Apex Legends, Overwatch 2, Call of Duty hoặc Destiny 2._

## Tải và cài đặt (Windows 10 / 11)

1. Tải và chạy [Vaim-Setup.exe](https://github.com/trchicuong/vaim/releases/latest/download/Vaim-Setup.exe) (yêu cầu Windows 10/11 và GPU hỗ trợ WebGL 2).
2. Nhập cấu hình VALORANT của bạn hoặc thiết lập độ nhạy qua **Sens tools**.
3. Luyện tập Offline ngay với 119 bài tập và Studio 3D, hoặc đăng nhập Discord tùy chọn để mở **Community Workshop** và **Bảng Xếp Hạng**.

Ứng dụng chạy máy chủ HTTP cục bộ trên cổng `8000`. Nếu bị trùng cổng, khởi chạy Vaim kèm tham số `--port=8001` (từ `1024` đến `65535`) hoặc đặt biến môi trường `AIM_PORT`. Dữ liệu trình duyệt được lưu theo từng cổng, nên hãy giữ nguyên cổng giữa các lần sử dụng.

## Chạy từ mã nguồn

Yêu cầu [Node.js](https://nodejs.org) phiên bản 20 trở lên. Toàn bộ tài nguyên game và kịch bản đã được tích hợp sẵn trong `base/` và `app/site/`.

```bash
git clone https://github.com/trchicuong/vaim.git
cd vaim/app
npm install
npm start
```

| Lệnh / Script                           | Thư mục chạy | Chức năng                                                                              |
| --------------------------------------- | ------------ | -------------------------------------------------------------------------------------- |
| `npm start`                             | `app/`       | Biên dịch `training-set.json` và chạy bản dev (profile `test-data/Vaim`, cổng `8137`). |
| `npm run check`                         | `app/`       | Kiểm tra tính hợp lệ của toàn bộ 119 file trong `scenarios/`.                          |
| `npm run verify`                        | `app/`       | Kiểm tra cú pháp, unit test, chuỗi neo Worker và cấu hình thương hiệu/Workshop Vaim.   |
| `npm run build`                         | `app/`       | Đóng gói bản Portable (`Vaim.exe`) và trình cài đặt (`Vaim-Setup.exe`).                |
| `npm run build:pack`                    | `app/`       | Tạo `Vaim-manifest.json` và `Vaim-pack-*.bin` cho cơ chế cập nhật Delta Patch.         |
| `node scripts/test-release-updates.cjs` | Gốc repo     | Chạy bộ unit test cho module tự động cập nhật.                                         |
| `node scripts/test-valorant-import.cjs` | Gốc repo     | Chạy bộ unit test cho bộ đọc cấu hình VALORANT.                                        |

Xem ghi chú thay đổi từng phiên bản tại [GitHub Releases](https://github.com/trchicuong/vaim/releases), đặc tả kiến trúc chi tiết tại [docs/SOURCE_CODE_ANALYSIS.md](docs/SOURCE_CODE_ANALYSIS.md) và quy trình đồng bộ tài nguyên từ upstream tại [docs/UPSTREAM_SYNC.md](docs/UPSTREAM_SYNC.md).

## Cộng đồng

- Discord cộng đồng Vaim: [https://discord.gg/DGK4tCvVWy](https://discord.gg/DGK4tCvVWy)

## Nguồn gốc

- Kế thừa và phát triển tiếp từ dự án mã nguồn mở [unkwsr/open-aim](https://github.com/unkwsr/open-aim) (giấy phép MIT) cho nền tảng desktop Electron, trình dựng bài tập Studio, bộ bản đồ 3D và hệ thống kịch bản lõi.
- Tri ân [ishoutu.cn/aim](https://ishoutu.cn/aim) cho ý tưởng gốc, lõi ứng dụng web nền và phương pháp nén dữ liệu bản đồ.

## Giấy phép và lưu ý

- Mã nguồn và các kịch bản tùy chỉnh trong kho lưu trữ này được phát hành theo giấy phép MIT ([LICENSE](LICENSE)).
- Xây dựng trên nền tảng [Electron](https://www.electronjs.org) và [three.js](https://threejs.org).
- Đây là dự án phi thương mại phục vụ mục đích luyện tập kỹ năng cá nhân, không liên kết và không được bảo trợ bởi Riot Games. VALORANT cùng tài nguyên bản đồ và vũ khí thuộc bản quyền của Riot Games.
