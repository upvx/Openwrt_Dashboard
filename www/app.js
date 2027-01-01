(function () {
  const isExt =
    location.protocol === 'chrome-extension:' ||
    location.protocol === 'moz-extension:' ||
    location.protocol === 'safari-web-extension:';
  const ROUTER_HOST = (!isExt && window.location.hostname) ? window.location.hostname : '127.0.0.1';
  const DEFAULT_SECRET = '';

  const DEFAULT_ENGINES = [
    { id: 'google', name: 'Google', url: 'https://www.google.com/search?q=', shortcut: 'Alt+1' },
    { id: 'bing', name: 'Bing', url: 'https://www.bing.com/search?q=', shortcut: 'Alt+2' },
    { id: 'baidu', name: '百度', url: 'https://www.baidu.com/s?wd=', shortcut: 'Alt+3' },
    { id: 'duckduckgo', name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=', shortcut: 'Alt+4' },
    { id: 'github', name: 'GitHub', url: 'https://github.com/search?q=', shortcut: 'Alt+5' }
  ];

  const DEFAULT_BOOKMARKS = [
    { name: 'GitHub', desc: '代码托管', url: 'https://github.com', icon: '', group: '常用网站' },
    { name: 'Bilibili', desc: '视频弹幕网', url: 'https://www.bilibili.com', icon: '', group: '常用网站' },
    { name: 'YouTube', desc: '视频平台', url: 'https://www.youtube.com', icon: '', group: '常用网站' },
    { name: 'X (Twitter)', desc: '动态资讯', url: 'https://x.com', icon: '', group: '常用网站' },
    { name: 'Gemini', desc: 'AI 助手', url: 'https://gemini.google.com', icon: '', group: '常用网站' }
  ];

  const DEFAULT_ROUTER_CONFIG = {
    mode: 'auto', // 'auto' | 'custom'
    name: 'OpenWrt',
    proxyName: isExt ? 'Mihomo' : 'OpenClash',
    clashApiUrl: '',
    sysinfoUrl: '',
    showRouterCard: !isExt,
    uhttpdPort: 8080,
    clashPort: 9090,
    showAdminLink: !isExt,
    adminLabel: '管理后台',
    adminUrl: '',
    luciUrl: '',
    deviceAutoSwitchSec: 0,
    devices: []
  };

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && (Array.isArray(fallback) ? Array.isArray(parsed) : typeof parsed === 'object')) {
          return parsed;
        }
      }
    } catch {}
    return JSON.parse(JSON.stringify(fallback));
  }

  let ENGINE_LIST = loadJson('nav_engines', DEFAULT_ENGINES);
  if (!ENGINE_LIST.length) ENGINE_LIST = JSON.parse(JSON.stringify(DEFAULT_ENGINES));
  let BOOKMARKS = loadJson('nav_bookmarks', DEFAULT_BOOKMARKS);
  let ROUTER_CONFIG = Object.assign({}, DEFAULT_ROUTER_CONFIG, loadJson('nav_router_config', DEFAULT_ROUTER_CONFIG));
  const OW_SPARK_MAX = 24;
  const deviceStates = new Map();
  let activeDeviceIdx = 0;
  let autoSwitchTimer = null;
  let routerPanelHovered = false;

  function normalizeDevice(dev, idx) {
    return {
      id: (dev && dev.id) ? String(dev.id) : `dev_${idx + 1}`,
      mode: dev?.mode === 'custom' ? 'custom' : 'auto',
      name: String(dev?.name ?? 'OpenWrt'),
      sysinfoUrl: String(dev?.sysinfoUrl ?? ''),
      uhttpdPort: Number(dev?.uhttpdPort) || 8080,
      showAdminLink: dev?.showAdminLink !== undefined ? !!dev.showAdminLink : !isExt,
      adminLabel: String(dev?.adminLabel ?? '管理后台'),
      adminUrl: String(dev?.adminUrl ?? ''),
      luciUrl: String(dev?.luciUrl ?? '')
    };
  }

  function getDevices() {
    if (Array.isArray(ROUTER_CONFIG.devices) && ROUTER_CONFIG.devices.length > 0) {
      return ROUTER_CONFIG.devices.map((d, i) => normalizeDevice(d, i));
    }
    return [normalizeDevice({
      id: 'dev_primary',
      mode: ROUTER_CONFIG.mode,
      name: ROUTER_CONFIG.name,
      sysinfoUrl: ROUTER_CONFIG.sysinfoUrl,
      uhttpdPort: ROUTER_CONFIG.uhttpdPort,
      showAdminLink: ROUTER_CONFIG.showAdminLink,
      adminLabel: ROUTER_CONFIG.adminLabel,
      adminUrl: ROUTER_CONFIG.adminUrl,
      luciUrl: ROUTER_CONFIG.luciUrl
    }, 0)];
  }

  function getDeviceState(devId) {
    if (!deviceStates.has(devId)) {
      deviceStates.set(devId, {
        online: null,
        data: null,
        detectedModel: '',
        cpuHistory: new Array(OW_SPARK_MAX).fill(0),
        tempHistory: new Array(OW_SPARK_MAX).fill(0)
      });
    }
    return deviceStates.get(devId);
  }

  function getActiveDevice() {
    const list = getDevices();
    if (activeDeviceIdx >= list.length || activeDeviceIdx < 0) activeDeviceIdx = 0;
    return list[activeDeviceIdx];
  }

  function getUhttpdPort(dev) { return Number(dev?.uhttpdPort ?? ROUTER_CONFIG.uhttpdPort) || 8080; }
  function getClashPort() { return Number(ROUTER_CONFIG.clashPort) || 9090; }

  function safeHttpUrl(url) {
    const s = String(url || '').trim();
    if (!s) return '';
    try {
      const u = new URL(s);
      return (u.protocol === 'http:' || u.protocol === 'https:') ? u.href : '';
    } catch {
      return '';
    }
  }

  function getClashApiBase() {
    const custom = safeHttpUrl((ROUTER_CONFIG.clashApiUrl || '').trim().replace(/\/+$/, ''));
    if (custom) return custom.replace(/\/+$/, '');
    return `http://${ROUTER_HOST}:${getClashPort()}`;
  }

  function getDeviceSysinfoUrl(dev) {
    const custom = safeHttpUrl(dev?.sysinfoUrl);
    if (custom) return custom;
    if (location.hostname === '127.0.0.1' || location.hostname === 'localhost') {
      return '/cgi-bin/sysinfo';
    }
    return `http://${ROUTER_HOST}:${getUhttpdPort(dev)}/cgi-bin/sysinfo`;
  }

  function renderDeviceDots() {
    const dotsEl = document.getElementById('deviceDots');
    const routerPanel = document.getElementById('routerPanel');
    const list = getDevices();
    const multi = list.length > 1;
    if (routerPanel) routerPanel.classList.toggle('has-multi-devices', multi);
    if (!dotsEl) return;
    if (!multi) {
      dotsEl.innerHTML = '';
      return;
    }
    dotsEl.innerHTML = list.map((d, i) => {
      const st = getDeviceState(d.id);
      const label = (d.mode === 'custom' && d.name.trim()) ? d.name.trim() : (st.detectedModel || d.name || `设备 ${i + 1}`);
      return `<button class="device-dot ${i === activeDeviceIdx ? 'active' : ''}" type="button" data-dev-idx="${i}" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}"></button>`;
    }).join('');
  }

  function resetAutoSwitchTimer() {
    if (autoSwitchTimer) {
      clearInterval(autoSwitchTimer);
      autoSwitchTimer = null;
    }
    const sec = Number(ROUTER_CONFIG.deviceAutoSwitchSec) || 0;
    const list = getDevices();
    if (sec > 0 && list.length > 1 && ROUTER_CONFIG.showRouterCard !== false) {
      autoSwitchTimer = setInterval(() => {
        if (!routerPanelHovered && document.visibilityState === 'visible') {
          switchDevice(activeDeviceIdx + 1, true);
        }
      }, sec * 1000);
    }
  }

  function switchDevice(nextIdx, animate = true) {
    const list = getDevices();
    if (list.length <= 1) return;
    activeDeviceIdx = ((nextIdx % list.length) + list.length) % list.length;
    applyRouterConfig();
    renderActiveDeviceData();
    if (animate) {
      const panel = document.getElementById('routerPanel');
      if (panel) {
        panel.classList.remove('device-switching');
        void panel.offsetWidth;
        panel.classList.add('device-switching');
      }
    }
    resetAutoSwitchTimer();
  }

  function applyRouterConfig() {
    const modelEl = document.getElementById('owModel');
    const ocTitleEl = document.getElementById('ocTitle');
    const glLink = document.getElementById('glAdminLink');
    const luciLink = document.getElementById('luciLink');
    const zashLink = document.getElementById('zashboardLink');
    const routerPanel = document.getElementById('routerPanel');
    const mainGrid = document.getElementById('mainGrid');

    if (ocTitleEl) ocTitleEl.textContent = (ROUTER_CONFIG.proxyName || 'OpenClash').trim();

    const showCard = ROUTER_CONFIG.showRouterCard !== false;
    if (routerPanel) routerPanel.style.display = showCard ? '' : 'none';
    if (mainGrid) mainGrid.classList.toggle('single-col', !showCard);

    const dev = getActiveDevice();
    const st = getDeviceState(dev.id);

    if (dev.mode === 'custom' && dev.name.trim()) {
      modelEl.textContent = dev.name.trim();
    } else {
      modelEl.textContent = st.detectedModel || dev.name || 'OpenWrt';
    }

    if (dev.showAdminLink) {
      glLink.style.display = '';
      glLink.textContent = `${(dev.adminLabel || '管理后台').trim()} ↗`;
      glLink.href = safeHttpUrl(dev.adminUrl) || `http://${ROUTER_HOST}/`;
    } else {
      glLink.style.display = 'none';
    }

    luciLink.href = safeHttpUrl(dev.luciUrl) || `http://${ROUTER_HOST}:${getUhttpdPort(dev)}/cgi-bin/luci/`;
    zashLink.href = `${getClashApiBase()}/ui/zashboard/`;
    renderDeviceDots();
    resetAutoSwitchTimer();
  }
  applyRouterConfig();

  function extractDomain(url) {
    try { return new URL(url).hostname; } catch { return ''; }
  }

  function escapeHtml(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // 渲染高清图标书签（支持分组筛选，无内联 onerror，完全符合 MV3 CSP）
  const bmEl = document.getElementById('bookmarks');
  const bmGroupTabsEl = document.getElementById('bmGroupTabs');
  let activeBmGroup = '全部';

  function renderBookmarks() {
    bmEl.innerHTML = '';
    const groups = [...new Set(BOOKMARKS.map(b => (b.group || '常用网站').trim() || '常用网站'))];
    if (activeBmGroup !== '全部' && !groups.includes(activeBmGroup)) activeBmGroup = '全部';

    if (bmGroupTabsEl) {
      if (groups.length > 1) {
        bmGroupTabsEl.innerHTML = ['全部', ...groups].map(g =>
          `<button class="badge${activeBmGroup === g ? ' active-group' : ''}" data-bm-group="${escapeHtml(g)}" type="button" style="${activeBmGroup === g ? 'background:rgba(10,132,255,0.32);color:#fff;border-color:rgba(10,132,255,0.65);' : ''}">${escapeHtml(g)}</button>`
        ).join('');
      } else {
        bmGroupTabsEl.innerHTML = '';
      }
    }

    const filtered = activeBmGroup === '全部'
      ? BOOKMARKS
      : BOOKMARKS.filter(b => ((b.group || '常用网站').trim() || '常用网站') === activeBmGroup);

    if (!filtered.length) {
      bmEl.innerHTML = '<div class="glass bm-card" style="color:var(--text-sub);font-size:13px;">暂无常用站点，点击右上角「编辑」添加</div>';
      return;
    }
    filtered.forEach(item => {
      const href = safeHttpUrl(item.url);
      if (!href) return;
      const a = document.createElement('a');
      a.className = 'glass bm-card';
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      const domain = item.domain || extractDomain(href);
      const iconUrl = safeHttpUrl(item.icon) || (domain ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128` : '');
      const initial = (item.name || '?')[0];

      const iconWrap = document.createElement('div');
      iconWrap.className = 'bm-icon';
      if (iconUrl) {
        const img = document.createElement('img');
        img.src = iconUrl;
        img.alt = item.name || '';
        img.addEventListener('error', () => {
          img.style.display = 'none';
          iconWrap.textContent = initial;
        });
        iconWrap.appendChild(img);
      } else {
        iconWrap.textContent = initial;
      }

      const info = document.createElement('div');
      info.className = 'bm-info';
      info.innerHTML = `
        <div class="bm-name">${escapeHtml(item.name)}</div>
        <div class="bm-desc">${escapeHtml(item.desc || domain)}</div>`;

      a.appendChild(iconWrap);
      a.appendChild(info);
      bmEl.appendChild(a);
    });
  }
  if (bmGroupTabsEl) {
    bmGroupTabsEl.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-bm-group]');
      if (!btn) return;
      activeBmGroup = btn.dataset.bmGroup;
      renderBookmarks();
    });
  }
  renderBookmarks();

  // 时钟
  function updateClock() {
    const now = new Date();
    document.getElementById('clock').textContent =
      now.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    document.getElementById('date').textContent =
      now.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
  }
  updateClock();
  setInterval(updateClock, 1000);

  // 多引擎下拉 + 自定义快捷键
  let currentEngine = localStorage.getItem('nav_engine') || ENGINE_LIST[0].id;
  if (!ENGINE_LIST.some(e => e.id === currentEngine)) currentEngine = ENGINE_LIST[0].id;

  const engineBtn = document.getElementById('engineBtn');
  const engineLabel = document.getElementById('engineLabel');
  const engineMenu = document.getElementById('engineMenu');
  const searchInput = document.getElementById('searchInput');

  function setEngine(id) {
    const target = ENGINE_LIST.find(e => e.id === id) || ENGINE_LIST[0];
    if (!target) return;
    currentEngine = target.id;
    localStorage.setItem('nav_engine', currentEngine);
    engineLabel.textContent = target.name;
    renderEngineMenu();
    engineMenu.classList.remove('open');
  }

  function renderEngineMenu() {
    engineMenu.innerHTML = '';
    ENGINE_LIST.forEach((e) => {
      const item = document.createElement('div');
      item.className = 'engine-item' + (e.id === currentEngine ? ' active' : '');
      const kbdHtml = e.shortcut ? `<span class="engine-kbd">${escapeHtml(e.shortcut)}</span>` : '';
      item.innerHTML = `<span>${escapeHtml(e.name)}</span>${kbdHtml}`;
      item.addEventListener('click', () => { setEngine(e.id); searchInput.focus(); });
      engineMenu.appendChild(item);
    });
  }

  function matchShortcut(e, shortcutStr) {
    if (!shortcutStr) return false;
    const parts = shortcutStr.split('+').map(s => s.trim().toLowerCase()).filter(Boolean);
    if (!parts.length) return false;
    const needAlt = parts.includes('alt');
    const needCtrl = parts.includes('ctrl') || parts.includes('control');
    const needShift = parts.includes('shift');
    const needMeta = parts.includes('meta') || parts.includes('cmd');
    if (e.altKey !== needAlt || e.ctrlKey !== needCtrl || e.shiftKey !== needShift || e.metaKey !== needMeta) {
      return false;
    }
    const keyPart = parts.find(p => !['alt', 'ctrl', 'control', 'shift', 'meta', 'cmd'].includes(p));
    if (!keyPart) return false;
    const code = (e.code || '').toLowerCase();
    const key = (e.key || '').toLowerCase();
    return key === keyPart || code === keyPart || code === 'digit' + keyPart || code === 'key' + keyPart;
  }

  setEngine(currentEngine);
  engineBtn.addEventListener('click', e => { e.stopPropagation(); engineMenu.classList.toggle('open'); });
  document.addEventListener('click', () => engineMenu.classList.remove('open'));

  document.addEventListener('keydown', e => {
    if (document.querySelector('.s-modal-mask.open, .g-modal-mask.open')) return;
    for (const eng of ENGINE_LIST) {
      if (matchShortcut(e, eng.shortcut)) {
        e.preventDefault();
        setEngine(eng.id);
        searchInput.focus();
        return;
      }
    }
  });

  document.getElementById('searchForm').addEventListener('submit', e => {
    e.preventDefault();
    const q = searchInput.value.trim();
    const target = ENGINE_LIST.find(item => item.id === currentEngine);
    const base = target ? safeHttpUrl(target.url) : '';
    if (q && base) window.open(base + encodeURIComponent(q), '_blank', 'noopener');
  });

  const OC_METRICS = [
    { id: 'downSpeed', label: '实时下载' },
    { id: 'upSpeed', label: '实时上传' },
    { id: 'conns', label: '活跃连接' },
    { id: 'totalTraffic', label: '累计流量' },
    { id: 'memUsage', label: '内核内存' },
    { id: 'downTotal', label: '累计下载' },
    { id: 'upTotal', label: '累计上传' },
    { id: 'proxyCount', label: '可用节点' }
  ];
  const DEFAULT_OC_CARDS = ['downSpeed', 'upSpeed', 'conns', 'totalTraffic', 'memUsage', 'downTotal'];
  let OC_CARDS = loadJson('nav_oc_cards', DEFAULT_OC_CARDS);
  if (!Array.isArray(OC_CARDS) || !OC_CARDS.length) OC_CARDS = DEFAULT_OC_CARDS.slice();
  const ocValues = {};

  function renderOcCards() {
    const grid = document.getElementById('ocStatsGrid');
    if (!grid) return;
    grid.innerHTML = OC_CARDS.map(id => {
      const meta = OC_METRICS.find(m => m.id === id);
      if (!meta) return '';
      const val = ocValues[id] !== undefined ? ocValues[id] : '--';
      return `<div class="stat-item"><div class="stat-label">${escapeHtml(meta.label)}</div><div class="stat-val" data-oc-val="${id}">${escapeHtml(val)}</div></div>`;
    }).join('');
  }
  function setOcValue(id, val) {
    ocValues[id] = val;
    const el = document.querySelector(`[data-oc-val="${id}"]`);
    if (el) el.textContent = val;
  }
  renderOcCards();

  window.NavApp = {
    DEFAULT_ENGINES,
    DEFAULT_BOOKMARKS,
    DEFAULT_ROUTER_CONFIG,
    OC_METRICS,
    DEFAULT_OC_CARDS,
    getOcCards: () => OC_CARDS,
    saveOcCards: (list) => {
      OC_CARDS = list.length ? list : DEFAULT_OC_CARDS.slice();
      localStorage.setItem('nav_oc_cards', JSON.stringify(OC_CARDS));
      renderOcCards();
    },
    getEngines: () => ENGINE_LIST,
    saveEngines: (list) => {
      ENGINE_LIST = list.length ? list : JSON.parse(JSON.stringify(DEFAULT_ENGINES));
      localStorage.setItem('nav_engines', JSON.stringify(ENGINE_LIST));
      if (!ENGINE_LIST.some(e => e.id === currentEngine)) currentEngine = ENGINE_LIST[0].id;
      setEngine(currentEngine);
    },
    getBookmarks: () => BOOKMARKS,
    saveBookmarks: (list) => {
      BOOKMARKS = list;
      localStorage.setItem('nav_bookmarks', JSON.stringify(BOOKMARKS));
      renderBookmarks();
    },
    getRouterConfig: () => ROUTER_CONFIG,
    getDevices,
    getActiveDeviceIndex: () => activeDeviceIdx,
    setActiveDeviceIndex: (idx) => switchDevice(idx, true),
    getClashApiBase,
    saveRouterConfig: (cfg) => {
      ROUTER_CONFIG = Object.assign({}, DEFAULT_ROUTER_CONFIG, cfg);
      localStorage.setItem('nav_router_config', JSON.stringify(ROUTER_CONFIG));
      const list = getDevices();
      if (activeDeviceIdx >= list.length) activeDeviceIdx = Math.max(0, list.length - 1);
      applyRouterConfig();
      renderActiveDeviceData();
      fetchOpenWrt();
      fetchClashStatus();
      window.dispatchEvent(new CustomEvent('clash:config-updated'));
    },
    getDetectedModel: () => getDeviceState(getActiveDevice().id).detectedModel
  };

  // 策略组折叠开关
  const policyGrid = document.getElementById('policyGrid');
  const togglePolicyBtn = document.getElementById('togglePolicyBtn');
  togglePolicyBtn.addEventListener('click', () => {
    const isCollapsed = policyGrid.classList.toggle('collapsed');
    togglePolicyBtn.textContent = isCollapsed ? '展开 ▾' : '收起 ▴';
  });

  // 密钥管理
  function getSecret() { return localStorage.getItem('clash_secret') ?? DEFAULT_SECRET; }
  document.getElementById('setSecretBtn').addEventListener('click', () => {
    const val = prompt('请输入控制面板密钥 (Secret)：', getSecret());
    if (val !== null) {
      localStorage.setItem('clash_secret', val.trim());
      fetchClashStatus();
      fetchPolicies();
    }
  });

  function formatBytes(bytes, isSpeed = false) {
    if (bytes === undefined || bytes === null || isNaN(bytes)) return '--';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let i = 0, num = Math.max(0, bytes);
    while (num >= 1024 && i < units.length - 1) { num /= 1024; i++; }
    return num.toFixed(i === 0 ? 0 : 1) + ' ' + units[i] + (isSpeed ? '/s' : '');
  }

  function formatUptime(sec) {
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    return d > 0 ? `${d}天${h}时` : `${h}时${m}分`;
  }

  function setErrBadge(id, val) {
    const el = document.getElementById(id);
    el.textContent = val;
    el.className = val === 0 ? 'ok' : val < 5 ? 'warn' : 'err';
  }

  // 平滑曲线 + 面积路径生成器
  function buildCardCurve(arr, maxVal, width = 236) {
    const coords = arr.map((v, i) => [
      (i / (arr.length - 1)) * width,
      26 - Math.min(1, Math.max(0, v) / maxVal) * 23
    ]);
    let line = `M ${coords[0][0].toFixed(1)},${coords[0][1].toFixed(1)}`;
    for (let i = 0; i < coords.length - 1; i++) {
      const [x0, y0] = coords[i];
      const [x1, y1] = coords[i + 1];
      const mx = ((x0 + x1) / 2).toFixed(1);
      const my = ((y0 + y1) / 2).toFixed(1);
      line += i === 0 ? ` L ${mx},${my}` : ` Q ${x0.toFixed(1)},${y0.toFixed(1)} ${mx},${my}`;
    }
    const last = coords[coords.length - 1];
    line += ` L ${last[0].toFixed(1)},${last[1].toFixed(1)}`;
    const area = `${line} L ${last[0].toFixed(1)},28 L 0,28 Z`;
    return { line, area, last };
  }

  function positionSparkDots(primaryEl, secondaryEl, pLast, sLast) {
    if (primaryEl) {
      primaryEl.style.left = `${(pLast[0] / 240) * 100}%`;
      primaryEl.style.top = `${(pLast[1] / 28) * 100}%`;
    }
    if (secondaryEl) {
      const overlap = Math.abs(pLast[1] - sLast[1]) < 3;
      const baseLeft = `${(sLast[0] / 240) * 100}%`;
      secondaryEl.style.left = overlap ? `calc(${baseLeft} - 6px)` : baseLeft;
      secondaryEl.style.top = `${(sLast[1] / 28) * 100}%`;
    }
  }

  // 1. 拉取多设备实时状态 + CPU/温度趋势图 + 卡片叠放切换
  function updateOwSparkline(cpuArr, tempArr) {
    const cpuEl = document.getElementById('owSparkCpu');
    const tempEl = document.getElementById('owSparkTemp');
    if (!cpuEl || !tempEl) return;
    const cpuC = buildCardCurve(cpuArr, 100);
    const tempC = buildCardCurve(tempArr, 100);
    cpuEl.setAttribute('d', cpuC.line);
    document.getElementById('owSparkCpuArea')?.setAttribute('d', cpuC.area);
    tempEl.setAttribute('d', tempC.line);
    document.getElementById('owSparkTempArea')?.setAttribute('d', tempC.area);
    positionSparkDots(
      document.getElementById('owSparkDot'),
      document.getElementById('owSparkTempDot'),
      cpuC.last,
      tempC.last
    );
  }

  function renderActiveDeviceData() {
    const dev = getActiveDevice();
    const st = getDeviceState(dev.id);
    const dot = document.getElementById('owDot');
    if (dot) {
      dot.className = st.online === true ? 'dot online' : st.online === false ? 'dot offline' : 'dot';
    }
    const d = st.data;
    if (!d) {
      document.getElementById('owUptime').textContent = '--';
      document.getElementById('owKernel').textContent = '--';
      document.getElementById('owLoad').textContent = '--';
      document.getElementById('owCpuText').textContent = '--';
      document.getElementById('owCpuBar').style.width = '0%';
      document.getElementById('owCpuBar').className = 'bar-fill';
      document.getElementById('owMemText').textContent = '--';
      document.getElementById('owMemBar').style.width = '0%';
      document.getElementById('owMemBar').className = 'bar-fill';
      document.getElementById('owSwapText').textContent = '--';
      document.getElementById('owSwapBar').style.width = '0%';
      ['err1m', 'err60m', 'err24h'].forEach(id => {
        const el = document.getElementById(id);
        if (el) { el.textContent = '--'; el.className = ''; }
      });
      updateOwSparkline(st.cpuHistory, st.tempHistory);
      return;
    }

    document.getElementById('owUptime').textContent = '运行 ' + formatUptime(d.uptime);
    document.getElementById('owKernel').textContent = d.kernel || '--';
    document.getElementById('owLoad').textContent = d.load;

    const tempStr = d.temp > 0 ? ` / ${d.temp}°C` : '';
    document.getElementById('owCpuText').textContent = `${d.cpu}%${tempStr}`;
    const cpuBar = document.getElementById('owCpuBar');
    cpuBar.style.width = d.cpu + '%';
    cpuBar.className = 'bar-fill' + (d.cpu > 85 ? ' danger' : d.cpu > 65 ? ' warn' : '');

    const memUsed = d.memTotal - d.memAvail;
    const memPct = d.memTotal > 0 ? Math.round((memUsed / d.memTotal) * 100) : 0;
    document.getElementById('owMemText').textContent =
      `${(memUsed / 1024).toFixed(0)} / ${(d.memTotal / 1024).toFixed(0)} MiB (${memPct}%)`;
    const memBar = document.getElementById('owMemBar');
    memBar.style.width = memPct + '%';
    memBar.className = 'bar-fill' + (memPct > 85 ? ' danger' : memPct > 70 ? ' warn' : '');

    const swapUsed = d.swapTotal - d.swapFree;
    const swapPct = d.swapTotal > 0 ? Math.round((swapUsed / d.swapTotal) * 100) : 0;
    document.getElementById('owSwapText').textContent =
      d.swapTotal > 0 ? `${(swapUsed / 1024).toFixed(0)} / ${(d.swapTotal / 1024).toFixed(0)} MiB (${swapPct}%)` : '未启用';
    document.getElementById('owSwapBar').style.width = swapPct + '%';

    setErrBadge('err1m', d.err1m);
    setErrBadge('err60m', d.err60m);
    setErrBadge('err24h', d.err24h);

    updateOwSparkline(st.cpuHistory, st.tempHistory);
  }

  const IS_DEMO_MODE = (() => {
    try {
      const host = location.hostname || '';
      const params = new URLSearchParams(location.search);
      return host === 'github.io' || host.endsWith('.github.io') || params.get('demo') === '1' || params.get('demo') === 'true';
    } catch {
      return false;
    }
  })();

  const demoState = {
    initialized: false,
    uptime: 14 * 86400 + 6 * 3600 + 28 * 60,
    cpu: 24,
    temp: 48,
    memAvail: 582000,
    upTotal: 1460288880,
    downTotal: 5175435264,
    conns: 42,
    memUsage: 68 * 1024 * 1024,
    proxies: 42
  };

  function clampVal(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  function nextDemoSysinfo(dev) {
    demoState.uptime += 3;
    demoState.cpu = Math.round(clampVal(demoState.cpu + (Math.random() - 0.48) * 10, 10, 56));
    demoState.temp = Number(clampVal(demoState.temp + (Math.random() - 0.5) * 1.6, 43, 57).toFixed(1));
    demoState.memAvail = Math.round(clampVal(demoState.memAvail + (Math.random() - 0.5) * 18000, 480000, 680000));
    const l1 = (demoState.cpu / 100 * 1.6 + 0.08).toFixed(2);
    const l5 = (demoState.cpu / 100 * 1.4 + 0.12).toFixed(2);
    const l15 = (demoState.cpu / 100 * 1.2 + 0.15).toFixed(2);
    return {
      memTotal: 1048576,
      memAvail: demoState.memAvail,
      swapTotal: 262144,
      swapFree: 248320,
      load: `${l1} ${l5} ${l15}`,
      uptime: demoState.uptime,
      cpu: demoState.cpu,
      temp: demoState.temp,
      kernel: '6.6.86-demo',
      model: dev?.name ? `${dev.name} · Demo` : 'GL-MT3600BE · Demo',
      err1m: 0,
      err60m: 0,
      err24h: 2
    };
  }

  async function fetchOpenWrt() {
    if (ROUTER_CONFIG.showRouterCard === false) return;
    const list = getDevices();
    if (IS_DEMO_MODE) {
      list.forEach((dev) => {
        const st = getDeviceState(dev.id);
        if (!st._demoSeeded) {
          st._demoSeeded = true;
          for (let i = 0; i < st.cpuHistory.length; i++) {
            st.cpuHistory[i] = Math.round(18 + Math.sin(i * 0.5) * 8 + Math.random() * 6);
            st.tempHistory[i] = Number((47 + Math.cos(i * 0.4) * 2.5 + Math.random()).toFixed(1));
          }
        }
        const d = nextDemoSysinfo(dev);
        st.online = true;
        st.data = d;
        if (d.model) st.detectedModel = d.model;
        st.cpuHistory.push(Number(d.cpu) || 0); st.cpuHistory.shift();
        st.tempHistory.push(Number(d.temp) || 0); st.tempHistory.shift();
      });
      applyRouterConfig();
      renderActiveDeviceData();
      return;
    }
    await Promise.allSettled(list.map(async (dev) => {
      const st = getDeviceState(dev.id);
      try {
        const res = await fetch(getDeviceSysinfoUrl(dev));
        if (!res.ok) throw new Error();
        const d = await res.json();
        st.online = true;
        st.data = d;
        if (d.model) st.detectedModel = d.model;
        st.cpuHistory.push(Number(d.cpu) || 0); st.cpuHistory.shift();
        st.tempHistory.push(Number(d.temp) || 0); st.tempHistory.shift();
      } catch {
        st.online = false;
      }
    }));
    applyRouterConfig();
    renderActiveDeviceData();
  }

  // 硬件卡片左右按钮、底部圆点、悬停暂停与移动端手势切换
  document.getElementById('devicePrevBtn')?.addEventListener('click', () => switchDevice(activeDeviceIdx - 1, true));
  document.getElementById('deviceNextBtn')?.addEventListener('click', () => switchDevice(activeDeviceIdx + 1, true));
  document.getElementById('deviceDots')?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-dev-idx]');
    if (!btn) return;
    const idx = Number(btn.dataset.devIdx);
    if (!Number.isNaN(idx) && idx !== activeDeviceIdx) switchDevice(idx, true);
  });
  const routerPanelEl = document.getElementById('routerPanel');
  if (routerPanelEl) {
    routerPanelEl.addEventListener('mouseenter', () => { routerPanelHovered = true; });
    routerPanelEl.addEventListener('mouseleave', () => { routerPanelHovered = false; });
    let touchStartX = 0, touchStartY = 0;
    routerPanelEl.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }, { passive: true });
    routerPanelEl.addEventListener('touchend', (e) => {
      if (getDevices().length <= 1 || !e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        switchDevice(activeDeviceIdx + (dx < 0 ? 1 : -1), true);
      }
    }, { passive: true });
  }

  // 2. 拉取代理内核状态 + 实时速率曲线 + 模式切换
  let lastUp = null, lastDown = null, lastTime = null;
  let currentClashMode = 'rule';
  const SPARK_MAX = 24;
  const downHistory = new Array(SPARK_MAX).fill(0);
  const upHistory = new Array(SPARK_MAX).fill(0);

  function updateSparkline() {
    const downEl = document.getElementById('ocSparkDown');
    const upEl = document.getElementById('ocSparkUp');
    if (!downEl || !upEl) return;
    const peak = Math.max(1024, ...downHistory, ...upHistory);
    const downC = buildCardCurve(downHistory, peak);
    const upC = buildCardCurve(upHistory, peak);
    downEl.setAttribute('d', downC.line);
    document.getElementById('ocSparkDownArea')?.setAttribute('d', downC.area);
    upEl.setAttribute('d', upC.line);
    document.getElementById('ocSparkUpArea')?.setAttribute('d', upC.area);
    positionSparkDots(
      document.getElementById('ocSparkDot'),
      document.getElementById('ocSparkUpDot'),
      downC.last,
      upC.last
    );
  }

  document.getElementById('ocMode').addEventListener('click', async () => {
    const modes = ['rule', 'global', 'direct'];
    const nextMode = modes[(modes.indexOf(currentClashMode) + 1) % modes.length];
    if (IS_DEMO_MODE) {
      currentClashMode = nextMode;
      document.getElementById('ocMode').textContent = nextMode.toUpperCase();
      const toastEl = document.querySelector('.g-toast');
      if (toastEl) {
        toastEl.textContent = `已切换为 ${nextMode.toUpperCase()} 模式（演示）`;
        toastEl.classList.add('show');
        clearTimeout(window.__modeToastTimer);
        window.__modeToastTimer = setTimeout(() => toastEl.classList.remove('show'), 2000);
      }
      return;
    }
    const apiBase = getClashApiBase();
    const secret = getSecret();
    const headers = { ...(secret ? { Authorization: `Bearer ${secret}` } : {}), 'Content-Type': 'application/json' };
    try {
      const res = await fetch(`${apiBase}/configs`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ mode: nextMode })
      });
      if (!res.ok) throw new Error();
      currentClashMode = nextMode;
      document.getElementById('ocMode').textContent = nextMode.toUpperCase();
      const toastEl = document.querySelector('.g-toast');
      if (toastEl) {
        toastEl.textContent = `已切换为 ${nextMode.toUpperCase()} 模式`;
        toastEl.classList.add('show');
        clearTimeout(window.__modeToastTimer);
        window.__modeToastTimer = setTimeout(() => toastEl.classList.remove('show'), 2000);
      }
    } catch {}
  });

  async function fetchClashStatus() {
    const dot = document.getElementById('ocDot');
    const modeEl = document.getElementById('ocMode');

    if (IS_DEMO_MODE) {
      if (!demoState.initialized) {
        demoState.initialized = true;
        for (let i = 0; i < SPARK_MAX; i++) {
          downHistory[i] = Math.round((450 + Math.sin(i * 0.6) * 280 + Math.random() * 600) * 1024);
          upHistory[i] = Math.round((90 + Math.cos(i * 0.5) * 45 + Math.random() * 110) * 1024);
        }
      }
      dot.className = 'dot online';
      modeEl.textContent = currentClashMode.toUpperCase();
      const downSpd = Math.round((320 + Math.random() * 2400) * 1024);
      const upSpd = Math.round((65 + Math.random() * 420) * 1024);
      demoState.downTotal += downSpd * 2;
      demoState.upTotal += upSpd * 2;
      demoState.conns = Math.round(clampVal(demoState.conns + (Math.random() - 0.5) * 8, 24, 72));
      demoState.memUsage = Math.round(clampVal(demoState.memUsage + (Math.random() - 0.5) * 2 * 1024 * 1024, 58 * 1024 * 1024, 86 * 1024 * 1024));

      setOcValue('upSpeed', formatBytes(upSpd, true));
      setOcValue('downSpeed', formatBytes(downSpd, true));
      downHistory.push(downSpd); downHistory.shift();
      upHistory.push(upSpd); upHistory.shift();
      updateSparkline();

      setOcValue('conns', String(demoState.conns));
      setOcValue('totalTraffic', formatBytes(demoState.upTotal + demoState.downTotal));
      setOcValue('downTotal', formatBytes(demoState.downTotal));
      setOcValue('upTotal', formatBytes(demoState.upTotal));
      setOcValue('memUsage', formatBytes(demoState.memUsage));
      return;
    }

    const apiBase = getClashApiBase();
    const secret = getSecret();
    const headers = secret ? { Authorization: `Bearer ${secret}` } : {};

    try {
      const [cfgRes, connRes] = await Promise.all([
        fetch(`${apiBase}/configs`, { headers }),
        fetch(`${apiBase}/connections`, { headers })
      ]);
      if (!cfgRes.ok || !connRes.ok) throw new Error();
      const cfg = await cfgRes.json();
      const conn = await connRes.json();
      const now = Date.now();

      dot.className = 'dot online';
      currentClashMode = (cfg.mode || 'rule').toLowerCase();
      modeEl.textContent = currentClashMode.toUpperCase();

      const upTotal = conn.uploadTotal || 0;
      const downTotal = conn.downloadTotal || 0;
      if (lastTime !== null) {
        const dt = Math.max(0.5, (now - lastTime) / 1000);
        const upSpd = Math.max(0, (upTotal - lastUp) / dt);
        const downSpd = Math.max(0, (downTotal - lastDown) / dt);
        setOcValue('upSpeed', formatBytes(upSpd, true));
        setOcValue('downSpeed', formatBytes(downSpd, true));
        downHistory.push(downSpd); downHistory.shift();
        upHistory.push(upSpd); upHistory.shift();
        updateSparkline();
      }
      lastUp = upTotal; lastDown = downTotal; lastTime = now;
      setOcValue('conns', String((conn.connections || []).length));
      setOcValue('totalTraffic', formatBytes(upTotal + downTotal));
      setOcValue('downTotal', formatBytes(downTotal));
      setOcValue('upTotal', formatBytes(upTotal));
      if (typeof conn.memory === 'number') {
        setOcValue('memUsage', formatBytes(conn.memory));
      }
    } catch {
      dot.className = 'dot offline';
      modeEl.textContent = '离线 / 密钥错误';
    }
  }

  // 3. 拉取策略组统计
  async function fetchPolicies() {
    if (IS_DEMO_MODE) {
      setOcValue('proxyCount', String(demoState.proxies));
      return;
    }
    const apiBase = getClashApiBase();
    const secret = getSecret();
    const headers = secret ? { Authorization: `Bearer ${secret}` } : {};
    try {
      const res = await fetch(`${apiBase}/proxies`, { headers });
      if (!res.ok) throw new Error();
      const data = await res.json();
      const proxies = data.proxies || {};
      const nodeCount = Object.values(proxies).filter(
        p => !['Selector', 'URLTest', 'Fallback', 'LoadBalance', 'Direct', 'Reject', 'Pass', 'Compatible'].includes(p.type)
      ).length;
      setOcValue('proxyCount', String(nodeCount));
    } catch {}
  }

  document.getElementById('refreshPolicyBtn').addEventListener('click', fetchPolicies);

  fetchOpenWrt();
  fetchClashStatus();
  fetchPolicies();
  setInterval(fetchOpenWrt, 3000);
  setInterval(fetchClashStatus, 2000);
})();
