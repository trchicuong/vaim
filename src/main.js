import './styles/tokens.css';
import './styles/base.css';
import './styles/sections.css';
import './styles/components.css';

/* 1. Fallback Scroll Progress Indicator & Entry Reveals (only if native scroll-driven CSS is unsupported) */
const prefersReducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

if (!CSS.supports('animation-timeline', 'scroll()') && !prefersReducedMotion.matches) {
  const progressBar = document.querySelector('#scroll-progress');
  const updateProgress = () => {
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;
    const ratio = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
    if (progressBar) progressBar.style.transform = `scaleX(${ratio})`;
  };
  updateProgress();
  window.addEventListener('scroll', updateProgress, { passive: true });
}

if (!CSS.supports('(animation-timeline: view()) and (animation-range: entry)') && !prefersReducedMotion.matches) {
  const reveals = document.querySelectorAll('.reveal');
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.12 }
  );
  for (const el of reveals) {
    el.classList.add('reveal-pending');
    io.observe(el);
  }
}

/* 2. Responsive Navbar Toggle */
const header = document.getElementById('top-header');
const navToggle = document.getElementById('nav-toggle');
const primaryNav = document.getElementById('primary-nav');

if (header && navToggle && primaryNav) {
  navToggle.addEventListener('click', () => {
    const open = header.classList.toggle('is-open');
    navToggle.setAttribute('aria-expanded', String(open));
  });
  primaryNav.addEventListener('click', (event) => {
    if (event.target.closest('a') && header.classList.contains('is-open')) {
      header.classList.remove('is-open');
      navToggle.setAttribute('aria-expanded', 'false');
    }
  });
}

/* 3. Interactive Map Inspector */
const MAPS = [
  { id: 'ascent', name: 'Ascent', badge: 'Pre-aim & Retake', drills: '16 bài — A Main, Mid Market, B Site', tech: 'Bản đồ 2 site tiêu chuẩn', desc: 'Luyện kiểm soát Mid, kiểm tra góc B Main / Market và retake A Site từ Heaven hoặc Tree.' },
  { id: 'sunset', name: 'Sunset', badge: 'Chống Flash & Swing', drills: '15 bài — Mid Top, Market, A/B Retake', tech: 'Phản xạ Flash & Giữ Site', desc: 'Bao gồm các bài chống flash từ đối thủ, kiểm tra cầu thang Mid và giữ B Site trước bot đẩy site.' },
  { id: 'triad', name: 'Haven', badge: '3 Bombsite', drills: '13 bài — A Long, C Long Op, Mid Window', tech: 'Tối ưu tầm nhìn đường dài', desc: 'Luyện giữ góc xa với Operator tại A Long / C Long và xử lý những pha peek bất ngờ ở Mid Window.' },
  { id: 'duality', name: 'Bind', badge: 'Teleporter & Hookah', drills: '6 bài — A Short, Showers, Hookah, B Long', tech: 'Góc hẹp & Cổng dịch chuyển', desc: 'Tập clear từng góc hẹp tại Showers, Hookah, Lamps và phản xạ trade kill khi đẩy B Long hoặc A Short.' },
  { id: 'bonsai', name: 'Split', badge: 'Dây đu dọc', drills: '15 bài — Mid Mail, A Ramp, B Heaven', tech: 'Có dây đu dọc (Zipline)', desc: 'Thực hành clear các góc chênh lệch độ cao tại A Ramp, Mid Mail và tương tác dây đu trong bản đồ.' },
  { id: 'jam', name: 'Lotus', badge: '3 Bombsite & Dây đu', drills: '7 bài — A Rubble, C Long Hold Op', tech: 'Cửa xoay & Có dây đu dọc (Zipline)', desc: 'Tập kê góc dài khu vực C Mound / Long trước sniper tầm xa, kiểm soát A Rubble và khu vực dây đu.' },
  { id: 'port', name: 'Icebox', badge: 'Độ cao đa tầng', drills: '6 bài — A Belt, B Green, Mid to Kitchen', tech: 'Thùng đa tầng & Dây đu dọc (Zipline)', desc: 'Luyện bắn mục tiêu trên cao, tương tác dây đu và xử lý góc kê đa tầng tại A Site và Kitchen.' },
  { id: 'pitt', name: 'Pearl', badge: 'Đường đẩy dài', drills: '6 bài — A Main, B Long, Mid Connector', tech: 'Hành lang dài & Giao tranh tầm trung-xa', desc: 'Tối ưu khả năng giữ góc và kê tâm ổn định trong các bài đẩy A Main, B Long và kiểm soát B Site.' },
  { id: 'infinity', name: 'Abyss', badge: 'Bản đồ mở & Dây đu', drills: '6 bài — A Site, Mid Catwalk, B Main', tech: 'Mép vực mở & Dây đu dọc (Zipline)', desc: 'Kiểm soát tâm ngang tại các hành lang dài, vị trí mép vực và các điểm lên xuống bằng dây đu.' },
  { id: 'rook', name: 'Corrode', badge: 'Bản đồ mới', drills: '8 bài — Pre-aim & Solo Duel', tech: 'Góc kê tầm gần-trung & Va chạm chi tiết', desc: 'Luyện clear các góc khuất tầm gần, kiểm soát hành lang giao tranh và giữ site ổn định trước bot.' },
  { id: 'plummet', name: 'Summit', badge: 'Bản đồ lớn & Dây đu', drills: '6 bài — Duel đa tầng & Dây đu', tech: 'Nhiều tầng cao & Dây đu dọc (Zipline)', desc: 'Thử thách kỹ năng kiểm soát góc đứng chênh lệch độ cao và di chuyển qua dây đu giữa các khu vực.' },
  { id: 'training', name: 'Training Range', badge: 'Cơ bản & Target Workshop', drills: 'Gridshot, Tracking, Flick', tech: 'Không gian tập tiêu chuẩn FPS nhẹ', desc: 'Phòng tập tiêu chuẩn để khởi động cổ tay, đo tốc độ phản xạ và luyện tracking mục tiêu ổn định.' },
];

