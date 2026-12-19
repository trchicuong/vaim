import './styles/tokens.css';
import './styles/base.css';
import './styles/sections.css';
import './styles/components.css';
import './styles/deck.css';
import './styles/benchmark.css';
import { initBenchmarkView } from './sys-check.js';

document.documentElement.classList.add('deck-mode');
const prefersReducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const scrollProgress = document.getElementById('scroll-progress');

/* 1. Responsive Navbar Toggle */
const header = document.getElementById('top-header');
const navToggle = document.getElementById('nav-toggle');
const primaryNav = document.getElementById('primary-nav');
let closeNav = () => {};

if (header && navToggle && primaryNav) {
  closeNav = (restoreFocus = false) => {
    if (!header.classList.contains('is-open')) return;
    header.classList.remove('is-open');
    navToggle.setAttribute('aria-expanded', 'false');
    if (restoreFocus) navToggle.focus();
  };

  navToggle.addEventListener('click', () => {
    const open = header.classList.toggle('is-open');
    navToggle.setAttribute('aria-expanded', String(open));
  });

  primaryNav.addEventListener('click', (event) => {
    if (event.target.closest('a')) closeNav();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeNav(true);
  });

  document.addEventListener('click', (event) => {
    if (!header.contains(event.target)) closeNav();
  });
}

/* 3. Interactive Map Inspector */
const MAPS = [
  { id: 'ascent', name: 'Ascent', badge: 'Pre-aim & Retake', drills: 'A Main, Mid Market, B Site — Pre-aim & Retake', tech: 'Bản đồ 2 site tiêu chuẩn', desc: 'Luyện kiểm soát Mid, kiểm tra góc B Main / Market và Retake A Site từ Heaven hoặc Tree.' },
  { id: 'sunset', name: 'Sunset', badge: 'Anti-flash & Giữ Site', drills: 'Mid Top, Market, A/B Retake & Anti-flash', tech: 'Phản xạ Anti-flash & Giữ Site', desc: 'Bao gồm các bài Anti-flash từ đối thủ, kiểm tra cầu thang Mid và giữ B Site trước bot đẩy site.' },
  { id: 'fracture', name: 'Fracture', badge: '2 Hướng • Có Zipline', drills: 'A Main, A Dish, B Arcade, Zipline — Pre-aim & Retake', tech: '2 hướng ép site & Dây đu (Zipline)', desc: 'Bản đồ hỗ trợ dây đu (zipline) cắt ngang trung tâm, luyện phòng thủ hai hướng và clear góc đa tầng tại A Dish, B Tower.' },
  { id: 'haven', name: 'Haven', badge: '3 Bombsite', drills: 'A Long, C Long Op, Mid Window', tech: '3 Bombsite & Góc bắn đường dài', desc: 'Luyện giữ góc xa với Operator tại A Long / C Long và xử lý những pha peek bất ngờ ở Mid Window.' },
  { id: 'bind', name: 'Bind', badge: 'Teleporter & Hookah', drills: 'A Short, Showers, Hookah, B Long', tech: 'Góc hẹp & Cổng dịch chuyển', desc: 'Tập clear từng góc hẹp tại Showers, Hookah, Lamps và phản xạ trade kill khi đẩy B Long hoặc A Short.' },
  { id: 'split', name: 'Split', badge: 'Có Zipline', drills: 'Mid Mail, A Ramp, B Heaven & Dây đu', tech: 'Chênh lệch độ cao & Dây đu (Zipline)', desc: 'Thực hành clear các góc chênh lệch độ cao tại A Ramp, Mid Mail và tương tác dây đu trong bản đồ.' },
  { id: 'lotus', name: 'Lotus', badge: '3 Site & Zipline', drills: 'A Rubble, B Main, C Long Hold Op', tech: 'Cửa xoay & Dây đu (Zipline)', desc: 'Tập kê góc dài khu vực C Mound / Long trước sniper tầm xa, kiểm soát A Rubble và khu vực dây đu.' },
  { id: 'icebox', name: 'Icebox', badge: 'Có Zipline', drills: 'A Belt, B Green, Mid to Kitchen', tech: 'Thùng đa tầng & Dây đu (Zipline)', desc: 'Luyện bắn mục tiêu trên cao, tương tác dây đu và xử lý góc kê đa tầng tại A Site và Kitchen.' },
  { id: 'pearl', name: 'Pearl', badge: 'Đường đẩy dài', drills: 'A Main, B Long, Mid Connector', tech: 'Hành lang dài & Giao tranh tầm trung-xa', desc: 'Tối ưu khả năng giữ góc và kê Crosshair ổn định trong các bài đẩy A Main, B Long và kiểm soát B Site.' },
  { id: 'abyss', name: 'Abyss', badge: 'Mép vực & Zipline', drills: 'A Site, Mid Catwalk, B Main', tech: 'Mép vực mở & Dây đu (Zipline)', desc: 'Kiểm soát tâm ngang tại các hành lang dài, vị trí mép vực và các điểm lên xuống bằng dây đu.' },
  { id: 'corrode', name: 'Corrode', badge: 'Pre-aim & Solo Duel', drills: 'Hành lang tầm gần-trung, Giữ Site & Solo Duel', tech: 'Góc kê tầm gần-trung & Va chạm chi tiết', desc: 'Luyện clear các góc khuất tầm gần, kiểm soát hành lang giao tranh và giữ site ổn định trước bot.' },
  { id: 'summit', name: 'Summit', badge: 'Đa tầng & Zipline', drills: 'Duel đa tầng, Kiểm soát độ cao & Dây đu', tech: 'Nhiều tầng cao & Dây đu (Zipline)', desc: 'Thử thách kỹ năng kiểm soát góc đứng chênh lệch độ cao và di chuyển qua dây đu giữa các khu vực.' },
  { id: 'aim-rush', name: 'Aim Rush / Reflex', badge: '3 Đấu Trường', drills: 'Layout 1, Layout 2, Boxyard', tech: 'Tùy chọn số lượng bot & Chỉ tính Headshot', desc: '3 đấu trường chuyên biệt cho Aim Rush và Aim Reflex, tùy chỉnh số lượng bot tràn vào liên tục và hỗ trợ chế độ chỉ tính Headshot.' },
  { id: 'range', name: 'Range', badge: 'Trường Bắn & Đấu Ult', drills: 'Bot Tracking, Tracking 360, Air Tracking, Gridshot', tech: 'Trường bắn chuẩn & Đấu kỹ năng Đặc vụ', desc: 'Trường bắn (Range) khởi động cổ tay, luyện Bot Tracking / Air Tracking và đấu đơn kỹ năng Iso Ult (Kill Contract), Counter Raze Ult.' },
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
    const outside = (e, dialog) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };
    for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = outside(e, dialog);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e, dialog)) closeTopLayer(dialog);
      });
    }
  }

  lightbox.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') showShot(currentIdx - 1);
    if (event.key === 'ArrowRight') showShot(currentIdx + 1);
  });
}

