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

const PRESET_ADVICE = {
  gaming: {
    level: 'great',
    badge: 'Chạy Rất Mượt',
    title: 'PC hoặc Laptop Gaming đáp ứng rất tốt',
    desc: 'Card đồ họa rời đủ sức chạy mượt ở mức thiết lập tiêu chuẩn với khung hình cao và ổn định.',
    tips: [
      'Sau khi cài, giữ cài đặt hình ảnh mặc định để tận hưởng đầy đủ hiệu ứng.',
      'Nên đặt giới hạn khung hình khớp tần số quét màn hình để chuột ổn định nhất.',
      'Nếu là Laptop Gaming, nên cắm sạc và chọn chế độ hiệu năng cao khi tập.',
      'Đảm bảo ổ đĩa còn trống tối thiểu khoảng 3 GB trước khi tải bộ cài.',
    ],
  },
  'office-new': {
    level: 'good',
    badge: 'Chạy Ổn — Nên Bật Tối Ưu',
    title: 'Laptop văn phòng đời mới chơi ổn định khi chỉnh nhẹ',
    desc: 'Các máy văn phòng dùng chip Intel Core i5/i7 đời mới hoặc Ryzen 5/7 có thể chơi mượt Vaim khi bật các tùy chọn giảm tải nhẹ.',
    tips: [
      'Vào Cài đặt > Hình ảnh, chọn chế độ Tương thích để tắt bớt hiệu ứng nặng.',
      'Bật bề mặt bản đồ đơn giản và giảm đèn bản đồ để tăng khung hình.',
      'Đóng bớt các tab trình duyệt hoặc ứng dụng nặng đang chạy nền khi tập.',
      'Đảm bảo ổ đĩa còn trống tối thiểu khoảng 3 GB trước khi tải bộ cài.',
    ],
  },
  'office-old': {
    level: 'weak',
    badge: 'Máy Hơi Yếu — Chơi Mức Cơ Bản',
    title: 'Máy văn phòng cũ chỉ phù hợp bài tập nhẹ',
    desc: 'Máy văn phòng đời cũ không có card đồ họa rời có thể bị tụt khung hình ở các bản đồ rộng nhiều chi tiết.',
    tips: [
      'Cân nhắc kỹ trước khi tải bộ cài hơn 1 GB; nên thử trước các bài Trường bắn hoặc Aim Rush.',
      'Bắt buộc chuyển sang chế độ Tương thích, tắt khử răng cưa và dùng bề mặt bản đồ đơn giản.',
      'Nếu muốn chắc chắn hơn, hãy mở lại trang web này trực tiếp trên máy đó để đo thử trong 3 giây.',
      'Đảm bảo ổ đĩa còn trống tối thiểu khoảng 3 GB trước khi cài đặt.',
    ],
  },
  unsure: {
    level: 'unknown',
    badge: 'Cần Đo Trực Tiếp Trên Máy',
    title: 'Chưa rõ cấu hình máy tính ở nhà',
    desc: 'Mỗi dòng máy có sức mạnh đồ họa khác nhau dù tên máy giống nhau. Cách chính xác nhất là kiểm tra trực tiếp trên chiếc máy bạn dự định cài Vaim.',
    tips: [
      'Mở đúng đường dẫn trang web này trên máy tính Windows của bạn.',
      'Nhấn Kiểm Tra Cấu Hình rồi chọn Đo Thử Độ Mượt 3D trong 3 giây.',
      'Hệ thống sẽ đo tốc độ khung hình thực tế trước khi bạn mất thời gian tải bộ cài.',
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
    .replace(/\(R\)|\(TM\)|™|®/gi, '')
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
  };
}

function evaluateInitial(info) {
  if (!info.os.isWindows) {
    return {
      level: 'unsupported',
      badge: 'Chưa Hỗ Trợ Thiết Bị Này',
      title: `Bạn đang dùng ${info.os.label}`,
      desc: 'Ứng dụng Vaim hiện chỉ cài đặt và chạy trên máy tính Windows 10 hoặc Windows 11. Nếu bạn muốn xem cấu hình máy tính Windows ở nhà, hãy chuyển sang mục "Chọn máy ở nhà" ở trên.',
      tips: [
        'Hãy mở trang này trên máy tính Windows của bạn để đo tự động chính xác nhất.',
        'Hoặc chọn nhanh nhóm cấu hình máy ở nhà ngay ở tab bên cạnh để xem đánh giá.',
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
        ? 'Trình duyệt đang dựng hình bằng phần mềm thay vì chip đồ họa, nên vào game sẽ rất giật hoặc không mở được.'
        : 'Trình duyệt không nhận diện được khả năng đồ họa 3D cần thiết để chạy Vaim.',
      tips: [
        'Kiểm tra lại xem bạn đã cài đủ driver card màn hình cho Windows chưa.',
        'Trong cài đặt trình duyệt, hãy bật lại tùy chọn Tăng tốc phần cứng (Hardware Acceleration).',
        'Nếu vẫn báo lỗi này, máy hiện tại chưa phù hợp để tải bản cài đặt hơn 1 GB.',
      ],
      canBenchmark: false,
      showDualGpuNote: false,
    };
  }

  if (info.gpu.tier === 'unknown') {
    return {
      level: 'unknown',
      badge: 'Cần Đo Độ Mượt 3D (3 Giây)',
      title: 'Trình duyệt đang ẩn tên card đồ họa',
      desc: 'Máy bạn có hỗ trợ đồ họa 3D nhưng trình duyệt đang ẩn thông tin card (thường gặp trên Firefox hoặc Brave). Hãy bấm "Đo Thử Độ Mượt 3D" bên dưới để kiểm tra sức mạnh thực tế.',
      tips: [
        'Bấm nút Đo Thử Độ Mượt 3D ngay bên dưới để máy tự chạy thử trong 3 giây.',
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
        badge: 'Chạy Ổn — CPU Hơi Ít Luồng',
        title: 'Card đồ họa mạnh nhưng CPU ít luồng xử lý',
        desc: 'Đồ họa của máy rất tốt, tuy nhiên CPU ít luồng có thể hơi khựng khi nhiều bot xuất hiện cùng lúc. Bấm đo thử 3D để kiểm tra kỹ hơn.',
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
      badge: 'Chạy Rất Mượt',
      title: 'Máy tính của bạn đáp ứng rất tốt Vaim',
      desc: 'Hệ điều hành, đồ họa 3D và phần cứng đều đạt ngưỡng khuyến nghị. Bạn có thể tự tin tải về và luyện tập ở chất lượng mặc định.',
      tips: [
        'Đặt giới hạn khung hình khớp tần số quét màn hình trong Cài đặt > Hình ảnh để chuột mượt nhất.',
        'Có thể bấm thêm Đo Thử Độ Mượt 3D bên dưới để xem tốc độ khung hình thực tế.',
        'Đảm bảo ổ đĩa còn trống tối thiểu khoảng 3 GB trước khi cài đặt.',
      ],
      canBenchmark: true,
      showDualGpuNote: false,
    };
  }

  // Office / integrated GPU
  const veryWeak = (info.memory && info.memory <= 4) || (info.cores && info.cores <= 2);
  if (veryWeak) {
    return {
      level: 'weak',
      badge: 'Máy Hơi Yếu — Cần Tối Ưu Tối Đa',
      title: 'Đồ họa văn phòng kèm CPU hoặc RAM thấp',
      desc: 'Máy vẫn mở được Vaim nhưng có thể giật ở những bản đồ lớn. Bạn nên chạy bài đo 3D bên dưới trong 3 giây để quyết định trước khi tải hơn 1 GB.',
      tips: [
        'Sau khi cài, vào Cài đặt > Hình ảnh chọn ngay chế độ Tương thích.',
        'Bật bề mặt bản đồ đơn giản, giảm đèn bản đồ và tắt khử răng cưa.',
        'Đảm bảo ổ đĩa còn trống tối thiểu khoảng 3 GB.',
      ],
      canBenchmark: true,
      showDualGpuNote: true,
    };
  }

  return {
    level: 'good',
    badge: 'Chạy Ổn — Nên Bật Tối Ưu',
    title: 'Máy văn phòng chơi ổn định khi chỉnh nhẹ',
    desc: 'Máy sử dụng đồ họa tích hợp hoặc card phổ thông. Vaim vẫn chạy mượt khi bạn bật chế độ tối ưu dành cho máy văn phòng bên trong ứng dụng.',
    tips: [
      'Sau khi cài, vào Cài đặt > Hình ảnh chọn chế độ Tương thích.',
      'Giảm ánh sáng bản đồ và chọn bề mặt bản đồ đơn giản để khung hình ổn định hơn.',
      'Bấm Đo Thử Độ Mượt 3D bên dưới để xem trước FPS thực tế của máy.',
    ],
    canBenchmark: true,
    showDualGpuNote: true,
  };
}

function evaluateBenchmark(info, avgFps, low1Fps) {
  if (avgFps >= 55 && low1Fps >= 38) {
    if (info.gpu.tier === 'low') {
      return {
        level: 'good',
        badge: `Chạy Ổn — Đạt ~${avgFps} FPS`,
        title: 'Đồ họa tích hợp của máy xử lý khá mượt',
        desc: `Bài đo 3D đạt trung bình ${avgFps} FPS (khung hình thấp nhất vẫn giữ ở ${low1Fps} FPS). Khi bật chế độ tối ưu trong Vaim, trải nghiệm luyện tập sẽ rất ổn định.`,
        tips: [
          'Sau khi cài, chọn chế độ Tương thích trong Cài đặt > Hình ảnh để giữ FPS ổn định ở bản đồ rộng.',
          'Đặt giới hạn FPS khớp màn hình để độ nhạy chuột đều tay nhất.',
          'Đảm bảo ổ đĩa còn trống tối thiểu khoảng 3 GB.',
        ],
      };
    }
    return {
      level: 'great',
      badge: `Chạy Rất Mượt — Đạt ~${avgFps} FPS`,
      title: 'Hiệu năng 3D thực tế rất tốt',
      desc: `Bài đo 3D đạt trung bình ${avgFps} FPS và giữ ổn định ngay cả lúc tải nặng (1% thấp nhất đạt ${low1Fps} FPS). Bạn hoàn toàn yên tâm tải Vaim về sử dụng.`,
      tips: [
        'Giữ cài đặt đồ họa mặc định và chọn giới hạn FPS khớp màn hình.',
        'Đảm bảo ổ đĩa còn trống tối thiểu khoảng 3 GB trước khi cài đặt.',
      ],
    };
  }

  if (avgFps >= 35) {
    return {
      level: 'good',
      badge: `Chạy Ổn Khi Tối Ưu — Đạt ~${avgFps} FPS`,
      title: 'Máy chơi ổn ở mức thiết lập nhẹ',
      desc: `Bài đo 3D đạt trung bình ${avgFps} FPS (mức thấp nhất ${low1Fps} FPS). Máy đáp ứng tốt khi bạn giảm nhẹ các hiệu ứng ánh sáng và bề mặt trong Vaim.`,
      tips: [
        'Vào Cài đặt > Hình ảnh: chọn chế độ Tương thích, tắt khử răng cưa và dùng bề mặt bản đồ đơn giản.',
        'Đóng bớt các cửa sổ trình duyệt hoặc phần mềm nặng khi vào luyện tập.',
        'Nếu dùng Laptop có card rời, hãy kiểm tra mục lưu ý bên dưới.',
      ],
    };
  }

  return {
    level: 'weak',
    badge: `Máy Hơi Yếu — Chỉ Đạt ~${avgFps} FPS`,
    title: 'Khung hình đo được thấp, có thể bị giật khi chơi',
    desc: `Bài đo 3D chỉ đạt ${avgFps} FPS (mức thấp nhất ${low1Fps} FPS). Nếu bạn dùng máy văn phòng cũ không có card rời, hãy cân nhắc kỹ trước khi tải bộ cài hơn 1 GB.`,
    tips: [
      'Nếu là Laptop Gaming có 2 card đồ họa, trình duyệt có thể đang chạy bằng card tiết kiệm điện thay vì card rời.',
      'Nếu đây là máy văn phòng đời cũ, hãy thử tắt bớt ứng dụng nền hoặc bật chế độ Tương thích ở mức nhẹ nhất trong Vaim.',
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
    throw new Error(err || 'Shader error');
  }
  return shader;
}

function createCubeGeometry() {
  // 36 vertices with position (3) + normal (3)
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

export function initSysCheck({ closeTopLayer }) {
  const dialog = document.getElementById('sys-check-dialog');
  if (!dialog) return;

  const closeBtn = document.getElementById('syscheck-close');
  const tabs = [...dialog.querySelectorAll('[data-syscheck-tab]')];
  const panels = [...dialog.querySelectorAll('[data-syscheck-panel]')];

  const verdictEl = document.getElementById('syscheck-verdict');
  const badgeEl = document.getElementById('syscheck-badge');
  const titleEl = document.getElementById('syscheck-verdict-title');
  const descEl = document.getElementById('syscheck-verdict-desc');
  const tipsEl = document.getElementById('syscheck-tips');

  const valOs = document.getElementById('sc-os');
  const valWebgl = document.getElementById('sc-webgl');
  const valGpu = document.getElementById('sc-gpu');
  const valCpuRam = document.getElementById('sc-cpuram');

  const benchBox = document.getElementById('syscheck-bench');
  const benchBtn = document.getElementById('syscheck-bench-btn');
  const benchStatus = document.getElementById('syscheck-bench-status');
  const benchFill = document.getElementById('syscheck-bench-fill');
  const benchNote = document.getElementById('syscheck-dual-note');
  let canvas = document.getElementById('syscheck-canvas');
  const rerunBtn = document.getElementById('syscheck-rerun');

  function replaceCanvas() {
    const fresh = canvas.cloneNode(false);
    canvas.replaceWith(fresh);
    canvas = fresh;
    return canvas;
  }

  const presetBtns = [...dialog.querySelectorAll('[data-syscheck-preset]')];
  const manualVerdictEl = document.getElementById('syscheck-manual-verdict');
  const manualBadgeEl = document.getElementById('syscheck-manual-badge');
  const manualTitleEl = document.getElementById('syscheck-manual-title');
  const manualDescEl = document.getElementById('syscheck-manual-desc');
  const manualTipsEl = document.getElementById('syscheck-manual-tips');

  let currentInfo = null;
  let activeBenchStop = null;
  let initializedPreset = false;

  function stopBenchmark() {
    if (activeBenchStop) {
      activeBenchStop();
      activeBenchStop = null;
    }
  }

  function switchTab(name) {
    if (name !== 'auto') stopBenchmark();
    for (const tab of tabs) {
      tab.setAttribute('aria-selected', String(tab.dataset.syscheckTab === name));
    }
    for (const panel of panels) {
      panel.hidden = panel.dataset.syscheckPanel !== name;
    }
  }

  function renderVerdict(container, badge, title, desc, tipsList, result) {
    container.dataset.level = result.level;
    badge.textContent = result.badge;
    title.textContent = result.title;
    desc.textContent = result.desc;
    tipsList.replaceChildren();
    for (const line of result.tips) {
      const li = document.createElement('li');
      li.textContent = line;
      tipsList.append(li);
    }
  }

  function selectPreset(id) {
    const data = PRESET_ADVICE[id] || PRESET_ADVICE.gaming;
    for (const btn of presetBtns) {
      btn.setAttribute('aria-pressed', String(btn.dataset.syscheckPreset === id));
    }
    renderVerdict(manualVerdictEl, manualBadgeEl, manualTitleEl, manualDescEl, manualTipsEl, data);
  }

  function runCheck() {
    stopBenchmark();
    currentInfo = inspectDevice();

    valOs.textContent = currentInfo.os.label;
    valWebgl.textContent = currentInfo.hasWebGL2
      ? (currentInfo.gpu.tier === 'software' ? 'Chạy bằng phần mềm' : 'Hỗ trợ đầy đủ')
      : (currentInfo.hasWebGL1 ? 'Chỉ có 3D đời cũ' : 'Chưa hỗ trợ');
    valGpu.textContent = currentInfo.gpu.displayName;

    const cpuText = currentInfo.cores ? `${currentInfo.cores} luồng` : 'Không rõ CPU';
    const ramText = currentInfo.memory
      ? (currentInfo.memory >= 8 ? 'Từ 8 GB RAM' : `Khoảng ${currentInfo.memory} GB RAM`)
      : 'Chưa rõ RAM';
    valCpuRam.textContent = `${cpuText} · ${ramText}`;

    const initial = evaluateInitial(currentInfo);
    renderVerdict(verdictEl, badgeEl, titleEl, descEl, tipsEl, initial);

    benchBox.hidden = !initial.canBenchmark;
    benchNote.hidden = !initial.showDualGpuNote;
    canvas.hidden = true;
    benchFill.style.width = '0%';
    benchStatus.textContent = 'Chưa đo — bấm nút bên cạnh để chạy thử cảnh 3D nhẹ trong 3 giây.';
    benchBtn.disabled = false;
    benchBtn.textContent = 'Đo Thử Độ Mượt 3D';
  }

  function startBenchmark() {
    if (!currentInfo || activeBenchStop) return;

    const targetCanvas = replaceCanvas();
    const gl = targetCanvas.getContext('webgl2', { powerPreference: 'high-performance', antialias: false });
    if (!gl) {
      benchStatus.textContent = 'Không thể khởi tạo bài đo 3D trên trình duyệt này.';
      return;
    }

    let stopped = false;
    let rafId = 0;
    let program = null;
    let vbo = null;
    let instanceBuf = null;
    let vao = null;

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
      benchBtn.disabled = false;
      benchBtn.textContent = 'Đo Lại Độ Mượt 3D';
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
        out vec3 vWorldPos;
        out vec3 vNormal;
        out vec3 vColor;
        void main() {
          float angle = uTime * (0.4 + aInst.w * 0.5) + aInst.x;
          float c = cos(angle);
          float s = sin(angle);
          vec3 p = aPos * (0.45 + 0.35 * aInst.w);
          vec3 n = aNorm;
          p.xz = mat2(c, -s, s, c) * p.xz;
          n.xz = mat2(c, -s, s, c) * n.xz;
          vec3 offset = vec3(aInst.x, aInst.y + sin(uTime * 1.4 + aInst.z) * 0.35, aInst.z - 16.0);
          vec3 wp = p + offset;
          vWorldPos = wp;
          vNormal = normalize(n);
          vColor = mix(vec3(0.14, 0.21, 0.30), vec3(0.95, 0.27, 0.33), step(0.84, aInst.w));
          float f = 1.45;
          float z = -wp.z;
          gl_Position = vec4((wp.x * f) / uAspect, wp.y * f, (z - 0.2) * 0.04 - 1.0, max(0.1, z));
        }`;

      const fsSource = `#version 300 es
        precision highp float;
        in vec3 vWorldPos;
        in vec3 vNormal;
        in vec3 vColor;
        uniform float uTime;
        out vec4 outColor;
        void main() {
          vec3 n = normalize(vNormal);
          vec3 v = normalize(-vWorldPos);
          vec3 acc = vColor * 0.22;
          for (int i = 0; i < 4; i++) {
            float fi = float(i);
            vec3 lp = vec3(sin(uTime * 1.2 + fi * 1.57) * 7.5, 2.5 + cos(fi) * 2.0, -14.0 + cos(uTime + fi) * 4.5);
            vec3 ldir = lp - vWorldPos;
            float dist = length(ldir);
            ldir /= max(dist, 0.001);
            float att = 1.0 / (1.0 + 0.05 * dist * dist);
            float diff = max(dot(n, ldir), 0.0);
            vec3 h = normalize(ldir + v);
            float spec = pow(max(dot(n, h), 0.0), 24.0) * 0.45;
            vec3 lc = (i == 0) ? vec3(1.0, 0.28, 0.34) : vec3(0.75, 0.85, 0.96);
            acc += (vColor * diff + spec) * lc * att * 2.8;
          }
          outColor = vec4(acc, 1.0);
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
        throw new Error('Link failed');
      }

      const INSTANCE_COUNT = 480;
      const cube = createCubeGeometry();
      const inst = new Float32Array(INSTANCE_COUNT * 4);
      for (let i = 0; i < INSTANCE_COUNT; i++) {
        const col = i % 24;
        const row = Math.floor(i / 24);
        inst[i * 4 + 0] = (col - 11.5) * 0.95;
        inst[i * 4 + 1] = ((row % 10) - 4.5) * 0.85;
        inst[i * 4 + 2] = -Math.floor(row / 10) * 4.2 + (col % 3) * 0.7;
        inst[i * 4 + 3] = ((i * 37) % 100) / 100;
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

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.enable(gl.DEPTH_TEST);
      gl.clearColor(0.043, 0.067, 0.094, 1);
      gl.useProgram(program);
      const uTime = gl.getUniformLocation(program, 'uTime');
      const uAspect = gl.getUniformLocation(program, 'uAspect');
      gl.uniform1f(uAspect, canvas.width / canvas.height);

      canvas.hidden = false;
      benchBtn.disabled = true;
      benchBtn.textContent = 'Đang Đo...';
      benchStatus.textContent = 'Đang dựng cảnh 3D thử tải (khoảng 2,5 giây)...';
      benchFill.style.width = '4%';

      const DURATION_MS = 2500;
      const deltas = [];
      let frames = 0;
      let startAt = 0;
      let prevAt = 0;

      const step = (now) => {
        if (stopped) return;
        if (!startAt) {
          startAt = now;
          prevAt = now;
        }
        const dt = now - prevAt;
        prevAt = now;
        frames++;
        if (frames > 4 && dt > 0 && dt < 250) {
          deltas.push(dt);
        }

        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniform1f(uTime, (now - startAt) * 0.001);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, INSTANCE_COUNT);

        const elapsed = now - startAt;
        const pct = Math.min(100, Math.round((elapsed / DURATION_MS) * 100));
        benchFill.style.width = `${pct}%`;

        if (elapsed >= DURATION_MS && deltas.length >= 10) {
          const total = deltas.reduce((a, b) => a + b, 0);
          const avgFps = Math.max(1, Math.round(1000 / (total / deltas.length)));
          const sorted = [...deltas].sort((a, b) => b - a);
          const worstSlice = sorted.slice(0, Math.max(1, Math.ceil(sorted.length * 0.05)));
          const worstAvg = worstSlice.reduce((a, b) => a + b, 0) / worstSlice.length;
          const low1Fps = Math.max(1, Math.round(1000 / worstAvg));

          cleanup();
          benchFill.style.width = '100%';
          benchStatus.textContent = `Hoàn tất: trung bình ~${avgFps} FPS (ổn định thấp nhất ~${low1Fps} FPS).`;
          const updated = evaluateBenchmark(currentInfo, avgFps, low1Fps);
          renderVerdict(verdictEl, badgeEl, titleEl, descEl, tipsEl, updated);
          return;
        }
        rafId = requestAnimationFrame(step);
      };

      rafId = requestAnimationFrame(step);
    } catch {
      cleanup();
      benchStatus.textContent = 'Trình duyệt không hoàn tất được bài đo 3D.';
    }
  }

  function openChecker() {
    dialog.removeAttribute('data-closing');
    runCheck();
    if (!initializedPreset) {
      selectPreset('gaming');
      initializedPreset = true;
    }
    switchTab(currentInfo.os.isWindows ? 'auto' : 'manual');
    dialog.showModal();
  }

  for (const trigger of document.querySelectorAll('[data-open-syscheck]')) {
    trigger.addEventListener('click', openChecker);
  }

  for (const tab of tabs) {
    tab.addEventListener('click', () => switchTab(tab.dataset.syscheckTab));
  }

  for (const btn of presetBtns) {
    btn.addEventListener('click', () => selectPreset(btn.dataset.syscheckPreset));
  }

  benchBtn?.addEventListener('click', startBenchmark);
  rerunBtn?.addEventListener('click', () => {
    runCheck();
    if (!benchBox.hidden) startBenchmark();
  });
  closeBtn?.addEventListener('click', () => {
    stopBenchmark();
    closeTopLayer(dialog);
  });

  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    stopBenchmark();
    closeTopLayer(dialog);
  });

  dialog.addEventListener('close', () => {
    stopBenchmark();
    dialog.returnValue = '';
  });
}
