const HIGH_IGPU_PATTERNS = [
  /radeon(\(tm\))? (66|68|76|78|86|88|89)0m\b/i,
  /radeon(\(tm\))? 80[4-6]0s\b/i,
  /\bintel\b.*\barc\b/i,
];

const LOW_TIER_PATTERNS = [
  [/swiftshader|llvmpipe|softpipe|basic render|microsoft basic/i, 'software'],
  [/\b(mali|adreno|powervr|videocore)\b/i, 'mobile'],
  [/\bintel\b(?!.*\barc\b)/i, 'low'],
  [/radeon(\(tm\))? graphics|vega \d+ graphics|radeon(\(tm\))? r[2-7] graphics/i, 'low'],
  [/geforce mx\s?\d/i, 'low'],
  [/radeon(\(tm\))? \d{3}m\b/i, 'low'],
];

const GAUGE_CIRCUMFERENCE = 2 * Math.PI * 74;

const BENCH_PHASES = [
  {
    id: 1,
    label: 'Giai đoạn 1/3 · Ánh sáng & Địa hình',
    instances: 320,
    lights: 4,
    durationMs: 2000,
    speed: 0.75,
  },
  {
    id: 2,
    label: 'Giai đoạn 2/3 · Đa mục tiêu',
    instances: 640,
    lights: 5,
    durationMs: 2000,
    speed: 1.05,
  },
  {
    id: 3,
    label: 'Giai đoạn 3/3 · Tải cực đại',
    instances: 960,
    lights: 6,
    durationMs: 2000,
    speed: 1.35,
  },
];

const MAX_INSTANCES = 960;
const TOTAL_DURATION_MS = BENCH_PHASES.reduce((sum, p) => sum + p.durationMs, 0);

const PRESET_ADVICE = {
  gaming: {
    level: 'great',
    badge: 'Chạy Rất Mượt',
    title: 'PC hoặc Laptop Gaming đáp ứng rất tốt',
    desc: 'Card đồ họa rời đủ sức chạy mượt ở mức thiết lập tiêu chuẩn với khung hình cao và ổn định trên mọi bản đồ.',
    fpsRange: '144 - 240+ FPS',
    barPct: 92,
    tips: [
      'Sau khi cài, giữ cài đặt hình ảnh mặc định để tận hưởng đầy đủ hiệu ứng.',
      'Đặt giới hạn FPS khớp màn hình để cảm giác rê chuột ổn định nhất.',
      'Nếu là Laptop Gaming, nên cắm sạc và bật chế độ hiệu năng cao khi luyện tập.',
      'Đảm bảo ổ đĩa còn trống tối thiểu khoảng 3 GB trước khi tải bộ cài.',
    ],
  },
  'office-new': {
    level: 'good',
    badge: 'Chạy Ổn — Nên Bật Tối Ưu',
    title: 'Laptop văn phòng đời mới chơi ổn định khi chỉnh nhẹ',
    desc: 'Các máy văn phòng dùng chip Intel Core i5/i7 đời mới hoặc Ryzen 5/7 có thể chơi mượt Vaim khi bật các tùy chọn giảm tải nhẹ.',
    fpsRange: '60 - 120 FPS',
    barPct: 62,
    tips: [
      'Vào Cài đặt > Hình ảnh, chọn chế độ Tương thích để tắt bớt hiệu ứng nặng.',
      'Bật bề mặt bản đồ phẳng và giảm đèn bản đồ để giữ khung hình ổn định.',
      'Đóng bớt các tab trình duyệt hoặc ứng dụng nặng đang chạy nền khi tập.',
      'Đảm bảo ổ đĩa còn trống tối thiểu khoảng 3 GB trước khi tải bộ cài.',
    ],
  },
  'office-old': {
    level: 'weak',
    badge: 'Cấu Hình Cơ Bản — Chơi Mức Nhẹ',
    title: 'Máy văn phòng cũ chỉ phù hợp bài tập nhẹ',
    desc: 'Máy văn phòng đời cũ không có card đồ họa rời có thể bị tụt khung hình ở các bản đồ rộng nhiều chi tiết.',
    fpsRange: '30 - 55 FPS',
    barPct: 34,
    tips: [
      'Cân nhắc kỹ trước khi tải bộ cài hơn 1 GB; nên ưu tiên Trường bắn (Range) hoặc Aim Rush.',
      'Chuyển sang chế độ Tương thích, bật bề mặt bản đồ phẳng và giảm đèn bản đồ.',
      'Để chắc chắn nhất, hãy mở trực tiếp trang Benchmark này trên máy đó và chạy bài đo 6 giây.',
      'Đảm bảo ổ đĩa còn trống tối thiểu khoảng 3 GB trước khi cài đặt.',
    ],
  },
  unsure: {
    level: 'unknown',
    badge: 'Cần Đo Trực Tiếp Trên Máy',
    title: 'Chưa rõ cấu hình máy tính ở nhà',
    desc: 'Mỗi dòng máy có sức mạnh đồ họa khác nhau dù tên máy tương tự. Cách chính xác nhất là chạy bài đo trực tiếp trên chiếc máy bạn dự định cài Vaim.',
    fpsRange: 'Chưa xác định',
    barPct: 50,
    tips: [
      'Mở đúng địa chỉ trang này trên máy tính Windows của bạn.',
      'Chuyển sang tab Đo Máy Đang Dùng và bấm Bắt Đầu Chạy Benchmark 3D.',
      'Hệ thống sẽ đo độ mượt thực tế qua 3 mức tải trước khi bạn tải bộ cài.',
      'Chuẩn bị sẵn khoảng 3 GB dung lượng trống trên ổ đĩa Windows.',
    ],
  },
};

function detectOS() {
  const ua = navigator.userAgent || '';
  const platform = navigator.userAgentData?.platform || navigator.platform || '';
  const isMobile = /android|iphone|ipad|ipod|mobile/i.test(ua);
  const isWindows = !isMobile && (/win/i.test(platform) || /windows/i.test(ua));

  if (isWindows) return { isWindows: true, isMobile: false, label: 'Windows (Đạt)' };
  if (/iphone|ipad|ipod/i.test(ua)) return { isWindows: false, isMobile: true, label: 'iPhone / iPad' };
  if (/android/i.test(ua)) return { isWindows: false, isMobile: true, label: 'Điện thoại Android' };
  if (/mac/i.test(platform) || /macintosh|mac os/i.test(ua)) return { isWindows: false, isMobile: false, label: 'macOS (Chưa hỗ trợ)' };
  if (/linux/i.test(platform) || /linux/i.test(ua)) return { isWindows: false, isMobile: false, label: 'Linux (Chưa hỗ trợ)' };
  return { isWindows: false, isMobile, label: 'Không phải Windows' };
}