/* 8. Full-Viewport SPA Deck Router & Scroll-to-Switch-Section Engine */
const HOME_TITLE = document.title;
const DECK_VIEWS = [
  { id: 'top', hash: '#top', title: HOME_TITLE, headingId: 'heading-top' },
  { id: 'maps', hash: '#maps', title: 'Bản Đồ & Chế Độ — Vaim', headingId: 'heading-maps' },
  { id: 'studio', hash: '#studio', title: 'Studio 3D & Hành Vi Bot — Vaim', headingId: 'heading-studio' },
  { id: 'sens-tools', hash: '#sens-tools', title: 'Tối Ưu, Offline & Sens Tools — Vaim', headingId: 'heading-sens-tools' },
  { id: 'arsenal', hash: '#arsenal', title: 'Đặc Vụ & Kho Skin, Gun Buddies — Vaim', headingId: 'heading-arsenal' },
  { id: 'benchmark', hash: '#benchmark', title: 'Kiểm Tra Cấu Hình & Benchmark 3D — Vaim', headingId: 'bench-heading' },
  { id: 'faq', hash: '#faq', title: 'Hỏi Đáp & Tải Về — Vaim', headingId: 'heading-faq' },
];

const HASH_ALIASES = new Map([
  ['', 'top'],
  ['#', 'top'],
  ['#top', 'top'],
  ['#home', 'top'],
  ['#maps', 'maps'],
  ['#features', 'maps'],
  ['#ban-do', 'maps'],
  ['#studio', 'studio'],
  ['#studio-3d', 'studio'],
  ['#sens-tools', 'sens-tools'],
  ['#setup', 'sens-tools'],
  ['#sens', 'sens-tools'],
  ['#arsenal', 'arsenal'],
  ['#agents', 'arsenal'],
  ['#dac-vu', 'arsenal'],
  ['#benchmark', 'benchmark'],
  ['#kiem-tra-cau-hinh', 'benchmark'],
  ['#faq', 'faq'],
  ['#hoi-dap', 'faq'],
]);