const mapChips = document.getElementById('map-chips');
const mapName = document.getElementById('map-name');
const mapBadge = document.getElementById('map-badge');
const mapDesc = document.getElementById('map-desc');
const mapDrills = document.getElementById('map-drills');
const mapTech = document.getElementById('map-tech');

function selectMap(id) {
  const m = MAPS.find((item) => item.id === id) || MAPS[0];
  mapName.textContent = m.name;
  mapBadge.textContent = m.badge;
  mapDesc.textContent = m.desc;
  mapDrills.textContent = m.drills;
  mapTech.textContent = m.tech;
  for (const btn of mapChips.querySelectorAll('.map-chip')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.map === m.id));
  }
}

if (mapChips) {
  for (const m of MAPS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'map-chip';
    btn.dataset.map = m.id;
    btn.textContent = m.name;
    btn.addEventListener('click', () => selectMap(m.id));
    mapChips.append(btn);
  }
  selectMap('ascent');
}

/* 4. Interactive Bot Rank Preview */
const RANKS = [
  { id: 'off', name: 'Off', reaction: 'Không bắn', err: '—', aim: 'Không áp dụng', rule: 'Chỉ tập di chuyển và kê góc thuần túy; bot không bắn trả.' },
  { id: 'iron', name: 'Iron', reaction: '900–1100 ms', err: '9.0°', aim: 'Ngắm thân', rule: 'Thua duel kết thúc round. Phản xạ chậm và độ lệch lớn, phù hợp làm quen bản đồ mới.' },
  { id: 'bronze', name: 'Bronze', reaction: '750–900 ms', err: '7.0°', aim: 'Ngắm thân', rule: 'Thua duel kết thúc round. Nhịp bắn nhẹ nhàng cho người mới luyện pre-aim.' },
  { id: 'silver', name: 'Silver', reaction: '600–750 ms', err: '5.5°', aim: 'Ngắm thân', rule: 'Thua duel kết thúc round. Bắt đầu trừng phạt các pha đứng lộ góc quá lâu.' },
  { id: 'gold', name: 'Gold', reaction: '500–620 ms', err: '4.5°', aim: 'Ngắm thân', rule: 'Thua duel kết thúc round. Áp lực cân bằng giữa tốc độ clear góc và độ chính xác.' },
  { id: 'platinum', name: 'Platinum', reaction: '420–520 ms', err: '3.5°', aim: 'Ngắm đầu', rule: 'Thua duel kết thúc round. Bot bắt đầu ngắm đầu, buộc counter-strafe gọn trước khi đấu súng.' },
  { id: 'diamond', name: 'Diamond', reaction: '340–440 ms', err: '2.8°', aim: 'Ngắm đầu', rule: 'Thua duel kết thúc round (hồi đầy máu khi hạ gục ở các bài Hold Site 4–5 bot).' },
  { id: 'ascendant', name: 'Ascendant', reaction: '280–360 ms', err: '2.2°', aim: 'Ngắm đầu', rule: 'Thua duel kết thúc round. Ngắm đầu chuẩn với tốc độ phản xạ cao.' },
  { id: 'immortal', name: 'Immortal', reaction: '220–300 ms', err: '1.6°', aim: 'Ngắm đầu', rule: 'Thua duel kết thúc round; hồi đầy máu mỗi lần hạ gục bot. Sai tâm lệch đầu hoặc peek hớ sẽ bị trừng phạt ngay.' },
  { id: 'radiant', name: 'Radiant', reaction: '170–230 ms', err: '1.1°', aim: 'Ngắm đầu', rule: 'Thua duel kết thúc round; hồi đầy máu mỗi lần hạ gục bot. Phản xạ tối đa và độ lệch 1.1° — bài test chuẩn thi đấu.' },
];