function cleanGpuName(raw) {
  if (!raw) return '';
  let name = String(raw).trim();
  const angle = /^ANGLE\s*\((.+)\)$/i.exec(name);
  if (angle) {
    const parts = angle[1].split(',').map((s) => s.trim()).filter(Boolean);
    const gpuPart = parts.find((p) => /(nvidia|geforce|rtx|gtx|radeon|amd|intel|arc|uhd|iris|vega|apple|swiftshader|microsoft)/i.test(p))
      || (parts.length >= 2 ? parts[1] : parts[0]);
    if (gpuPart) name = gpuPart;
  }
  name = name
    .replace(/\s*\(0x[0-9a-f]+\)/gi, '')
    .replace(/\s+Direct3D\d+.*$/i, '')
    .replace(/\s+vs_\d+_\d+.*$/i, '')
    .replace(/\(R\)|\(TM\)|\u2122|\u00ae/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return name;
}

function classifyGpu(rawRenderer) {
  const clean = cleanGpuName(rawRenderer);
  const target = rawRenderer || clean;
  if (!target || /^(webkit webgl|mozilla|angle)$/i.test(clean)) {
    return { tier: 'unknown', displayName: 'Trình duyệt đang ẩn tên card' };
  }
  for (const [pattern, kind] of LOW_TIER_PATTERNS) {
    if (pattern.test(target)) {
      return { tier: kind, displayName: clean || 'Đồ họa tích hợp' };
    }
  }
  for (const pattern of HIGH_IGPU_PATTERNS) {
    if (pattern.test(target)) {
      return { tier: 'high', displayName: clean };
    }
  }
  if (/(nvidia|geforce|rtx|gtx|quadro|radeon|rx\s?\d|intel|arc|apple)/i.test(target)) {
    return { tier: 'high', displayName: clean };
  }
  return { tier: 'unknown', displayName: clean || 'Không đọc được tên card' };
}

function getScreenLabel(refreshHz) {
  const w = Math.round(window.screen?.width || 0);
  const h = Math.round(window.screen?.height || 0);
  const dim = w && h ? `${w}x${h}` : 'Không rõ';
  return refreshHz ? `${dim} · ~${refreshHz} Hz` : dim;
}

function estimateRefreshRate(callback) {
  const samples = [];
  let last = 0;
  let count = 0;
  let cancelled = false;
  let rafId = 0;

  const tick = (now) => {
    if (cancelled) return;
    if (last > 0) {
      const dt = now - last;
      if (dt > 2 && dt < 50) samples.push(dt);
    }
    last = now;
    count++;
    if (count < 16) {
      rafId = requestAnimationFrame(tick);
      return;
    }
    if (samples.length < 6) {
      callback(null);
      return;
    }
    const sorted = [...samples].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    const rawHz = 1000 / median;
    const snapped = [60, 75, 90, 100, 120, 144, 165, 180, 240, 360].reduce(
      (best, cand) => (Math.abs(cand - rawHz) < Math.abs(best - rawHz) ? cand : best),
      60
    );
    callback(Math.abs(snapped - rawHz) <= 14 ? snapped : Math.round(rawHz));
  };

  rafId = requestAnimationFrame(tick);
  return () => {
    cancelled = true;
    if (rafId) cancelAnimationFrame(rafId);
  };
}

function inspectDevice() {
  const os = detectOS();
  const cores = typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency > 0
    ? navigator.hardwareConcurrency : null;
  const memory = typeof navigator.deviceMemory === 'number' && navigator.deviceMemory > 0
    ? navigator.deviceMemory : null;

  let hasWebGL2 = false;
  let hasWebGL1 = false;
  let rawRenderer = '';

  const probe = document.createElement('canvas');
  let gl = null;
  try {
    gl = probe.getContext('webgl2', { powerPreference: 'high-performance' });
    if (gl) {
      hasWebGL2 = true;
    } else {
      gl = probe.getContext('webgl', { powerPreference: 'high-performance' })
        || probe.getContext('experimental-webgl');
      if (gl) hasWebGL1 = true;
    }
    if (gl) {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const val = gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
      if (typeof val === 'string') rawRenderer = val;
    }
  } catch {
    // WebGL blocked or unavailable
  } finally {
    try { gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch {}
  }

  const gpu = hasWebGL2 || hasWebGL1
    ? classifyGpu(rawRenderer)
    : { tier: 'none', displayName: 'Không có đồ họa 3D' };

  return {
    os,
    cores,
    memory,
    hasWebGL2,
    hasWebGL1,
    rawRenderer,
    gpu,
    screenWidth: Math.round(window.screen?.width || 0),
    screenHeight: Math.round(window.screen?.height || 0),
  };
}

function evaluateInitial(info) {
  if (!info.os.isWindows) {
    return {
      level: 'unsupported',
      badge: 'Chưa Hỗ Trợ Thiết Bị Này',
      title: `Bạn đang dùng ${info.os.label}`,
      desc: 'Ứng dụng Vaim hiện chỉ cài đặt và chạy trên máy tính Windows 10 hoặc Windows 11. Hãy chuyển sang tab "Tra Cứu Máy Ở Nhà" để xem gợi ý cho máy Windows của bạn.',
      tips: [
        'Mở lại liên kết Benchmark này trên máy tính Windows để đo hiệu năng tự động.',
        'Hoặc chọn nhóm cấu hình máy ở nhà ngay ở tab bên cạnh.',
      ],
      canBenchmark: false,
      showDualGpuNote: false,
    };
  }

  if (!info.hasWebGL2 || info.gpu.tier === 'software' || info.gpu.tier === 'none') {
    return {
      level: 'unsupported',
      badge: 'Chưa Đáp Ứng Đồ Họa 3D',
      title: 'Máy chưa bật tăng tốc đồ họa 3D phần cứng',
      desc: info.gpu.tier === 'software'
        ? 'Trình duyệt đang dựng hình bằng phần mềm thay vì chip đồ họa, nên khi mở game sẽ rất giật hoặc không hiển thị mượt.'
        : 'Trình duyệt không nhận diện được khả năng đồ họa 3D cần thiết để chạy Vaim.',
      tips: [
        'Kiểm tra lại driver card màn hình cho Windows đã được cài đầy đủ chưa.',
        'Trong cài đặt trình duyệt, bật lại tùy chọn tăng tốc phần cứng.',
        'Nếu vẫn báo như vậy, máy hiện tại chưa phù hợp để tải bộ cài hơn 1 GB.',
      ],
      canBenchmark: false,
      showDualGpuNote: false,
    };
  }

  if (info.gpu.tier === 'unknown') {
    return {
      level: 'unknown',
      badge: 'Cần Chạy Benchmark 3D',
      title: 'Trình duyệt đang ẩn tên card đồ họa',
      desc: 'Máy có hỗ trợ đồ họa 3D nhưng trình duyệt đang ẩn thông tin card. Hãy bấm "Bắt Đầu Chạy Benchmark 3D" để đo hiệu năng thực tế trong 6 giây.',
      tips: [
        'Chạy đủ 3 giai đoạn Benchmark để nhận điểm số và gợi ý cài đặt chính xác.',
        'Chuẩn bị sẵn khoảng 3 GB dung lượng ổ đĩa trống trước khi tải bộ cài.',
      ],
      canBenchmark: true,
      showDualGpuNote: true,
    };
  }

  if (info.gpu.tier === 'high') {
    if (info.cores && info.cores < 4) {
      return {
        level: 'good',
        badge: 'Đạt Chuẩn — CPU Ít Luồng',
        title: 'Card đồ họa mạnh nhưng CPU hơi ít luồng xử lý',
        desc: 'Đồ họa của máy rất tốt, tuy nhiên CPU ít luồng có thể hơi khựng khi nhiều bot xuất hiện cùng lúc. Hãy chạy Benchmark 3D để kiểm tra kỹ hơn.',
        tips: [
          'Đóng các ứng dụng chạy nền nặng trước khi mở Vaim.',
          'Chuẩn bị sẵn tối thiểu khoảng 3 GB dung lượng ổ đĩa trống.',
        ],
        canBenchmark: true,
        showDualGpuNote: false,
      };
    }
    return {
      level: 'great',
      badge: 'Sẵn Sàng · Cấu Hình Tốt',
      title: 'Máy tính của bạn đáp ứng rất tốt Vaim',
      desc: 'Hệ điều hành và đồ họa 3D đều đạt ngưỡng khuyến nghị. Bấm "Bắt Đầu Chạy Benchmark 3D" để đo tốc độ khung hình thực tế và điểm hiệu năng của máy.',
      tips: [
        'Đặt giới hạn FPS khớp màn hình trong Cài đặt > Hình ảnh để rê chuột ổn định nhất.',
        'Chạy Benchmark 3D phía trên để xem độ ổn định khung hình ở cả 3 mức tải.',
        'Đảm bảo ổ đĩa còn trống tối thiểu khoảng 3 GB trước khi cài đặt.',
      ],
      canBenchmark: true,
      showDualGpuNote: false,
    };
  }

  const veryWeak = (info.memory && info.memory <= 4) || (info.cores && info.cores <= 2);
  if (veryWeak) {
    return {
      level: 'weak',
      badge: 'Cấu Hình Cơ Bản — Nên Đo Thử',
      title: 'Đồ họa văn phòng kèm CPU hoặc RAM thấp',
      desc: 'Máy vẫn có thể mở Vaim nhưng dễ tụt khung hình ở bản đồ lớn. Hãy chạy Benchmark 3D (6 giây) trước khi tải bộ cài hơn 1 GB.',
      tips: [
        'Sau khi cài, vào Cài đặt > Hình ảnh và chuyển ngay sang chế độ Tương thích.',
        'Bật bề mặt bản đồ phẳng và giảm đèn bản đồ để tăng độ mượt.',
        'Đảm bảo ổ đĩa còn trống tối thiểu khoảng 3 GB.',
      ],
      canBenchmark: true,
      showDualGpuNote: true,
    };
  }

  return {
    level: 'good',
    badge: 'Sẵn Sàng · Nên Bật Tối Ưu',
    title: 'Máy văn phòng có thể chơi ổn định khi chỉnh nhẹ',
    desc: 'Máy đang dùng đồ họa tích hợp hoặc card phổ thông. Chạy Benchmark 3D để xem khung hình thực tế trước khi điều chỉnh thiết lập trong ứng dụng.',
    tips: [
      'Sau khi cài, chọn chế độ Tương thích trong Cài đặt > Hình ảnh.',
      'Bật bề mặt bản đồ phẳng và giảm đèn bản đồ để khung hình ổn định hơn.',
      'Bấm Bắt Đầu Chạy Benchmark 3D để kiểm tra độ mượt qua 3 mức tải.',
    ],
    canBenchmark: true,
    showDualGpuNote: true,
  };
}

function computeBenchmarkResult(info, refreshHz, avgFps, low1Fps, avgFrameMs) {
  const hz = refreshHz || 60;
  const isVsyncCapped60 = hz <= 75 && avgFps >= hz - 5 && avgFps <= hz + 6 && low1Fps >= hz - 15;

  let score;
  if (isVsyncCapped60 && info.gpu.tier === 'high') {
    const stability = Math.min(1, low1Fps / hz);
    score = Math.round(7000 + stability * 1000);
  } else {
    const ceiling = Math.max(120, Math.min(240, hz));
    const avgNorm = Math.min(1, avgFps / ceiling);
    const lowNorm = Math.min(1, low1Fps / (ceiling * 0.8));
    score = Math.round((avgNorm * 0.72 + lowNorm * 0.28) * 10000);
  }
  score = Math.max(100, Math.min(10000, score));

  const capNote = isVsyncCapped60
    ? ` Lưu ý: trình duyệt đang khóa khung hình theo màn hình ~${hz} Hz, nên sức mạnh thực của máy trong ứng dụng Vaim có thể cao hơn đáng kể.`
    : '';

  if (avgFps >= 110 && low1Fps >= 75) {
    return {
      score,
      level: 'great',
      tierLabel: 'Mức Radiant · Siêu Mượt',
      badge: `Mức Radiant · ~${avgFps} FPS`,
      title: 'Hiệu năng 3D vượt xa mức khuyến nghị',
      desc: `Máy đạt trung bình ${avgFps} FPS, khung hình thấp nhất vẫn giữ ${low1Fps} FPS (độ trễ ~${avgFrameMs} ms/khung). Bạn có thể tự tin luyện tập mọi bản đồ và chế độ của Vaim ở thiết lập tiêu chuẩn.`,
      tips: [
        'Giữ thiết lập hình ảnh mặc định để tận hưởng đầy đủ ánh sáng và chi tiết bản đồ.',
        'Đặt giới hạn FPS khớp màn hình để cảm giác lia chuột đồng đều nhất.',
        'Nếu dùng Laptop Gaming, cắm sạc khi luyện tập để duy trì hiệu năng tối đa.',
        'Đảm bảo ổ đĩa còn trống tối thiểu khoảng 3 GB trước khi cài đặt.',
      ],
    };
  }

  if (avgFps >= 55 && low1Fps >= 38) {
    if (info.gpu.tier === 'low') {
      return {
        score,
        level: 'good',
        tierLabel: 'Mức Gold · Chơi Ổn Khi Tối Ưu',
        badge: `Mức Gold · ~${avgFps} FPS`,
        title: 'Đồ họa tích hợp xử lý khá ổn định',
        desc: `Bài đo đạt trung bình ${avgFps} FPS (1% thấp nhất ${low1Fps} FPS, ~${avgFrameMs} ms/khung). Khi bật chế độ tối ưu trong Vaim, trải nghiệm luyện tập sẽ mượt mà ở hầu hết bản đồ.${capNote}`,
        tips: [
          'Chọn chế độ Tương thích trong Cài đặt > Hình ảnh để giữ khung hình ổn định.',
          'Bật bề mặt bản đồ phẳng và giảm đèn bản đồ ở các bản đồ rộng.',
          'Đặt giới hạn FPS khớp màn hình để thao tác chuột đều tay nhất.',
          'Đảm bảo ổ đĩa còn trống tối thiểu khoảng 3 GB trước khi cài đặt.',
        ],
      };
    }
    return {
      score,
      level: 'great',
      tierLabel: 'Mức Immortal · Rất Mượt',
      badge: `Mức Immortal · ~${avgFps} FPS`,
      title: 'Độ mượt 3D ổn định ở cả 3 mức tải',
      desc: `Bài đo đạt trung bình ${avgFps} FPS (1% thấp nhất ${low1Fps} FPS, ~${avgFrameMs} ms/khung). Máy đáp ứng tốt toàn bộ bản đồ, đấu trường và Studio 3D trong Vaim.${capNote}`,
      tips: [
        'Giữ cài đặt đồ họa mặc định và đặt giới hạn FPS khớp màn hình.',
        'Đóng bớt các tab trình duyệt nặng nếu muốn khung hình cao hơn nữa.',
        'Đảm bảo ổ đĩa còn trống tối thiểu khoảng 3 GB trước khi cài đặt.',
      ],
    };
  }

  if (avgFps >= 35) {
    return {
      score,
      level: 'good',
      tierLabel: 'Mức Gold · Chơi Ổn Khi Tối Ưu',
      badge: `Mức Gold · ~${avgFps} FPS`,
      title: 'Chơi ổn định khi bật chế độ nhẹ trong Vaim',
      desc: `Bài đo đạt trung bình ${avgFps} FPS (1% thấp nhất ${low1Fps} FPS, ~${avgFrameMs} ms/khung). Bạn vẫn luyện tập tốt nếu giảm bớt hiệu ứng ánh sáng và bề mặt bản đồ.`,
      tips: [
        'Vào Cài đặt > Hình ảnh: chọn chế độ Tương thích, bề mặt bản đồ phẳng và giảm đèn bản đồ.',
        'Đóng các cửa sổ trình duyệt hoặc ứng dụng nền nặng trước khi tập.',
        'Nếu dùng Laptop có 2 card đồ họa, kiểm tra xem máy đã dùng card rời cho Vaim chưa.',
      ],
    };
  }

  return {
    score,
    level: 'weak',
    tierLabel: 'Cấu Hình Cơ Bản · Cần Tối Ưu Tối Đa',
    badge: `Cần Tối Ưu · ~${avgFps} FPS`,
    title: 'Khung hình đo được thấp, có thể khựng ở bản đồ rộng',
    desc: `Bài đo đạt trung bình ${avgFps} FPS (1% thấp nhất ${low1Fps} FPS, ~${avgFrameMs} ms/khung). Nếu máy không có card rời, hãy cân nhắc kỹ trước khi tải bộ cài hơn 1 GB.`,
    tips: [
      'Nếu là Laptop Gaming có 2 card đồ họa, trình duyệt có thể đang đo bằng card tiết kiệm điện.',
      'Trên máy cấu hình cơ bản, bật chế độ Tương thích, bề mặt bản đồ phẳng và giảm đèn bản đồ.',
      'Ưu tiên luyện tại Trường bắn (Range) hoặc Aim Rush thay vì các bản đồ lớn.',
    ],
  };
}

function createShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const err = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(err || 'Shader compile error');
  }
  return shader;
}