const viewEls = new Map();
for (const v of DECK_VIEWS) {
  const el = document.getElementById(`view-${v.id}`);
  if (el) viewEls.set(v.id, el);
}

const navLinks = [...document.querySelectorAll('[data-nav-view]')];
const railLinks = [...document.querySelectorAll('[data-rail-view]')];
const railCounter = document.getElementById('deck-rail-counter');
const mainStage = document.getElementById('main-content');
const benchmarkView = initBenchmarkView();

let currentViewId = null;
let lastInternalScrollAt = 0;
let transitionLockedUntil = 0;
let wheelAcc = 0;
let lastWheelAt = 0;
let fallbackAnimTimer = 0;

for (const el of viewEls.values()) {
  el.addEventListener('scroll', () => {
    lastInternalScrollAt = performance.now();
  }, { passive: true });
}

function getViewIndex(id) {
  return DECK_VIEWS.findIndex((v) => v.id === id);
}

function resolveViewFromHash(hash) {
  if (!hash || typeof hash !== 'string') return 'top';
  const norm = hash.trim().toLowerCase();
  return HASH_ALIASES.get(norm) || null;
}

function navigateTo(targetId, { updateHash = true, replaceHash = false, useTransition = true, direction = null } = {}) {
  const safeId = viewEls.has(targetId) ? targetId : 'top';
  const nextIdx = getViewIndex(safeId);
  const view = DECK_VIEWS[nextIdx];
  if (!view) return;

  if (currentViewId === safeId) {
    const activeEl = viewEls.get(safeId);
    if (activeEl && activeEl.scrollTop > 4) {
      activeEl.scrollTo({ top: 0, behavior: prefersReducedMotion.matches ? 'auto' : 'smooth' });
    }
    return;
  }

  const prevIdx = getViewIndex(currentViewId);
  const dir = direction || (prevIdx === -1 || nextIdx >= prevIdx ? 'next' : 'prev');
  document.documentElement.dataset.deckDir = dir;

  const commitDomSwap = () => {
    if (lightbox?.open) lightbox.close();
    closeNav();

    if (currentViewId === 'benchmark') {
      benchmarkView.leave();
    }

    for (const [id, el] of viewEls) {
      if (id === safeId) {
        el.hidden = false;
        el.inert = false;
        el.classList.remove('is-inactive');
        el.scrollTop = 0;
      } else {
        el.classList.add('is-inactive');
        el.classList.remove('is-entering-next', 'is-entering-prev');
        el.hidden = true;
        el.inert = true;
      }
    }

    currentViewId = safeId;
    document.body.dataset.view = safeId;
    document.title = view.title;

    if (header) {
      header.classList.toggle('is-scrolled', safeId !== 'top');
    }

    if (scrollProgress) {
      scrollProgress.style.transform = `scaleX(${(nextIdx + 1) / DECK_VIEWS.length})`;
    }

    for (const link of navLinks) {
      if (link.dataset.navView === safeId) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }

    for (const link of railLinks) {
      if (link.dataset.railView === safeId) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }

    if (railCounter) {
      const cur = String(nextIdx + 1).padStart(2, '0');
      const tot = String(DECK_VIEWS.length).padStart(2, '0');
      railCounter.textContent = `${cur} / ${tot}`;
    }

    if (safeId === 'benchmark') {
      benchmarkView.enter();
    } else if (prevIdx !== -1) {
      document.getElementById(view.headingId)?.focus({ preventScroll: true });
    }
  };

  const canAnimate = useTransition && prevIdx !== -1 && !prefersReducedMotion.matches;
  if (canAnimate && typeof document.startViewTransition === 'function') {
    try {
      const vt = document.startViewTransition(() => commitDomSwap());
      vt.finished?.catch?.(() => {});
    } catch {
      commitDomSwap();
    }
  } else {
    commitDomSwap();
    if (canAnimate) {
      const enteringEl = viewEls.get(safeId);
      if (enteringEl) {
        enteringEl.classList.remove('is-entering-next', 'is-entering-prev');
        void enteringEl.offsetWidth;
        enteringEl.classList.add(`is-entering-${dir}`);
        clearTimeout(fallbackAnimTimer);
        fallbackAnimTimer = setTimeout(() => {
          enteringEl.classList.remove('is-entering-next', 'is-entering-prev');
        }, 300);
      }
    }
  }

  if (updateHash && window.location.hash !== view.hash) {
    if (replaceHash) history.replaceState(null, '', view.hash);
    else history.pushState(null, '', view.hash);
  }
}