const rankPills = document.getElementById('rank-pills');
const rankDetail = document.getElementById('rank-detail');

function selectRank(id) {
  const r = RANKS.find((item) => item.id === id) || RANKS[0];
  rankDetail.innerHTML = `<span>Rank đang chọn: <b>${r.name}</b></span><span>Phản xạ bot: <b>${r.reaction}</b></span><span>Mục tiêu ngắm: <b>${r.aim}</b></span><span>Độ lệch tâm: <b>${r.err}</b></span><span>Luật đấu: ${r.rule}</span>`;
  for (const btn of rankPills.querySelectorAll('.rank-pill')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.rank === r.id));
  }
}

if (rankPills && rankDetail) {
  for (const r of RANKS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'rank-pill';
    btn.dataset.rank = r.id;
    btn.textContent = r.name;
    btn.addEventListener('click', () => selectRank(r.id));
    rankPills.append(btn);
  }
  selectRank('diamond');
}

/* 5. Studio Tabs */
const studioTabs = document.querySelectorAll('.studio-tab');
const studioPanels = document.querySelectorAll('.studio-panel');

for (const tab of studioTabs) {
  tab.addEventListener('click', () => {
    const targetId = tab.getAttribute('aria-controls');
    for (const t of studioTabs) {
      t.setAttribute('aria-selected', String(t === tab));
    }
    for (const p of studioPanels) {
      p.hidden = p.id !== targetId;
    }
  });
}

/* 6. Mini eDPI & Sensitivity Converter */
const dpiInput = document.getElementById('calc-dpi');
const sensInput = document.getElementById('calc-sens');
const outEdpi = document.getElementById('out-edpi');
const outCm = document.getElementById('out-cm');
const outCs2 = document.getElementById('out-cs2');