function createCubeGeometry() {
  const faces = [
    { n: [0, 0, 1], v: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, -1, 1], [1, 1, 1], [-1, 1, 1]] },
    { n: [0, 0, -1], v: [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, -1, -1], [-1, 1, -1], [1, 1, -1]] },
    { n: [0, 1, 0], v: [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, 1], [1, 1, -1], [-1, 1, -1]] },
    { n: [0, -1, 0], v: [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, -1], [1, -1, 1], [-1, -1, 1]] },
    { n: [1, 0, 0], v: [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, -1, 1], [1, 1, -1], [1, 1, 1]] },
    { n: [-1, 0, 0], v: [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, -1, -1], [-1, 1, 1], [-1, 1, -1]] },
  ];
  const out = new Float32Array(36 * 6);
  let idx = 0;
  for (const f of faces) {
    for (const p of f.v) {
      out[idx++] = p[0] * 0.5;
      out[idx++] = p[1] * 0.5;
      out[idx++] = p[2] * 0.5;
      out[idx++] = f.n[0];
      out[idx++] = f.n[1];
      out[idx++] = f.n[2];
    }
  }
  return out;
}

export function initBenchmarkView() {
  const root = document.getElementById('view-benchmark');
  if (!root) {
    return { enter() {}, leave() {} };
  }

  const prefersReducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const tabsWrap = root.querySelector('.bench-tabs');
  const tabs = [...root.querySelectorAll('[data-bench-tab]')];
  const panels = [...root.querySelectorAll('[data-bench-panel]')];

  const viewport = document.getElementById('bench-viewport');
  const phasePill = document.getElementById('bench-phase-pill');
  const resPill = document.getElementById('bench-res-pill');
  const startBtn = document.getElementById('bench-start-btn');
  const startLabel = document.getElementById('bench-start-label');
  const idleHint = document.getElementById('bench-idle-hint');
  const stageCaption = document.getElementById('bench-stage-caption');
  const liveFpsEl = document.getElementById('bench-live-fps');
  const progressEl = document.getElementById('bench-progress');
  const stageItems = [...root.querySelectorAll('[data-bench-stage]')];
  let glCanvas = document.getElementById('bench-gl-canvas');
  const graphCanvas = document.getElementById('bench-graph-canvas');

  const scoreCard = document.getElementById('bench-score-card');
  const gaugeArc = document.getElementById('bench-gauge-arc');
  const scoreValueEl = document.getElementById('bench-score-value');
  const tierBadgeEl = document.getElementById('bench-tier-badge');
  const kpiAvgEl = document.getElementById('bench-kpi-avg');
  const kpiLowEl = document.getElementById('bench-kpi-low');
  const kpiMsEl = document.getElementById('bench-kpi-ms');

  const valOs = document.getElementById('sc-os');
  const valWebgl = document.getElementById('sc-webgl');
  const valGpu = document.getElementById('sc-gpu');
  const valCpuRam = document.getElementById('sc-cpuram');

  const rerunBtn = document.getElementById('bench-rerun-btn');
  const verdictEl = document.getElementById('bench-verdict');
  const verdictBadgeEl = document.getElementById('bench-verdict-badge');
  const verdictTitleEl = document.getElementById('bench-verdict-title');
  const verdictDescEl = document.getElementById('bench-verdict-desc');
  const dualNoteEl = document.getElementById('bench-dual-note');
  const tipsEl = document.getElementById('bench-tips');

  const presetBtns = [...root.querySelectorAll('[data-bench-preset]')];
  const manualVerdictEl = document.getElementById('bench-manual-verdict');
  const manualBadgeEl = document.getElementById('bench-manual-badge');
  const manualTitleEl = document.getElementById('bench-manual-title');
  const manualDescEl = document.getElementById('bench-manual-desc');
  const manualFpsEl = document.getElementById('bench-manual-fps');
  const manualBarEl = document.getElementById('bench-manual-bar');
  const manualTipsEl = document.getElementById('bench-manual-tips');

  let currentInfo = null;
  let refreshHz = null;
  let cancelHzProbe = null;
  let activeBenchStop = null;
  let scoreAnimRaf = 0;
  let initialized = false;
  let fpsHistory = [];

  function replaceGlCanvas() {
    const fresh = glCanvas.cloneNode(false);
    glCanvas.replaceWith(fresh);
    glCanvas = fresh;
    return glCanvas;
  }

  function stopBenchmark() {
    if (activeBenchStop) {
      activeBenchStop();
      activeBenchStop = null;
    }
  }

  function stopScoreAnim() {
    if (scoreAnimRaf) {
      cancelAnimationFrame(scoreAnimRaf);
      scoreAnimRaf = 0;
    }
  }

  function setStageState(activePhaseId, allDone = false) {
    for (const item of stageItems) {
      const id = Number(item.dataset.benchStage);
      if (allDone || id < activePhaseId) {
        item.dataset.state = 'done';
      } else if (id === activePhaseId) {
        item.dataset.state = 'active';
      } else {
        item.dataset.state = 'idle';
      }
    }
  }

  function renderVerdict(container, badge, title, desc, tipsList, data) {
    container.dataset.level = data.level;
    badge.textContent = data.badge;
    title.textContent = data.title;
    desc.textContent = data.desc;
    tipsList.replaceChildren();
    for (const line of data.tips) {
      const li = document.createElement('li');
      li.textContent = line;
      tipsList.append(li);
    }
  }

  function updateCpuRamTile() {
    if (!currentInfo) return;
    const cpuText = currentInfo.cores ? `${currentInfo.cores} luồng` : 'Không rõ CPU';
    const ramText = currentInfo.memory
      ? (currentInfo.memory >= 8 ? 'Từ 8 GB RAM' : `Khoảng ${currentInfo.memory} GB RAM`)
      : 'Chưa rõ RAM';
    const hzText = refreshHz ? `~${refreshHz} Hz` : '';
    valCpuRam.textContent = hzText ? `${cpuText} · ${ramText} · ${hzText}` : `${cpuText} · ${ramText}`;
    resPill.textContent = getScreenLabel(refreshHz);
  }

  function resetGauge() {
    stopScoreAnim();
    scoreCard.dataset.level = 'unknown';
    gaugeArc.style.strokeDasharray = String(GAUGE_CIRCUMFERENCE.toFixed(2));
    gaugeArc.style.strokeDashoffset = String(GAUGE_CIRCUMFERENCE.toFixed(2));
    scoreValueEl.textContent = '—';
    tierBadgeEl.textContent = 'Chưa có điểm đo';
    kpiAvgEl.textContent = '—';
    kpiLowEl.textContent = '—';
    kpiMsEl.textContent = '—';
  }

  function animateGauge(targetScore, level, tierLabel, avgFps, low1Fps, avgMs) {
    stopScoreAnim();
    scoreCard.dataset.level = level;
    tierBadgeEl.textContent = tierLabel;
    kpiAvgEl.textContent = `${avgFps} FPS`;
    kpiLowEl.textContent = `${low1Fps} FPS`;
    kpiMsEl.textContent = `${avgMs} ms`;

    const pct = Math.max(0, Math.min(1, targetScore / 10000));
    const targetOffset = GAUGE_CIRCUMFERENCE * (1 - pct);
    gaugeArc.style.strokeDashoffset = String(targetOffset.toFixed(2));

    if (prefersReducedMotion.matches) {
      scoreValueEl.textContent = targetScore.toLocaleString('vi-VN');
      return;
    }

    const dur = 680;
    const startAt = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - startAt) / dur);
      const eased = 1 - Math.pow(1 - t, 3);
      scoreValueEl.textContent = Math.round(targetScore * eased).toLocaleString('vi-VN');
      if (t < 1) scoreAnimRaf = requestAnimationFrame(tick);
    };
    scoreAnimRaf = requestAnimationFrame(tick);
  }

  function drawGraph(samples = []) {
    if (!graphCanvas) return;
    const ctx = graphCanvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = graphCanvas.getBoundingClientRect();
    const cssW = Math.max(320, Math.round(rect.width || 900));
    const cssH = Math.max(120, Math.round(rect.height || 148));
    if (graphCanvas.width !== Math.round(cssW * dpr) || graphCanvas.height !== Math.round(cssH * dpr)) {
      graphCanvas.width = Math.round(cssW * dpr);
      graphCanvas.height = Math.round(cssH * dpr);
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    // Background
    ctx.fillStyle = '#080d14';
    ctx.fillRect(0, 0, cssW, cssH);

    const padL = 42;
    const padR = 14;
    const padT = 14;
    const padB = 18;
    const plotW = cssW - padL - padR;
    const plotH = cssH - padT - padB;
    const peak = samples.length ? Math.max(...samples) : 0;
    const maxFps = Math.max(165, Math.ceil((peak * 1.15) / 30) * 30);

    const yFor = (fps) => padT + plotH * (1 - Math.min(maxFps, Math.max(0, fps)) / maxFps);

    // Grid lines
    ctx.strokeStyle = 'rgba(243, 245, 247, 0.06)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 3; i++) {
      const y = padT + (plotH / 3) * i;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(cssW - padR, y);
      ctx.stroke();
    }

    // Reference dashed lines
    const drawRef = (fps, color, label) => {
      if (fps > maxFps) return;
      const y = yFor(fps);
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(cssW - padR, y);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = color;
      ctx.font = '600 10px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, padL - 6, y);
    };

    drawRef(144, 'rgba(61, 220, 132, 0.72)', '144');
    drawRef(60, 'rgba(245, 184, 65, 0.78)', '60');

    ctx.fillStyle = 'rgba(127, 141, 157, 0.7)';
    ctx.font = '600 10px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(String(maxFps), padL - 6, padT - 2);
    ctx.textBaseline = 'bottom';
    ctx.fillText('0', padL - 6, padT + plotH + 2);

    if (samples.length < 2) {
      ctx.fillStyle = 'rgba(162, 174, 188, 0.6)';
      ctx.font = '500 12px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Chờ dữ liệu đo — biểu đồ FPS trực tiếp sẽ chạy tại đây', padL + plotW / 2, padT + plotH / 2);
      return;
    }

    const stepX = plotW / Math.max(1, samples.length - 1);

    // Area gradient fill
    const grad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
    grad.addColorStop(0, 'rgba(255, 70, 85, 0.36)');
    grad.addColorStop(1, 'rgba(255, 70, 85, 0.02)');

    ctx.beginPath();
    ctx.moveTo(padL, padT + plotH);
    for (let i = 0; i < samples.length; i++) {
      ctx.lineTo(padL + i * stepX, yFor(samples[i]));
    }
    ctx.lineTo(padL + (samples.length - 1) * stepX, padT + plotH);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Line stroke
    ctx.beginPath();
    for (let i = 0; i < samples.length; i++) {
      const x = padL + i * stepX;
      const y = yFor(samples[i]);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#ff4655';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Latest point dot
    const lastIdx = samples.length - 1;
    const lx = padL + lastIdx * stepX;
    const ly = yFor(samples[lastIdx]);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(lx, ly, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  function switchTab(name, focusTab = false) {
    if (name !== 'auto') stopBenchmark();
    for (const tab of tabs) {
      const selected = tab.dataset.benchTab === name;
      tab.setAttribute('aria-selected', String(selected));
      if (selected && focusTab) tab.focus();
    }
    for (const panel of panels) {
      panel.hidden = panel.dataset.benchPanel !== name;
    }
    if (name === 'auto') drawGraph(fpsHistory);
  }

  function selectPreset(id) {
    const data = PRESET_ADVICE[id] || PRESET_ADVICE.gaming;
    for (const btn of presetBtns) {
      btn.setAttribute('aria-pressed', String(btn.dataset.benchPreset === id));
    }
    renderVerdict(manualVerdictEl, manualBadgeEl, manualTitleEl, manualDescEl, manualTipsEl, data);
    manualFpsEl.textContent = data.fpsRange;
    manualBarEl.style.width = `${data.barPct}%`;
  }

  function runInspect() {
    stopBenchmark();
    currentInfo = inspectDevice();

    valOs.textContent = currentInfo.os.label;
    valWebgl.textContent = currentInfo.hasWebGL2
      ? (currentInfo.gpu.tier === 'software' ? 'Chạy bằng phần mềm' : 'WebGL2 đầy đủ')
      : (currentInfo.hasWebGL1 ? 'Chỉ hỗ trợ 3D cũ' : 'Chưa hỗ trợ');
    valGpu.textContent = currentInfo.gpu.displayName;
    updateCpuRamTile();

    const initial = evaluateInitial(currentInfo);
    renderVerdict(verdictEl, verdictBadgeEl, verdictTitleEl, verdictDescEl, tipsEl, initial);
    dualNoteEl.hidden = !initial.showDualGpuNote;

    viewport.dataset.state = 'idle';
    phasePill.textContent = initial.canBenchmark ? 'Sẵn sàng' : 'Không khả dụng';
    stageCaption.textContent = initial.canBenchmark
      ? 'Bấm bắt đầu để khởi chạy 3 giai đoạn kiểm tra 3D.'
      : 'Thiết bị hiện tại chưa hỗ trợ chạy bài đo 3D trực tiếp.';
    liveFpsEl.textContent = '— FPS';
    progressEl.value = 0;
    progressEl.textContent = '0%';
    setStageState(0, false);
    resetGauge();

    fpsHistory = [];
    drawGraph([]);

    startBtn.disabled = !initial.canBenchmark;
    rerunBtn.disabled = !initial.canBenchmark;
    startLabel.textContent = initial.canBenchmark ? 'Bắt Đầu Chạy Benchmark 3D' : 'Không Thể Chạy Benchmark';
    idleHint.textContent = initial.canBenchmark
      ? 'An toàn 100%, không cần cài đặt. Chạy hoàn toàn ngay trên máy bạn.'
      : 'Bạn vẫn có thể tra cứu nhanh ở tab "Tra Cứu Máy Ở Nhà".';
  }

  function startBenchmark() {
    if (!currentInfo || activeBenchStop || startBtn.disabled) return;

    const targetCanvas = replaceGlCanvas();
    let gl = null;
    try {
      gl = targetCanvas.getContext('webgl2', { powerPreference: 'high-performance', antialias: false });
    } catch {
      gl = null;
    }

    if (!gl) {
      viewport.dataset.state = 'idle';
      phasePill.textContent = 'Lỗi đồ họa 3D';
      stageCaption.textContent = 'Không thể khởi tạo bài đo WebGL2 trên trình duyệt này.';
      return;
    }

    let stopped = false;
    let rafId = 0;
    let program = null;
    let vbo = null;
    let instanceBuf = null;
    let vao = null;
    let completed = false;

    const cleanup = () => {
      if (stopped) return;
      stopped = true;
      if (rafId) cancelAnimationFrame(rafId);
      try {
        if (vao) gl.deleteVertexArray(vao);
        if (vbo) gl.deleteBuffer(vbo);
        if (instanceBuf) gl.deleteBuffer(instanceBuf);
        if (program) gl.deleteProgram(program);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      } catch {}
      startBtn.disabled = false;
      rerunBtn.disabled = false;
      startLabel.textContent = completed ? 'Chạy Lại Benchmark 3D' : 'Bắt Đầu Chạy Benchmark 3D';
      activeBenchStop = null;
    };

    activeBenchStop = cleanup;

    try {
      const vsSource = `#version 300 es
        layout(location=0) in vec3 aPos;
        layout(location=1) in vec3 aNorm;
        layout(location=2) in vec4 aInst;
        uniform float uTime;
        uniform float uAspect;
        uniform float uMotion;
        out vec3 vWorldPos;
        out vec3 vNormal;
        out vec3 vColor;
        out float vAccent;
        void main() {
          float spin = uTime * (0.35 + aInst.w * 0.45) * uMotion + aInst.x * 0.6;
          float c = cos(spin);
          float s = sin(spin);
          vec3 scale = vec3(0.42 + 0.34 * aInst.w, 0.55 + 0.85 * aInst.w, 0.42 + 0.34 * aInst.w);
          vec3 p = aPos * scale;
          vec3 n = aNorm;
          p.xz = mat2(c, -s, s, c) * p.xz;
          n.xz = mat2(c, -s, s, c) * n.xz;
          float bob = sin(uTime * 1.5 * uMotion + aInst.z * 0.8 + aInst.x * 0.5) * 0.42 * uMotion;
          float sway = sin(uTime * 0.55 * uMotion) * 1.8 * uMotion;
          vec3 offset = vec3(aInst.x + sway, aInst.y + bob, aInst.z - 15.5);
          vec3 wp = p + offset;
          vWorldPos = wp;
          vNormal = normalize(n);
          vAccent = step(0.83, aInst.w);
          vec3 slate = vec3(0.12, 0.19, 0.28);
          vec3 crimson = vec3(0.95, 0.26, 0.33);
          vColor = mix(slate, crimson, vAccent);
          float f = 1.48;
          float z = -wp.z;
          gl_Position = vec4((wp.x * f) / uAspect, wp.y * f, (z - 0.2) * 0.036 - 1.0, max(0.1, z));
        }`;

      const fsSource = `#version 300 es
        precision highp float;
        in vec3 vWorldPos;
        in vec3 vNormal;
        in vec3 vColor;
        in float vAccent;
        uniform float uTime;
        uniform int uLights;
        uniform float uMotion;
        out vec4 outColor;
        void main() {
          vec3 n = normalize(vNormal);
          vec3 v = normalize(-vWorldPos);
          vec3 acc = vColor * 0.24 + vAccent * vec3(0.32, 0.05, 0.07);
          for (int i = 0; i < 6; i++) {
            if (i >= uLights) break;
            float fi = float(i);
            float t = uTime * uMotion;
            vec3 lp = vec3(
              sin(t * (1.05 + fi * 0.14) + fi * 1.25) * 8.5,
              2.6 + cos(fi * 1.7 + t * 0.7) * 2.8,
              -13.5 + cos(t * 0.8 + fi * 1.1) * 5.2
            );
            vec3 ldir = lp - vWorldPos;
            float dist = length(ldir);
            ldir /= max(dist, 0.001);
            float att = 1.0 / (1.0 + 0.042 * dist * dist);
            float diff = max(dot(n, ldir), 0.0);
            vec3 h = normalize(ldir + v);
            float spec = pow(max(dot(n, h), 0.0), 28.0) * 0.55;
            vec3 lc = (i == 0 || i == 3)
              ? vec3(1.0, 0.27, 0.34)
              : ((i == 1 || i == 4) ? vec3(0.72, 0.86, 1.0) : vec3(0.95, 0.72, 0.38));
            acc += (vColor * diff + spec) * lc * att * 3.1;
          }
          float fogDist = clamp((-vWorldPos.z - 8.0) / 36.0, 0.0, 1.0);
          vec3 fogColor = vec3(0.032, 0.05, 0.076);
          outColor = vec4(mix(acc, fogColor, fogDist * 0.75), 1.0);
        }`;

      const vs = createShader(gl, gl.VERTEX_SHADER, vsSource);
      const fs = createShader(gl, gl.FRAGMENT_SHADER, fsSource);
      program = gl.createProgram();
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error('Shader link failed');
      }

      const cube = createCubeGeometry();
      const inst = new Float32Array(MAX_INSTANCES * 4);
      for (let i = 0; i < MAX_INSTANCES; i++) {
        const col = i % 30;
        const row = Math.floor(i / 30);
        const layer = Math.floor(row / 8);
        inst[i * 4 + 0] = (col - 14.5) * 0.92 + (layer % 2) * 0.45;
        inst[i * 4 + 1] = ((row % 8) - 3.5) * 0.95;
        inst[i * 4 + 2] = -layer * 3.8 + (col % 3) * 0.75;
        inst[i * 4 + 3] = ((i * 37 + 13) % 100) / 100;
      }

      vao = gl.createVertexArray();
      gl.bindVertexArray(vao);

      vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, cube, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);

      instanceBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuf);
      gl.bufferData(gl.ARRAY_BUFFER, inst, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 16, 0);
      gl.vertexAttribDivisor(2, 1);

      gl.viewport(0, 0, targetCanvas.width, targetCanvas.height);
      gl.enable(gl.DEPTH_TEST);
      gl.clearColor(0.032, 0.05, 0.076, 1);
      gl.useProgram(program);

      const uTime = gl.getUniformLocation(program, 'uTime');
      const uAspect = gl.getUniformLocation(program, 'uAspect');
      const uLights = gl.getUniformLocation(program, 'uLights');
      const uMotion = gl.getUniformLocation(program, 'uMotion');
      gl.uniform1f(uAspect, targetCanvas.width / targetCanvas.height);
      gl.uniform1f(uMotion, prefersReducedMotion.matches ? 0.16 : 1.0);

      fpsHistory = [];
      drawGraph([]);
      resetGauge();
      viewport.dataset.state = 'running';
      startBtn.disabled = true;
      rerunBtn.disabled = true;
      startLabel.textContent = 'Đang Chạy Benchmark...';
      progressEl.value = 0;
      progressEl.textContent = '0%';
      setStageState(1, false);
      phasePill.textContent = BENCH_PHASES[0].label;
      stageCaption.textContent = 'Đang khởi động mô phỏng ánh sáng và địa hình 3D...';
      liveFpsEl.textContent = '— FPS';

      const deltas = [];
      let frames = 0;
      let startAt = 0;
      let prevAt = 0;
      let lastHudAt = 0;
      let recentDeltas = [];
      let currentPhaseId = 1;

      const step = (now) => {
        if (stopped) return;
        if (!startAt) {
          startAt = now;
          prevAt = now;
          lastHudAt = now;
        }
        const dt = now - prevAt;
        prevAt = now;
        frames++;

        const elapsed = now - startAt;
        let acc = 0;
        let activePhase = BENCH_PHASES[BENCH_PHASES.length - 1];
        for (const phase of BENCH_PHASES) {
          acc += phase.durationMs;
          if (elapsed < acc) {
            activePhase = phase;
            break;
          }
        }

        if (activePhase.id !== currentPhaseId) {
          currentPhaseId = activePhase.id;
          setStageState(currentPhaseId, false);
          phasePill.textContent = activePhase.label;
          stageCaption.textContent = activePhase.id === 2
            ? `Đang tăng tải đa mục tiêu (${activePhase.instances} khối 3D, ${activePhase.lights} nguồn sáng)...`
            : `Đang ép tải cực đại (${activePhase.instances} khối 3D, ${activePhase.lights} nguồn sáng)...`;
        }

        if (frames > 4 && dt > 0 && dt < 250) {
          deltas.push(dt);
          recentDeltas.push(dt);
        }

        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniform1f(uTime, (elapsed * 0.001) * activePhase.speed);
        gl.uniform1i(uLights, activePhase.lights);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, activePhase.instances);

        const pct = Math.min(100, Math.round((elapsed / TOTAL_DURATION_MS) * 100));
        progressEl.value = pct;
        progressEl.textContent = `${pct}%`;

        if (now - lastHudAt >= 120 && recentDeltas.length > 0) {
          lastHudAt = now;
          const rSum = recentDeltas.reduce((a, b) => a + b, 0);
          const rollingFps = Math.max(1, Math.round(1000 / (rSum / recentDeltas.length)));
          recentDeltas = [];
          liveFpsEl.textContent = `${rollingFps} FPS`;
          fpsHistory.push(rollingFps);
          if (fpsHistory.length > 64) fpsHistory.shift();
          drawGraph(fpsHistory);
        }

        if (elapsed >= TOTAL_DURATION_MS && (deltas.length >= 4 || elapsed >= TOTAL_DURATION_MS + 2000)) {
          const total = deltas.reduce((a, b) => a + b, 0);
          const avgFrameMsRaw = total / deltas.length;
          const avgFrameMs = avgFrameMsRaw.toFixed(1);
          const avgFps = Math.max(1, Math.round(1000 / avgFrameMsRaw));
          const sorted = [...deltas].sort((a, b) => b - a);
          const worstSlice = sorted.slice(0, Math.max(1, Math.ceil(sorted.length * 0.05)));
          const worstAvg = worstSlice.reduce((a, b) => a + b, 0) / worstSlice.length;
          const low1Fps = Math.max(1, Math.round(1000 / worstAvg));

          completed = true;
          cleanup();
          viewport.dataset.state = 'done';
          setStageState(3, true);
          progressEl.value = 100;
          progressEl.textContent = '100%';
          phasePill.textContent = 'Hoàn tất 3/3 giai đoạn';
          stageCaption.textContent = `Hoàn tất: trung bình ${avgFps} FPS · 1% thấp nhất ${low1Fps} FPS · độ trễ ${avgFrameMs} ms.`;
          liveFpsEl.textContent = `${avgFps} FPS`;

          if (fpsHistory.length < 2) {
            fpsHistory.push(avgFps, avgFps);
          }
          drawGraph(fpsHistory);

          const result = computeBenchmarkResult(currentInfo, refreshHz, avgFps, low1Fps, avgFrameMs);
          animateGauge(result.score, result.level, result.tierLabel, avgFps, low1Fps, avgFrameMs);
          renderVerdict(verdictEl, verdictBadgeEl, verdictTitleEl, verdictDescEl, tipsEl, result);
          return;
        }

        rafId = requestAnimationFrame(step);
      };

      rafId = requestAnimationFrame(step);
    } catch {
      cleanup();
      viewport.dataset.state = 'idle';
      phasePill.textContent = 'Không hoàn tất';
      stageCaption.textContent = 'Trình duyệt không hoàn tất được bài đo 3D.';
    }
  }

  for (const tab of tabs) {
    tab.addEventListener('click', () => switchTab(tab.dataset.benchTab));
  }

  if (tabsWrap) {
    tabsWrap.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      const idx = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
      if (idx === -1) return;
      const next = tabs[(idx + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
      switchTab(next.dataset.benchTab, true);
    });
  }

  for (const btn of presetBtns) {
    btn.addEventListener('click', () => selectPreset(btn.dataset.benchPreset));
  }

  startBtn?.addEventListener('click', startBenchmark);
  rerunBtn?.addEventListener('click', () => {
    runInspect();
    if (!startBtn.disabled) startBenchmark();
  });

  window.addEventListener('resize', () => {
    if (!root.hidden && panels[0] && !panels[0].hidden) {
      drawGraph(fpsHistory);
    }
  });

  return {
    enter() {
      if (!initialized) {
        initialized = true;
        selectPreset('gaming');
        runInspect();
        switchTab(currentInfo.os.isWindows ? 'auto' : 'manual');
        if (cancelHzProbe) cancelHzProbe();
        cancelHzProbe = estimateRefreshRate((hz) => {
          refreshHz = hz;
          updateCpuRamTile();
        });
      } else {
        if (refreshHz === null && !cancelHzProbe) {
          cancelHzProbe = estimateRefreshRate((hz) => {
            refreshHz = hz;
            updateCpuRamTile();
          });
        }
        drawGraph(fpsHistory);
      }
      const activePanel = panels.find((p) => !p.hidden);
      if (activePanel?.dataset.benchPanel === 'manual') {
        const manualHeading = activePanel.querySelector('h2');
        if (manualHeading) {
          manualHeading.setAttribute('tabindex', '-1');
          manualHeading.focus({ preventScroll: true });
        }
      } else {
        document.getElementById('bench-heading')?.focus({ preventScroll: true });
      }
    },
    leave() {
      stopBenchmark();
      stopScoreAnim();
      if (cancelHzProbe) {
        cancelHzProbe();
        cancelHzProbe = null;
      }
    },
  };
}