/* Intercept internal #link clicks to keep deck transitions smooth */
document.addEventListener('click', (event) => {
  const anchor = event.target.closest('a[href^="#"]');
  if (!anchor) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
  const href = anchor.getAttribute('href') || '';
  if (href === '#main-content') return;
  const resolved = resolveViewFromHash(href);
  if (!resolved) return;
  event.preventDefault();
  navigateTo(resolved);
});

window.addEventListener('hashchange', () => {
  const resolved = resolveViewFromHash(window.location.hash);
  if (resolved) navigateTo(resolved, { updateHash: false, useTransition: true });
});

window.addEventListener('popstate', () => {
  const resolved = resolveViewFromHash(window.location.hash);
  if (resolved) navigateTo(resolved, { updateHash: false, useTransition: true });
});

function stepDeck(delta) {
  const idx = getViewIndex(currentViewId);
  if (idx === -1) return false;
  const nextIdx = idx + delta;
  if (nextIdx < 0 || nextIdx >= DECK_VIEWS.length) return false;
  const now = performance.now();
  transitionLockedUntil = now + 650;
  wheelAcc = 0;
  navigateTo(DECK_VIEWS[nextIdx].id, { direction: delta > 0 ? 'next' : 'prev' });
  return true;
}

/* Wheel Scroll-to-Switch-Section Controller */
window.addEventListener('wheel', (event) => {
  if (event.ctrlKey) return;
  if (lightbox?.open || header?.classList.contains('is-open')) return;
  if (event.target.closest?.('input, textarea, select')) return;
  if (Math.abs(event.deltaY) < Math.abs(event.deltaX)) return;

  const activeEl = viewEls.get(currentViewId);
  if (!activeEl) return;

  const now = performance.now();
  if (now < transitionLockedUntil) {
    event.preventDefault();
    return;
  }

  const dy = event.deltaMode === 1
    ? event.deltaY * 32
    : (event.deltaMode === 2 ? event.deltaY * window.innerHeight : event.deltaY);
  if (dy === 0) return;

  const canScroll = activeEl.scrollHeight > activeEl.clientHeight + 4;
  const atTop = activeEl.scrollTop <= 2;
  const atBottom = activeEl.scrollTop + activeEl.clientHeight >= activeEl.scrollHeight - 2;
  const idx = getViewIndex(currentViewId);

  if (dy > 0) {
    if (canScroll && !atBottom) {
      wheelAcc = 0;
      return;
    }
    if (idx === DECK_VIEWS.length - 1) return;
    if (canScroll && now - lastInternalScrollAt < 180) {
      event.preventDefault();
      wheelAcc = 0;
      return;
    }
    event.preventDefault();
    if (now - lastWheelAt > 160 || wheelAcc < 0) wheelAcc = 0;
    wheelAcc += dy;
    lastWheelAt = now;
    if (wheelAcc >= 35) stepDeck(1);
  } else {
    if (canScroll && !atTop) {
      wheelAcc = 0;
      return;
    }
    if (idx === 0) return;
    if (canScroll && now - lastInternalScrollAt < 180) {
      event.preventDefault();
      wheelAcc = 0;
      return;
    }
    event.preventDefault();
    if (now - lastWheelAt > 160 || wheelAcc > 0) wheelAcc = 0;
    wheelAcc += dy;
    lastWheelAt = now;
    if (wheelAcc <= -35) stepDeck(-1);
  }
}, { passive: false });