function recalcSens() {
  const dpi = Math.max(50, Math.min(32000, Number(dpiInput.value) || 800));
  const sens = Math.max(0.01, Math.min(10, Number(sensInput.value) || 0.35));
  const edpi = dpi * sens;
  // VALORANT yaw = 0.07 deg/dot => 360 deg in inches = 360 / (0.07 * edpi)
  const cm360 = (360 / (0.07 * edpi)) * 2.54;
  // CS2 yaw = 0.022 deg/dot => 0.07 / 0.022 = 3.181818...
  const cs2Sens = sens * (0.07 / 0.022);
  outEdpi.textContent = Math.round(edpi).toString();
  outCm.textContent = `${cm360.toFixed(1)} cm`;
  outCs2.textContent = cs2Sens.toFixed(3);
}

if (dpiInput && sensInput && outEdpi && outCm && outCs2) {
  dpiInput.addEventListener('input', recalcSens);
  sensInput.addEventListener('input', recalcSens);
  recalcSens();
}

/* 7. Lightbox Modal (<dialog> + closedby fallback + top-layer exit animation fallback) */
const lightbox = document.getElementById('lightbox');
const lbImg = document.getElementById('lightbox-img');
const lbCaption = document.getElementById('lightbox-caption');
const lbCount = document.getElementById('lightbox-count');
const lbPrev = document.getElementById('lightbox-prev');
const lbNext = document.getElementById('lightbox-next');
const lbClose = document.getElementById('lightbox-close');

let supportsDisplayTransition;
function canTransitionDisplay() {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransition;
}

function supportsTopLayerExit() {
  return Boolean(window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay());
}

async function closeTopLayer(dialog) {
  if (!dialog.open) return;
  if (!supportsTopLayerExit()) {
    dialog.setAttribute('data-closing', '');
    const animations = dialog.getAnimations({ subtree: true });
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((r) => setTimeout(r, 2000)),
      ]);
    }
    if (!dialog.hasAttribute('data-closing')) return;
    dialog.removeAttribute('data-closing');
  }
  dialog.close();
}

if (lightbox && lbImg && lbCaption && lbCount) {
  const uniqueShots = [];
  const seenSrc = new Set();
  for (const el of document.querySelectorAll('[data-shot]')) {
    const src = el.dataset.shot;
    if (!src || seenSrc.has(src)) continue;
    seenSrc.add(src);
    uniqueShots.push({ src, caption: el.dataset.caption || '' });
  }

  let currentIdx = 0;
  function showShot(index) {
    currentIdx = ((index % uniqueShots.length) + uniqueShots.length) % uniqueShots.length;
    const item = uniqueShots[currentIdx];
    lbImg.src = item.src;
    lbImg.alt = item.caption;
    lbCaption.textContent = item.caption;
    lbCount.textContent = `${currentIdx + 1} / ${uniqueShots.length}`;
  }

  for (const trigger of document.querySelectorAll('[data-shot]')) {
    trigger.addEventListener('click', () => {
      const idx = uniqueShots.findIndex((s) => s.src === trigger.dataset.shot);
      lightbox.removeAttribute('data-closing');
      showShot(Math.max(0, idx));
      lightbox.showModal();
    });
  }

  lbPrev?.addEventListener('click', () => showShot(currentIdx - 1));
  lbNext?.addEventListener('click', () => showShot(currentIdx + 1));
  lbClose?.addEventListener('click', () => closeTopLayer(lightbox));

  lightbox.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeTopLayer(lightbox);
  });

  if (!('closedBy' in HTMLDialogElement.prototype)) {
    lightbox.addEventListener('click', (event) => {
      if (event.target !== lightbox) return;
      const rect = lightbox.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) closeTopLayer(lightbox);
    });
  }

  lightbox.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') showShot(currentIdx - 1);
    if (event.key === 'ArrowRight') showShot(currentIdx + 1);
  });
}