/* Touch Swipe Controller */
if (mainStage) {
  let touchStartX = 0;
  let touchStartY = 0;
  let touchAtTop = false;
  let touchAtBottom = false;

  mainStage.addEventListener('touchstart', (event) => {
    const t = event.touches?.[0];
    const activeEl = viewEls.get(currentViewId);
    if (!t || !activeEl) return;
    touchStartX = t.clientX;
    touchStartY = t.clientY;
    const canScroll = activeEl.scrollHeight > activeEl.clientHeight + 4;
    touchAtTop = !canScroll || activeEl.scrollTop <= 2;
    touchAtBottom = !canScroll || activeEl.scrollTop + activeEl.clientHeight >= activeEl.scrollHeight - 2;
  }, { passive: true });

  mainStage.addEventListener('touchend', (event) => {
    if (lightbox?.open || header?.classList.contains('is-open')) return;
    if (performance.now() < transitionLockedUntil) return;
    const t = event.changedTouches?.[0];
    if (!t) return;
    const dx = touchStartX - t.clientX;
    const dy = touchStartY - t.clientY;
    if (Math.abs(dy) < 64 || Math.abs(dy) <= Math.abs(dx) * 1.5) return;
    if (dy > 0 && touchAtBottom) stepDeck(1);
    else if (dy < 0 && touchAtTop) stepDeck(-1);
  }, { passive: true });
}

/* Keyboard Deck Shortcuts */
document.addEventListener('keydown', (event) => {
  if (lightbox?.open || header?.classList.contains('is-open')) return;
  if (event.target.closest?.('input, textarea, select')) return;

  if (event.altKey && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
    event.preventDefault();
    stepDeck(event.key === 'ArrowDown' ? 1 : -1);
    return;
  }

  const activeEl = viewEls.get(currentViewId);
  if (!activeEl) return;
  const canScroll = activeEl.scrollHeight > activeEl.clientHeight + 4;
  const atTop = !canScroll || activeEl.scrollTop <= 2;
  const atBottom = !canScroll || activeEl.scrollTop + activeEl.clientHeight >= activeEl.scrollHeight - 2;

  if (event.key === 'PageDown' && atBottom) {
    event.preventDefault();
    stepDeck(1);
  } else if (event.key === 'PageUp' && atTop) {
    event.preventDefault();
    stepDeck(-1);
  }
});

/* Initial Route */
const initialView = resolveViewFromHash(window.location.hash) || 'top';
const shouldNormalizeHash = Boolean(window.location.hash) && window.location.hash !== `#${initialView}`;
navigateTo(initialView, { updateHash: shouldNormalizeHash, replaceHash: true, useTransition: false });

/* 8. Interactive VALORANT Agent Select Stage */
const AGENTS = [
  {
    id: 'jett',
    name: 'Jett',
    role: 'Duelist',
    img: './images/jett.webp',
    summary: 'Cơ động tầm cao, lướt thoát góc kê và kết liễu bằng bộ phi tiêu Blade Storm chuẩn xác.',
    abilities: [
      { title: 'Tailwind & Drift', desc: 'Lướt nhanh đổi vị trí và lướt lơ lửng trên không.' },
      { title: 'Updraft', desc: 'Bật cao chiếm góc bất ngờ trên thùng và điểm cao.' },
      { title: 'Cloudburst', desc: 'Ném khói uốn cong theo hướng tâm ngắm Crosshair.' },
      { title: 'Blade Storm', desc: 'Phóng 5 phi tiêu chuẩn xác khi di chuyển hoặc bật nhảy.' },
    ],
  },
  {
    id: 'neon',
    name: 'Neon',
    role: 'Duelist',
    img: './images/neon.webp',
    summary: 'Bứt tốc với High Gear kết hợp trượt ngang để luyện flick và tracking ở tốc độ cao.',
    abilities: [
      { title: 'High Gear', desc: 'Chạy tăng tốc liên tục để tạo áp lực di chuyển vào site.' },
      { title: 'Slide', desc: 'Trượt tốc độ cao qua góc kê và giữ tâm ổn định khi bắn trả.' },
    ],
  },
  {
    id: 'chamber',
    name: 'Chamber',
    role: 'Sentinel',
    img: './images/chamber.webp',
    summary: 'Đặc vụ chuyên vũ khí ngắm chuẩn xác với súng lục hạng nặng và súng bắn tỉa riêng.',
    abilities: [
      { title: 'Headhunter (Q)', desc: 'Súng lục hạng nặng có ngắm ADS sắc nét và cơ số đạn riêng.' },
      { title: 'Tour de Force (X)', desc: 'Súng bắn tỉa hỗ trợ ngắm 2x chuẩn xác cho các góc dài.' },
    ],
  },
  {
    id: 'reyna',
    name: 'Reyna',
    role: 'Duelist',
    img: './images/reyna.webp',
    summary: 'Tự hồi phục hoặc thoát giao tranh qua cầu linh hồn sau mỗi pha hạ gục bot trong site.',
    abilities: [
      { title: 'Devour', desc: 'Hấp thụ cầu linh hồn để hồi phục sau khi hạ gục bot.' },
      { title: 'Dismiss & Counter Ult', desc: 'Lướt thoát qua cầu linh hồn và đóng vai chính trong Counter Raze Ult.' },
    ],
  },
  {
    id: 'iso',
    name: 'Iso',
    role: 'Duelist',
    img: './images/iso.webp',
    summary: 'Bật khiên hấp thụ sát thương sau hạ gục và bước vào đấu trường tay đôi Kill Contract.',
    abilities: [
      { title: 'Double Tap', desc: 'Kích hoạt lớp khiên hấp thụ phát đạn đầu tiên sau khi hạ gục.' },
      { title: 'Kill Contract', desc: 'Chế độ đấu đơn kỹ năng đặc trưng luyện phản xạ đối đầu 1v1.' },
    ],
  },
  {
    id: 'raze',
    name: 'Raze',
    role: 'Duelist',
    img: './images/raze.webp',
    summary: 'Tạo quỹ đạo bay bất ngờ bằng Blast Pack và luyện phản xạ chuyển mục tiêu góc cao.',
    abilities: [
      { title: 'Blast Pack', desc: 'Tăng độ cơ động trên không để vào site hoặc vượt chướng ngại.' },
      { title: 'Showstopper', desc: 'Tung hỏa tiễn góc cao mô phỏng tình huống áp lực mạnh.' },
    ],
  },
  {
    id: 'cypher',
    name: 'Cypher',
    role: 'Sentinel',
    img: './images/cypher.webp',
    summary: 'Đặc vụ phòng thủ và kiểm soát thông tin với bộ bẫy dây, lồng khói và camera quan sát.',
    abilities: [
      { title: 'Trapwire', desc: 'Đặt bẫy dây chặn đường đẩy và phát hiện đối thủ đi qua góc.' },
      { title: 'Cyber Cage', desc: 'Kích hoạt lồng khói chắn tầm nhìn để giữ site hoặc đổi góc.' },
      { title: 'Spycam', desc: 'Gắn camera theo dõi thông tin từ xa trong các bài tập phòng thủ.' },
    ],
  },
];

const agentRoster = document.getElementById('agent-roster');
const agentWatermark = document.getElementById('agent-watermark');
const agentFullImg = document.getElementById('agent-full-img');
const agentRole = document.getElementById('agent-role');
const agentName = document.getElementById('agent-name');
const agentSummary = document.getElementById('agent-summary');
const agentAbilities = document.getElementById('agent-abilities');

if (agentRoster && agentWatermark && agentFullImg && agentRole && agentName && agentSummary && agentAbilities) {
  const pickButtons = [...agentRoster.querySelectorAll('.agent-pick')];

  function selectAgent(id) {
    const agent = AGENTS.find((item) => item.id === id) || AGENTS[0];
    agentWatermark.textContent = agent.name.toUpperCase();
    agentRole.textContent = agent.role;
    agentName.textContent = agent.name;
    agentSummary.textContent = agent.summary;

    agentAbilities.innerHTML = agent.abilities
      .map((ab) => `<div class="agent-ability"><strong>${ab.title}</strong><span>${ab.desc}</span></div>`)
      .join('');

    agentFullImg.classList.remove('is-switching');
    void agentFullImg.offsetWidth;
    agentFullImg.src = agent.img;
    agentFullImg.alt = `Đặc vụ ${agent.name} trong Vaim`;
    agentFullImg.classList.add('is-switching');

    for (const btn of pickButtons) {
      btn.setAttribute('aria-pressed', String(btn.dataset.agent === agent.id));
    }
  }

  for (const btn of pickButtons) {
    btn.addEventListener('click', () => selectAgent(btn.dataset.agent));
  }

  agentRoster.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const currentIdx = pickButtons.findIndex((b) => b.getAttribute('aria-pressed') === 'true');
    if (currentIdx === -1) return;
    const step = event.key === 'ArrowRight' ? 1 : -1;
    const nextBtn = pickButtons[(currentIdx + step + pickButtons.length) % pickButtons.length];
    selectAgent(nextBtn.dataset.agent);
    nextBtn.focus();
  });
}
