(function () {
  const APP_VERSION = '2.3.6';
  const UPDATE_AUTO_KEY = 'nav_auto_check_update';
  const UPDATE_CACHE_KEY = 'nav_update_cache';
  const ONBOARD_KEY = 'nav_onboarded';
  const WP_CONFIG_KEY = 'nav_wallpaper_config';
  const BING_DAILY_URL = 'https://bing.biturl.top/?resolution=1920&format=image&index=0&mkt=zh-CN';
  const BING_RANDOM_URL = 'https://bing.biturl.top/?resolution=1920&format=image&index=random&mkt=zh-CN';
  const PICSUM_URL = 'https://picsum.photos/1920/1080';

  const PROXY_PRESETS = [
    { id: 'openclash', label: 'OpenClash (路由器)', proxyName: 'OpenClash', clashApiUrl: '', clashPort: 9090 },
    { id: 'mihomo', label: 'Mihomo / Clash Verge (本机)', proxyName: 'Mihomo', clashApiUrl: 'http://127.0.0.1:9097', clashPort: 9097 },
    { id: 'sparkle', label: 'Sparkle (本机)', proxyName: 'Sparkle', clashApiUrl: 'http://127.0.0.1:9090', clashPort: 9090 },
    { id: 'flclash', label: 'FlClash (本机)', proxyName: 'FlClash', clashApiUrl: 'http://127.0.0.1:9090', clashPort: 9090 }
  ];

  const ROUTER_PRESETS = [
    { id: 'auto', label: '自动识别 (OpenWrt)', mode: 'auto', name: 'OpenWrt', sysinfoUrl: '', showAdminLink: false, adminLabel: '管理后台', showRouterCard: true },
    { id: 'local_pc', label: '本机电脑 (local-server.py)', mode: 'auto', name: 'My PC', sysinfoUrl: 'http://127.0.0.1:18080/cgi-bin/sysinfo', showAdminLink: false, adminLabel: '管理后台', showRouterCard: true },
    { id: 'mt3600be', label: 'GL.iNet MT3600BE', mode: 'custom', name: 'MT3600BE', sysinfoUrl: '', showAdminLink: true, adminLabel: 'GL.iNet', showRouterCard: true },
    { id: 'mt6000', label: 'GL.iNet MT6000 (Flint 2)', mode: 'custom', name: 'MT6000', showAdminLink: true, adminLabel: 'GL.iNet' },
    { id: 'mt3000', label: 'GL.iNet MT3000 (Beryl AX)', mode: 'custom', name: 'MT3000', showAdminLink: true, adminLabel: 'GL.iNet' },
    { id: 'ax6000', label: '小米 AX6000', mode: 'custom', name: 'Redmi / 小米 AX6000', showAdminLink: false, adminLabel: '管理后台' },
    { id: 'ax3000t', label: '小米 AX3000T', mode: 'custom', name: '小米 AX3000T', showAdminLink: false, adminLabel: '管理后台' },
    { id: 'nanopi', label: 'NanoPi R4S / R5S / R6S', mode: 'custom', name: 'NanoPi', showAdminLink: false, adminLabel: '管理后台' },
    { id: 'x86', label: 'x86_64 软路由', mode: 'custom', name: 'x86 软路由', showAdminLink: false, adminLabel: '管理后台' },
    { id: 'istoreos', label: 'iStoreOS', mode: 'custom', name: 'iStoreOS', showAdminLink: true, adminLabel: 'iStoreOS' }
  ];

  const WEATHER_FX_OPTIONS = [
    { id: 'auto', label: '自动（跟随实时天气）' },
    { id: 'off', label: '关闭特效' },
    { id: 'snow', label: '下雪' },
    { id: 'rain', label: '下雨' },
    { id: 'drizzle', label: '毛毛雨' },
    { id: 'storm', label: '雷雨' },
    { id: 'fog', label: '薄雾' },
    { id: 'cloudy', label: '多云' },
    { id: 'sun', label: '晴朗微光' }
  ];

  const WORLD_CLOCK_PRESETS = [
    { label: '东京', tz: 'Asia/Tokyo' },
    { label: '首尔', tz: 'Asia/Seoul' },
    { label: '新加坡', tz: 'Asia/Singapore' },
    { label: '悉尼', tz: 'Australia/Sydney' },
    { label: '迪拜', tz: 'Asia/Dubai' },
    { label: '莫斯科', tz: 'Europe/Moscow' },
    { label: '法兰克福', tz: 'Europe/Berlin' },
    { label: '巴黎', tz: 'Europe/Paris' },
    { label: '伦敦', tz: 'Europe/London' },
    { label: '纽约', tz: 'America/New_York' },
    { label: '洛杉矶', tz: 'America/Los_Angeles' },
    { label: '温哥华', tz: 'America/Vancouver' }
  ];

  // --- IndexedDB 存储本地上传的壁纸（支持高清大图，不占 localStorage 配额） ---
  const IDB_NAME = 'openwrt_nav_db';
  const IDB_STORE = 'assets';
  function openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function saveLocalWallpaperBlob(blob) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(blob, 'wallpaper');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
  async function loadLocalWallpaperBlob() {
    try {
      const db = await openDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get('wallpaper');
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return null;
    }
  }
  async function clearLocalWallpaperBlob() {
    try {
      const db = await openDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete('wallpaper');
        tx.oncomplete = () => resolve();
      });
    } catch {}
  }

  let localObjectUrl = null;
  function getWpConfig() {
    const def = { type: 'bing', url: '', blur: 14, brightness: 0.55 };
    try {
      const raw = localStorage.getItem(WP_CONFIG_KEY);
      if (raw) return Object.assign(def, JSON.parse(raw));
    } catch {}
    return def;
  }
  function saveWpConfig(cfg) {
    localStorage.setItem(WP_CONFIG_KEY, JSON.stringify(cfg));
  }

  let bgLoadSeq = 0;
  function loadAndFadeWallpaper(url) {
    const seq = ++bgLoadSeq;
    const root = document.documentElement;
    const img = new Image();
    img.onload = () => {
      if (seq !== bgLoadSeq) return;
      root.style.setProperty('--bg-image', `url("${url}")`);
      requestAnimationFrame(() => document.body.classList.add('bg-ready'));
    };
    img.onerror = () => {
      if (seq !== bgLoadSeq) return;
      document.body.classList.remove('bg-ready');
    };
    img.src = url;
  }

  async function applyWallpaper() {
    const cfg = getWpConfig();
    const root = document.documentElement;
    root.style.setProperty('--bg-blur', `${cfg.blur}px`);
    root.style.setProperty('--bg-brightness', String(cfg.brightness));
    document.body.classList.remove('bg-gradient-mode');

    if (cfg.type === 'gradient') {
      bgLoadSeq++;
      document.body.classList.add('bg-gradient-mode');
      document.body.classList.remove('bg-ready');
      root.style.setProperty('--bg-image', 'none');
      return;
    }

    if (cfg.type === 'local') {
      const blob = await loadLocalWallpaperBlob();
      if (blob) {
        if (localObjectUrl) URL.revokeObjectURL(localObjectUrl);
        localObjectUrl = URL.createObjectURL(blob);
        loadAndFadeWallpaper(localObjectUrl);
        return;
      }
      // 如果本地壁纸不存在，回退到 Bing 每日壁纸
    }

    if (cfg.type === 'url' && cfg.url && cfg.url.trim()) {
      loadAndFadeWallpaper(cfg.url.trim());
      return;
    }

    loadAndFadeWallpaper(BING_DAILY_URL);
  }
  applyWallpaper();

  // --- Toast 提示 ---
  function toast(msg) {
    const el = document.querySelector('.g-toast');
    if (el) {
      el.textContent = msg;
      el.classList.add('show');
      clearTimeout(window.__sToastTimer);
      window.__sToastTimer = setTimeout(() => el.classList.remove('show'), 2200);
    }
  }

  function esc(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // --- 构建设置弹窗 DOM ---
  const mask = document.createElement('div');
  mask.className = 's-modal-mask';
  mask.id = 'settingsModalMask';
  mask.innerHTML = `
    <div class="s-modal" role="dialog" aria-modal="true" aria-label="自定义设置">
      <div class="s-header">
        <div class="s-title">自定义设置</div>
        <button class="s-close" id="sCloseBtn" type="button" title="关闭">✕</button>
      </div>
      <div class="s-tabs" id="sTabs">
        <button class="s-tab active" data-tab="engines" type="button">搜索引擎</button>
        <button class="s-tab" data-tab="bookmarks" type="button">常用站点</button>
        <button class="s-tab" data-tab="openclash" type="button">OpenClash 卡片</button>
        <button class="s-tab" data-tab="router" type="button">内核与设备</button>
        <button class="s-tab" data-tab="appearance" type="button">壁纸与特效</button>
        <button class="s-tab" data-tab="about" type="button">关于</button>
      </div>
      <div class="s-body" id="sBody"></div>
    </div>`;
  document.body.appendChild(mask);

  let activeTab = 'engines';
  let editingEngineIdx = -1;
  let editingBookmarkIdx = -1;

  function openSettings(tab = 'engines') {
    activeTab = tab;
    editingEngineIdx = -1;
    editingBookmarkIdx = -1;
    mask.classList.add('open');
    renderTabs();
    renderBody();
  }
  function closeSettings() {
    mask.classList.remove('open');
  }

  document.getElementById('sCloseBtn').addEventListener('click', closeSettings);
  mask.addEventListener('click', (e) => { if (e.target === mask) closeSettings(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && mask.classList.contains('open')) closeSettings();
  });

  document.getElementById('openSettingsBtn')?.addEventListener('click', () => openSettings('engines'));
  document.getElementById('editBookmarksBtn')?.addEventListener('click', () => openSettings('bookmarks'));
  document.getElementById('editOcCardsBtn')?.addEventListener('click', () => openSettings('openclash'));
  document.getElementById('editRouterBtn')?.addEventListener('click', () => openSettings('router'));

  document.getElementById('sTabs').addEventListener('click', (e) => {
    const btn = e.target.closest('.s-tab');
    if (!btn || btn.dataset.tab === activeTab) return;
    activeTab = btn.dataset.tab;
    editingEngineIdx = -1;
    editingBookmarkIdx = -1;
    renderTabs();
    renderBody(true);
  });

  function renderTabs() {
    document.querySelectorAll('#sTabs .s-tab').forEach(b => {
      b.classList.toggle('active', b.dataset.tab === activeTab);
    });
  }

  function renderBody(animate = false) {
    const body = document.getElementById('sBody');
    if (animate) {
      body.classList.remove('s-tab-enter');
      body.scrollTop = 0;
    }
    if (activeTab === 'engines') renderEnginesTab(body);
    else if (activeTab === 'bookmarks') renderBookmarksTab(body);
    else if (activeTab === 'openclash') renderOpenClashTab(body);
    else if (activeTab === 'router') renderRouterTab(body);
    else if (activeTab === 'appearance') renderAppearanceTab(body);
    else if (activeTab === 'about') renderAboutTab(body);
    if (animate) {
      void body.offsetWidth;
      body.classList.add('s-tab-enter');
    }
  }

  // --- OpenClash 卡片自定义 Tab ---
  function renderOpenClashTab(body) {
    const selected = window.NavApp.getOcCards();
    const metrics = window.NavApp.OC_METRICS;

    body.innerHTML = `
      <div class="s-group">
        <div class="s-group-head">
          <div class="s-group-title">选择要展示的监控指标（建议 4 或 6 项）</div>
          <button class="s-mini-btn" id="ocResetBtn" type="button">恢复默认 6 项</button>
        </div>
        <div class="s-group-desc">点击下方标签可开启或关闭对应小卡片，卡片会自动铺满 OpenClash 面板。</div>
        <div class="s-chips" id="ocMetricChips">
          ${metrics.map(m => `
            <button class="s-chip ${selected.includes(m.id) ? 'active' : ''}" data-metric="${m.id}" type="button">${esc(m.label)}</button>
          `).join('')}
        </div>
      </div>

      <div class="s-group">
        <div class="s-group-title">已启用卡片排序 (${selected.length})</div>
        <div class="s-list" id="ocOrderList">
          ${selected.map((id, idx) => {
            const m = metrics.find(x => x.id === id);
            return `
              <div class="s-row">
                <div class="s-row-info">
                  <div class="s-row-title">${esc(m ? m.label : id)}</div>
                </div>
                <div class="s-row-actions">
                  <button class="s-mini-btn" data-act="up" data-idx="${idx}" type="button" title="上移">↑</button>
                  <button class="s-mini-btn" data-act="down" data-idx="${idx}" type="button" title="下移">↓</button>
                  <button class="s-mini-btn danger" data-act="del" data-idx="${idx}" type="button">移除</button>
                </div>
              </div>`;
          }).join('')}
        </div>
      </div>
    `;

    document.getElementById('ocResetBtn').addEventListener('click', () => {
      window.NavApp.saveOcCards(window.NavApp.DEFAULT_OC_CARDS.slice());
      toast('已恢复默认 6 项卡片');
      renderBody();
    });

    document.getElementById('ocMetricChips').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-metric]');
      if (!btn) return;
      const id = btn.dataset.metric;
      const next = selected.slice();
      const idx = next.indexOf(id);
      if (idx >= 0) {
        if (next.length <= 2) { toast('至少保留 2 个小卡片'); return; }
        next.splice(idx, 1);
      } else {
        next.push(id);
      }
      window.NavApp.saveOcCards(next);
      renderBody();
    });

    document.getElementById('ocOrderList').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const idx = Number(btn.dataset.idx);
      const act = btn.dataset.act;
      const next = selected.slice();
      if (act === 'del') {
        if (next.length <= 2) { toast('至少保留 2 个小卡片'); return; }
        next.splice(idx, 1);
      } else if (act === 'up' && idx > 0) {
        [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
      } else if (act === 'down' && idx < next.length - 1) {
        [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
      }
      window.NavApp.saveOcCards(next);
      renderBody();
    });
  }

  // --- 1. 搜索引擎 Tab ---
  function renderEnginesTab(body) {
    const list = window.NavApp.getEngines();
    const editing = editingEngineIdx >= 0 ? list[editingEngineIdx] : null;

    body.innerHTML = `
      <div class="s-group">
        <div class="s-group-head">
          <div class="s-group-title">${editing ? '编辑搜索引擎' : '添加搜索引擎'}</div>
          ${editing ? '<button class="s-mini-btn" id="engCancelEdit" type="button">取消编辑</button>' : ''}
        </div>
        <div class="s-form-grid">
          <div class="s-field">
            <label class="s-label">名称</label>
            <input class="s-input" id="engName" placeholder="例如：Google、Bilibili" value="${esc(editing?.name || '')}" />
          </div>
          <div class="s-field">
            <label class="s-label">切换快捷键（点击后直接按组合键）</label>
            <input class="s-input" id="engShortcut" placeholder="如 Alt+1（留空则无快捷键）" value="${esc(editing?.shortcut || '')}" />
          </div>
          <div class="s-field full">
            <label class="s-label">搜索网址前缀（关键词会拼接在末尾）</label>
            <input class="s-input" id="engUrl" placeholder="https://www.google.com/search?q=" value="${esc(editing?.url || '')}" />
          </div>
        </div>
        <div class="s-btn-row">
          <button class="s-btn primary" id="engSaveBtn" type="button">${editing ? '保存修改' : '添加引擎'}</button>
        </div>
      </div>

      <div class="s-group">
        <div class="s-group-head">
          <div class="s-group-title">已配置的搜索引擎 (${list.length})</div>
          <button class="s-mini-btn" id="engResetBtn" type="button">恢复默认</button>
        </div>
        <div class="s-list" id="engList">
          ${list.map((eng, idx) => `
            <div class="s-row">
              <div class="s-row-info">
                <div class="s-row-title">
                  <span>${esc(eng.name)}</span>
                  ${eng.shortcut ? `<span class="engine-kbd">${esc(eng.shortcut)}</span>` : ''}
                </div>
                <div class="s-row-sub">${esc(eng.url)}</div>
              </div>
              <div class="s-row-actions">
                <button class="s-mini-btn" data-act="up" data-idx="${idx}" type="button" title="上移">↑</button>
                <button class="s-mini-btn" data-act="down" data-idx="${idx}" type="button" title="下移">↓</button>
                <button class="s-mini-btn" data-act="edit" data-idx="${idx}" type="button">编辑</button>
                <button class="s-mini-btn danger" data-act="del" data-idx="${idx}" type="button">删除</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    // 快捷键录制
    const scInput = document.getElementById('engShortcut');
    scInput.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace' || e.key === 'Delete') {
        scInput.value = '';
        return;
      }
      if (['Alt', 'Control', 'Shift', 'Meta', 'Tab', 'Escape'].includes(e.key)) return;
      if (e.altKey || e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const parts = [];
        if (e.ctrlKey) parts.push('Ctrl');
        if (e.altKey) parts.push('Alt');
        if (e.shiftKey) parts.push('Shift');
        if (e.metaKey) parts.push('Meta');
        let k = e.code.startsWith('Digit') ? e.code.slice(5)
          : e.code.startsWith('Key') ? e.code.slice(3)
          : e.key.toUpperCase();
        parts.push(k);
        scInput.value = parts.join('+');
      }
    });

    document.getElementById('engCancelEdit')?.addEventListener('click', () => {
      editingEngineIdx = -1;
      renderBody();
    });

    document.getElementById('engSaveBtn').addEventListener('click', () => {
      const name = document.getElementById('engName').value.trim();
      const url = document.getElementById('engUrl').value.trim();
      const shortcut = document.getElementById('engShortcut').value.trim();
      if (!name || !url) {
        toast('请填写搜索引擎名称和搜索网址');
        return;
      }
      const next = list.slice();
      if (editingEngineIdx >= 0) {
        next[editingEngineIdx] = Object.assign({}, next[editingEngineIdx], { name, url, shortcut });
        editingEngineIdx = -1;
        toast('搜索引擎已更新');
      } else {
        next.push({ id: 'eng_' + Date.now(), name, url, shortcut });
        toast('已添加搜索引擎');
      }
      window.NavApp.saveEngines(next);
      renderBody();
    });

    document.getElementById('engResetBtn').addEventListener('click', () => {
      window.NavApp.saveEngines(JSON.parse(JSON.stringify(window.NavApp.DEFAULT_ENGINES)));
      editingEngineIdx = -1;
      toast('已恢复默认搜索引擎');
      renderBody();
    });

    document.getElementById('engList').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const idx = Number(btn.dataset.idx);
      const act = btn.dataset.act;
      const next = list.slice();
      if (act === 'edit') {
        editingEngineIdx = idx;
        renderBody();
        return;
      }
      if (act === 'del') {
        if (next.length <= 1) { toast('至少保留一个搜索引擎'); return; }
        next.splice(idx, 1);
        editingEngineIdx = -1;
      } else if (act === 'up' && idx > 0) {
        [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
      } else if (act === 'down' && idx < next.length - 1) {
        [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
      }
      window.NavApp.saveEngines(next);
      renderBody();
    });
  }

  // --- 2. 常用站点 Tab ---
  function renderBookmarksTab(body) {
    const list = window.NavApp.getBookmarks();
    const editing = editingBookmarkIdx >= 0 ? list[editingBookmarkIdx] : null;

    body.innerHTML = `
      <div class="s-group">
        <div class="s-group-head">
          <div class="s-group-title">${editing ? '编辑常用站点' : '添加常用站点'}</div>
          ${editing ? '<button class="s-mini-btn" id="bmCancelEdit" type="button">取消编辑</button>' : ''}
        </div>
        <div class="s-form-grid">
          <div class="s-field">
            <label class="s-label">站点名称</label>
            <input class="s-input" id="bmName" placeholder="例如：GitHub / NAS" value="${esc(editing?.name || '')}" />
          </div>
          <div class="s-field">
            <label class="s-label">简短描述</label>
            <input class="s-input" id="bmDesc" placeholder="例如：代码托管" value="${esc(editing?.desc || '')}" />
          </div>
          <div class="s-field">
            <label class="s-label">分组（可填 常用网站 / 内网服务 等）</label>
            <input class="s-input" id="bmGroup" placeholder="常用网站" value="${esc(editing?.group || '常用网站')}" />
          </div>
          <div class="s-field">
            <label class="s-label">快速选择分组</label>
            <div class="s-chips" id="bmGroupQuick">
              <button class="s-chip" data-grp="常用网站" type="button">常用网站</button>
              <button class="s-chip" data-grp="内网服务" type="button">内网服务</button>
              <button class="s-chip" data-grp="AI 工具" type="button">AI 工具</button>
            </div>
          </div>
          <div class="s-field full">
            <label class="s-label">网址 (URL)</label>
            <input class="s-input" id="bmUrl" placeholder="https://github.com" value="${esc(editing?.url || '')}" />
          </div>
          <div class="s-field full">
            <label class="s-label">自定义图标地址（可选，留空自动获取站点图标）</label>
            <input class="s-input" id="bmIcon" placeholder="留空自动识别 Favicon" value="${esc(editing?.icon || '')}" />
          </div>
        </div>
        <div class="s-btn-row">
          <button class="s-btn primary" id="bmSaveBtn" type="button">${editing ? '保存修改' : '添加站点'}</button>
        </div>
      </div>

      <div class="s-group">
        <div class="s-group-head">
          <div class="s-group-title">已添加站点 (${list.length}) · 支持拖拽排序</div>
          <button class="s-mini-btn" id="bmResetBtn" type="button">恢复默认</button>
        </div>
        <div class="s-list" id="bmList">
          ${list.map((bm, idx) => `
            <div class="s-row" draggable="true" data-drag-idx="${idx}">
              <span class="s-drag-handle" title="按住拖拽排序">⋮⋮</span>
              <div class="s-row-info">
                <div class="s-row-title">
                  <span>${esc(bm.name)}</span>
                  <span class="engine-kbd">${esc(bm.group || '常用网站')}</span>
                </div>
                <div class="s-row-sub">${esc(bm.desc ? bm.desc + ' · ' : '')}${esc(bm.url)}</div>
              </div>
              <div class="s-row-actions">
                <button class="s-mini-btn" data-act="up" data-idx="${idx}" type="button" title="上移">↑</button>
                <button class="s-mini-btn" data-act="down" data-idx="${idx}" type="button" title="下移">↓</button>
                <button class="s-mini-btn" data-act="edit" data-idx="${idx}" type="button">编辑</button>
                <button class="s-mini-btn danger" data-act="del" data-idx="${idx}" type="button">删除</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    document.getElementById('bmGroupQuick')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-grp]');
      if (!btn) return;
      document.getElementById('bmGroup').value = btn.dataset.grp;
    });

    document.getElementById('bmCancelEdit')?.addEventListener('click', () => {
      editingBookmarkIdx = -1;
      renderBody();
    });

    document.getElementById('bmSaveBtn').addEventListener('click', () => {
      const name = document.getElementById('bmName').value.trim();
      const desc = document.getElementById('bmDesc').value.trim();
      const group = document.getElementById('bmGroup').value.trim() || '常用网站';
      let url = document.getElementById('bmUrl').value.trim();
      const icon = document.getElementById('bmIcon').value.trim();
      if (!name || !url) {
        toast('请填写站点名称和网址');
        return;
      }
      if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
      const next = list.slice();
      if (editingBookmarkIdx >= 0) {
        next[editingBookmarkIdx] = { name, desc, url, icon, group };
        editingBookmarkIdx = -1;
        toast('站点已更新');
      } else {
        next.push({ name, desc, url, icon, group });
        toast('已添加常用站点');
      }
      window.NavApp.saveBookmarks(next);
      renderBody();
    });

    const bmListEl = document.getElementById('bmList');
    let dragFromIdx = -1;
    bmListEl.addEventListener('dragstart', (e) => {
      const row = e.target.closest('.s-row[data-drag-idx]');
      if (!row) return;
      dragFromIdx = Number(row.dataset.dragIdx);
      row.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    });
    bmListEl.addEventListener('dragend', () => {
      bmListEl.querySelectorAll('.s-row').forEach(r => r.classList.remove('dragging', 'drag-over'));
      dragFromIdx = -1;
    });
    bmListEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      const row = e.target.closest('.s-row[data-drag-idx]');
      bmListEl.querySelectorAll('.s-row').forEach(r => r.classList.remove('drag-over'));
      if (row && Number(row.dataset.dragIdx) !== dragFromIdx) row.classList.add('drag-over');
    });
    bmListEl.addEventListener('drop', (e) => {
      e.preventDefault();
      const row = e.target.closest('.s-row[data-drag-idx]');
      if (!row || dragFromIdx < 0) return;
      const toIdx = Number(row.dataset.dragIdx);
      if (toIdx === dragFromIdx) return;
      const next = list.slice();
      const [moved] = next.splice(dragFromIdx, 1);
      next.splice(toIdx, 0, moved);
      window.NavApp.saveBookmarks(next);
      renderBody();
    });

    document.getElementById('bmResetBtn').addEventListener('click', () => {
      window.NavApp.saveBookmarks(JSON.parse(JSON.stringify(window.NavApp.DEFAULT_BOOKMARKS)));
      editingBookmarkIdx = -1;
      toast('已恢复默认常用站点');
      renderBody();
    });

    document.getElementById('bmList').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const idx = Number(btn.dataset.idx);
      const act = btn.dataset.act;
      const next = list.slice();
      if (act === 'edit') {
        editingBookmarkIdx = idx;
        renderBody();
        return;
      }
      if (act === 'del') {
        next.splice(idx, 1);
        editingBookmarkIdx = -1;
      } else if (act === 'up' && idx > 0) {
        [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
      } else if (act === 'down' && idx < next.length - 1) {
        [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
      }
      window.NavApp.saveBookmarks(next);
      renderBody();
    });
  }

  // --- 3. 代理内核与设备 Tab ---
  let editingDeviceIdx = 0;

  function renderRouterTab(body) {
    const cfg = window.NavApp.getRouterConfig();
    const devices = window.NavApp.getDevices();
    if (editingDeviceIdx >= devices.length || editingDeviceIdx < 0) {
      editingDeviceIdx = Math.min(window.NavApp.getActiveDeviceIndex(), devices.length - 1);
    }
    const curDev = devices[editingDeviceIdx] || devices[0];
    const detected = window.NavApp.getDetectedModel();
    const autoSec = Number(cfg.deviceAutoSwitchSec) || 0;

    body.innerHTML = `
      <div class="s-group">
        <div class="s-group-title">代理客户端预设（支持路由器与本机电脑）</div>
        <div class="s-group-desc">支持 OpenClash、Mihomo / Clash Verge、Sparkle、FlClash 等兼容 Clash API 的客户端。本机使用请在客户端中开启外部控制（External Controller）。</div>
        <div class="s-chips" id="proxyPresets">
          ${PROXY_PRESETS.map(p => `
            <button class="s-chip ${(cfg.proxyName === p.proxyName && (cfg.clashApiUrl || '') === p.clashApiUrl) ? 'active' : ''}" data-proxy="${p.id}" type="button">${esc(p.label)}</button>
          `).join('')}
        </div>
        <div class="s-form-grid">
          <div class="s-field">
            <label class="s-label">左侧代理卡片名称</label>
            <input class="s-input" id="rtProxyName" placeholder="例如：OpenClash / Mihomo / Sparkle / FlClash" value="${esc(cfg.proxyName || 'OpenClash')}" />
          </div>
          <div class="s-field">
            <label class="s-label">外部控制 API 地址（留空默认 http://当前IP:端口）</label>
            <input class="s-input" id="rtClashApiUrl" placeholder="例如：http://127.0.0.1:9090" value="${esc(cfg.clashApiUrl || '')}" />
          </div>
        </div>
      </div>

      <div class="s-group">
        <div class="s-group-title">右侧硬件设备卡片（支持多设备叠放切换）</div>
        <div class="s-group-desc">
          支持添加多台 OpenWrt 路由器、软路由或本机电脑（<code>python local-server.py</code>）${detected ? `，当前卡片检测到：${esc(detected)}` : ''}。添加多台设备后，卡片下方将显示白色圆点指示器，鼠标移至卡片左右边缘或滑动即可切换。
        </div>
        <label class="s-switch-row">
          <span>显示右侧设备状态监控卡片</span>
          <input type="checkbox" id="rtShowCard" ${cfg.showRouterCard !== false ? 'checked' : ''} />
        </label>
        <div class="s-form-grid" style="margin-top:8px;">
          <div class="s-field">
            <label class="s-label">多设备自动切换间隔（悬停时暂停）</label>
            <select class="s-select" id="rtAutoSwitch">
              <option value="0" ${autoSec === 0 ? 'selected' : ''}>关闭（仅手动切换）</option>
              <option value="5" ${autoSec === 5 ? 'selected' : ''}>每 5 秒</option>
              <option value="10" ${autoSec === 10 ? 'selected' : ''}>每 10 秒</option>
              <option value="15" ${autoSec === 15 ? 'selected' : ''}>每 15 秒</option>
              <option value="30" ${autoSec === 30 ? 'selected' : ''}>每 30 秒</option>
              <option value="60" ${autoSec === 60 ? 'selected' : ''}>每 60 秒</option>
            </select>
          </div>
          <div class="s-field">
            <label class="s-label">代理 API 默认端口</label>
            <input class="s-input" id="rtClashPort" type="number" value="${esc(cfg.clashPort)}" />
          </div>
        </div>

        <div class="s-label" style="margin-top:12px;">已添加的设备（点击选择要编辑的设备）</div>
        <div class="s-chips" id="deviceListChips">
          ${devices.map((d, i) => `
            <button class="s-chip ${i === editingDeviceIdx ? 'active' : ''}" data-dev-idx="${i}" type="button">${esc(d.name || `设备 ${i + 1}`)}</button>
          `).join('')}
          <button class="s-chip" id="rtAddDeviceBtn" type="button" style="border-style:dashed;">+ 添加设备</button>
        </div>

        <div class="s-label" style="margin-top:10px;">快捷套用预设到当前设备</div>
        <div class="s-chips" id="routerPresets">
          ${ROUTER_PRESETS.map(p => `
            <button class="s-chip ${(curDev.mode === p.mode && (p.mode === 'auto' || curDev.name === p.name)) ? 'active' : ''}" data-preset="${p.id}" type="button">${esc(p.label)}</button>
          `).join('')}
        </div>
      </div>

      <div class="s-group">
        <div class="s-group-title">当前设备详细配置（${esc(curDev.name || `设备 ${editingDeviceIdx + 1}`)}）</div>
        <div class="s-form-grid">
          <div class="s-field">
            <label class="s-label">型号显示方式</label>
            <select class="s-select" id="rtMode">
              <option value="auto" ${curDev.mode === 'auto' ? 'selected' : ''}>自动识别（优先读取系统型号）</option>
              <option value="custom" ${curDev.mode === 'custom' ? 'selected' : ''}>自定义名称</option>
            </select>
          </div>
          <div class="s-field">
            <label class="s-label">设备显示名称</label>
            <input class="s-input" id="rtName" placeholder="例如：OpenWrt / MT3600BE / My PC" value="${esc(curDev.name)}" />
          </div>
          <div class="s-field">
            <label class="s-label">sysinfo 接口地址（留空自动适配当前主机）</label>
            <input class="s-input" id="rtSysinfoUrl" placeholder="例如：http://192.168.8.1:8080/cgi-bin/sysinfo" value="${esc(curDev.sysinfoUrl || '')}" />
          </div>
          <div class="s-field">
            <label class="s-label">uhttpd / sysinfo 端口</label>
            <input class="s-input" id="rtUhttpdPort" type="number" value="${esc(curDev.uhttpdPort)}" />
          </div>
          <div class="s-field full">
            <label class="s-switch-row">
              <span>显示额外管理入口按钮（如 GL.iNet / iStoreOS）</span>
              <input type="checkbox" id="rtShowAdmin" ${curDev.showAdminLink ? 'checked' : ''} />
            </label>
          </div>
          <div class="s-field">
            <label class="s-label">额外管理入口名称</label>
            <input class="s-input" id="rtAdminLabel" placeholder="例如：GL.iNet / 管理后台" value="${esc(curDev.adminLabel)}" />
          </div>
          <div class="s-field">
            <label class="s-label">额外管理入口网址（留空默认 http://路由IP/）</label>
            <input class="s-input" id="rtAdminUrl" placeholder="留空自动适配当前主机" value="${esc(curDev.adminUrl)}" />
          </div>
          <div class="s-field full">
            <label class="s-label">LuCI 入口网址（留空默认 http://路由IP:端口/cgi-bin/luci/）</label>
            <input class="s-input" id="rtLuciUrl" placeholder="留空自动适配" value="${esc(curDev.luciUrl)}" />
          </div>
        </div>
        <div class="s-btn-row">
          <button class="s-btn primary" id="rtSaveBtn" type="button">保存配置</button>
          ${devices.length > 1 ? `<button class="s-btn danger" id="rtDelDeviceBtn" type="button">删除此设备</button>` : ''}
        </div>
      </div>
    `;

    function saveWithDevices(nextDevices, extraCfg = {}) {
      const primary = nextDevices[0];
      window.NavApp.saveRouterConfig(Object.assign({}, cfg, {
        mode: primary.mode,
        name: primary.name,
        sysinfoUrl: primary.sysinfoUrl,
        uhttpdPort: primary.uhttpdPort,
        showAdminLink: primary.showAdminLink,
        adminLabel: primary.adminLabel,
        adminUrl: primary.adminUrl,
        luciUrl: primary.luciUrl,
        devices: nextDevices
      }, extraCfg));
    }

    document.getElementById('proxyPresets').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-proxy]');
      if (!btn) return;
      const p = PROXY_PRESETS.find(x => x.id === btn.dataset.proxy);
      if (!p) return;
      saveWithDevices(devices, {
        proxyName: p.proxyName,
        clashApiUrl: p.clashApiUrl,
        clashPort: p.clashPort
      });
      toast(`已切换为 ${p.label}`);
      renderBody();
    });

    document.getElementById('deviceListChips').addEventListener('click', (e) => {
      const addBtn = e.target.closest('#rtAddDeviceBtn');
      if (addBtn) {
        const nextDevices = devices.concat([{
          id: `dev_${Date.now()}`,
          mode: 'custom',
          name: `设备 ${devices.length + 1}`,
          sysinfoUrl: '',
          uhttpdPort: 8080,
          showAdminLink: false,
          adminLabel: '管理后台',
          adminUrl: '',
          luciUrl: ''
        }]);
        editingDeviceIdx = nextDevices.length - 1;
        saveWithDevices(nextDevices, { showRouterCard: true });
        window.NavApp.setActiveDeviceIndex(editingDeviceIdx);
        toast('已添加新设备，请填写接口地址并保存');
        renderBody();
        return;
      }
      const btn = e.target.closest('button[data-dev-idx]');
      if (!btn) return;
      editingDeviceIdx = Number(btn.dataset.devIdx) || 0;
      window.NavApp.setActiveDeviceIndex(editingDeviceIdx);
      renderBody();
    });

    document.getElementById('routerPresets').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-preset]');
      if (!btn) return;
      const p = ROUTER_PRESETS.find(x => x.id === btn.dataset.preset);
      if (!p) return;
      const nextDevices = devices.slice();
      nextDevices[editingDeviceIdx] = Object.assign({}, curDev, {
        mode: p.mode,
        name: p.name,
        sysinfoUrl: p.sysinfoUrl !== undefined ? p.sysinfoUrl : (curDev.sysinfoUrl || ''),
        showAdminLink: p.showAdminLink,
        adminLabel: p.adminLabel
      });
      saveWithDevices(nextDevices, {
        showRouterCard: p.showRouterCard !== undefined ? p.showRouterCard : true
      });
      toast(`已为当前设备套用 ${p.label}`);
      renderBody();
    });

    document.getElementById('rtDelDeviceBtn')?.addEventListener('click', () => {
      if (devices.length <= 1) return;
      const nextDevices = devices.filter((_, i) => i !== editingDeviceIdx);
      editingDeviceIdx = Math.max(0, editingDeviceIdx - 1);
      saveWithDevices(nextDevices);
      window.NavApp.setActiveDeviceIndex(editingDeviceIdx);
      toast('已删除设备');
      renderBody();
    });

    document.getElementById('rtSaveBtn').addEventListener('click', () => {
      const nextDevices = devices.slice();
      nextDevices[editingDeviceIdx] = Object.assign({}, curDev, {
        mode: document.getElementById('rtMode').value,
        name: document.getElementById('rtName').value.trim() || 'OpenWrt',
        sysinfoUrl: document.getElementById('rtSysinfoUrl').value.trim(),
        uhttpdPort: Number(document.getElementById('rtUhttpdPort').value) || 8080,
        showAdminLink: document.getElementById('rtShowAdmin').checked,
        adminLabel: document.getElementById('rtAdminLabel').value.trim() || '管理后台',
        adminUrl: document.getElementById('rtAdminUrl').value.trim(),
        luciUrl: document.getElementById('rtLuciUrl').value.trim()
      });
      saveWithDevices(nextDevices, {
        proxyName: document.getElementById('rtProxyName').value.trim() || 'OpenClash',
        clashApiUrl: document.getElementById('rtClashApiUrl').value.trim(),
        showRouterCard: document.getElementById('rtShowCard').checked,
        clashPort: Number(document.getElementById('rtClashPort').value) || 9090,
        deviceAutoSwitchSec: Number(document.getElementById('rtAutoSwitch').value) || 0
      });
      toast('内核与设备配置已保存');
      renderBody();
    });
  }

  // --- 4. 壁纸与特效 Tab ---
  function renderAppearanceTab(body) {
    const wp = getWpConfig();
    const fxMode = window.WeatherFX ? window.WeatherFX.getMode() : 'auto';

    body.innerHTML = `
      <div class="s-group">
        <div class="s-group-title">壁纸来源（默认 Bing 每日壁纸）</div>
        <div class="s-chips" id="wpSourceChips">
          <button class="s-chip ${wp.type === 'bing' ? 'active' : ''}" data-wp="bing" type="button">Bing 每日壁纸</button>
          <button class="s-chip ${wp.type === 'url' && wp.url === BING_RANDOM_URL ? 'active' : ''}" data-wp="bing_random" type="button">Bing 随机壁纸</button>
          <button class="s-chip ${wp.type === 'url' && wp.url === PICSUM_URL ? 'active' : ''}" data-wp="picsum" type="button">Picsum 随机风景</button>
          <button class="s-chip ${wp.type === 'gradient' ? 'active' : ''}" data-wp="gradient" type="button">纯暗黑渐变</button>
          <button class="s-chip ${wp.type === 'local' ? 'active' : ''}" data-wp="local" type="button">本地上传壁纸</button>
        </div>

        <div class="s-field">
          <label class="s-label">自定义图片网址 / 壁纸网站 API</label>
          <div style="display:flex; gap:8px;">
            <input class="s-input" id="wpUrlInput" placeholder="输入图片 URL 或随机壁纸 API 地址" value="${esc(wp.type === 'url' ? wp.url : '')}" />
            <button class="s-btn primary" id="wpApplyUrlBtn" type="button" style="white-space:nowrap;">应用</button>
          </div>
        </div>

        <div class="s-field">
          <label class="s-label">上传本地图片作为壁纸（保存在浏览器本地，支持高清大图）</label>
          <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
            <input type="file" id="wpFileInput" accept="image/*" style="display:none;" />
            <button class="s-btn" id="wpUploadBtn" type="button">选择本地图片...</button>
            ${wp.type === 'local' ? '<button class="s-mini-btn danger" id="wpClearLocalBtn" type="button">清除本地壁纸</button>' : ''}
          </div>
        </div>

        <div class="s-field">
          <label class="s-label">背景模糊度</label>
          <div class="s-range-row">
            <input type="range" id="wpBlurRange" min="0" max="24" step="1" value="${wp.blur}" />
            <span class="s-range-val" id="wpBlurVal">${wp.blur}px</span>
          </div>
        </div>

        <div class="s-field">
          <label class="s-label">背景亮度</label>
          <div class="s-range-row">
            <input type="range" id="wpBrightRange" min="0.25" max="1" step="0.05" value="${wp.brightness}" />
            <span class="s-range-val" id="wpBrightVal">${Math.round(wp.brightness * 100)}%</span>
          </div>
        </div>
      </div>

      <div class="s-group">
        <div class="s-group-title">动态天气背景特效</div>
        <div class="s-group-desc">柔和呈现于卡片后方，不影响阅读。默认自动跟随当前城市实时天气，也可手动预览各种天气效果。</div>
        <div class="s-chips" id="fxChips">
          ${WEATHER_FX_OPTIONS.map(opt => `
            <button class="s-chip ${fxMode === opt.id ? 'active' : ''}" data-fx="${opt.id}" type="button">${esc(opt.label)}</button>
          `).join('')}
        </div>
        <label class="s-switch-row" style="margin-top:4px;">
          <span>显示顶部股票风格节点延迟行情条与快讯</span>
          <input type="checkbox" id="tickerToggle" ${window.NodeTicker?.isEnabled() !== false ? 'checked' : ''} />
        </label>
        <div class="s-field" style="margin-top:2px;">
          <label class="s-label">活跃节点定时轻测速（仅前台可见时触发，极低流量）</label>
          <div class="s-chips" id="autoPingChips">
            ${[
              { min: 0, label: '关闭' },
              { min: 3, label: '每 3 分钟' },
              { min: 5, label: '每 5 分钟' },
              { min: 10, label: '每 10 分钟' }
            ].map(o => `
              <button class="s-chip ${(window.NodeTicker?.getAutoPingMin?.() || 0) === o.min ? 'active' : ''}" data-ping-min="${o.min}" type="button">${o.label}</button>
            `).join('')}
          </div>
        </div>
      </div>

      <div class="s-group">
        <div class="s-group-head">
          <div class="s-group-title">时钟与世界时间</div>
          <button class="s-mini-btn" id="wcResetBtn" type="button">恢复默认</button>
        </div>
        <label class="s-switch-row">
          <span>主时钟显示秒数（HH:MM:SS）</span>
          <input type="checkbox" id="showSecToggle" ${window.ClockOptions?.getShowSeconds?.() !== false ? 'checked' : ''} />
        </label>
        <div class="s-group-desc">点击标签可开启或关闭对应城市（全部取消则隐藏世界时间行）。</div>
        <div class="s-chips" id="wcChips">
          ${(() => {
            const curZones = window.WorldClocks ? window.WorldClocks.getZones() : [];
            const curTzs = new Set(curZones.map(z => z.tz));
            return WORLD_CLOCK_PRESETS.map(p => `
              <button class="s-chip ${curTzs.has(p.tz) ? 'active' : ''}" data-tz="${p.tz}" data-label="${esc(p.label)}" type="button">${esc(p.label)}</button>
            `).join('');
          })()}
        </div>
      </div>

      <div class="s-group">
        <div class="s-group-title">配置备份与迁移</div>
        <div class="s-group-desc">导出所有自定义配置（搜索引擎、常用站点、OpenClash 卡片、路由器、壁纸与天气城市）为 JSON 文件，方便跨设备同步。</div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button class="s-btn" id="cfgExportBtn" type="button">导出配置 JSON</button>
          <input type="file" id="cfgImportInput" accept="application/json,.json" style="display:none;" />
          <button class="s-btn" id="cfgImportBtn" type="button">导入配置 JSON</button>
        </div>
      </div>
    `;

    document.getElementById('wpSourceChips').addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-wp]');
      if (!btn) return;
      const mode = btn.dataset.wp;
      const next = getWpConfig();
      if (mode === 'bing') {
        next.type = 'bing';
        next.url = '';
      } else if (mode === 'bing_random') {
        next.type = 'url';
        next.url = BING_RANDOM_URL;
      } else if (mode === 'picsum') {
        next.type = 'url';
        next.url = PICSUM_URL;
      } else if (mode === 'gradient') {
        next.type = 'gradient';
      } else if (mode === 'local') {
        const existing = await loadLocalWallpaperBlob();
        if (!existing) {
          document.getElementById('wpFileInput').click();
          return;
        }
        next.type = 'local';
      }
      saveWpConfig(next);
      await applyWallpaper();
      toast('壁纸已更新');
      renderBody();
    });

    document.getElementById('wpApplyUrlBtn').addEventListener('click', async () => {
      const url = document.getElementById('wpUrlInput').value.trim();
      if (!/^https?:\/\//i.test(url)) {
        toast('请输入以 http:// 或 https:// 开头的有效图片网址');
        return;
      }
      const next = getWpConfig();
      next.type = 'url';
      next.url = url;
      saveWpConfig(next);
      await applyWallpaper();
      toast('自定义壁纸网址已应用');
      renderBody();
    });

    document.getElementById('wpUploadBtn').addEventListener('click', () => {
      document.getElementById('wpFileInput').click();
    });

    document.getElementById('wpFileInput').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        toast('请选择图片文件');
        return;
      }
      try {
        await saveLocalWallpaperBlob(file);
        const next = getWpConfig();
        next.type = 'local';
        saveWpConfig(next);
        await applyWallpaper();
        toast('本地壁纸已上传并应用');
        renderBody();
      } catch {
        toast('本地壁纸保存失败');
      }
    });

    document.getElementById('wpClearLocalBtn')?.addEventListener('click', async () => {
      await clearLocalWallpaperBlob();
      const next = getWpConfig();
      next.type = 'bing';
      saveWpConfig(next);
      await applyWallpaper();
      toast('已恢复为 Bing 每日壁纸');
      renderBody();
    });

    const blurRange = document.getElementById('wpBlurRange');
    const blurVal = document.getElementById('wpBlurVal');
    blurRange.addEventListener('input', () => {
      const val = Number(blurRange.value);
      blurVal.textContent = `${val}px`;
      const next = getWpConfig();
      next.blur = val;
      saveWpConfig(next);
      document.documentElement.style.setProperty('--bg-blur', `${val}px`);
    });

    const brightRange = document.getElementById('wpBrightRange');
    const brightVal = document.getElementById('wpBrightVal');
    brightRange.addEventListener('input', () => {
      const val = Number(brightRange.value);
      brightVal.textContent = `${Math.round(val * 100)}%`;
      const next = getWpConfig();
      next.brightness = val;
      saveWpConfig(next);
      document.documentElement.style.setProperty('--bg-brightness', String(val));
    });

    document.getElementById('fxChips').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-fx]');
      if (!btn || !window.WeatherFX) return;
      window.WeatherFX.setMode(btn.dataset.fx);
      toast(`天气特效已切换为：${btn.textContent}`);
      renderBody();
    });

    document.getElementById('tickerToggle')?.addEventListener('change', (e) => {
      if (window.NodeTicker) {
        window.NodeTicker.setEnabled(e.target.checked);
        toast(e.target.checked ? '已开启节点延迟行情条' : '已隐藏节点延迟行情条');
      }
    });

    document.getElementById('autoPingChips')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-ping-min]');
      if (!btn || !window.NodeTicker?.setAutoPingMin) return;
      const mins = Number(btn.dataset.pingMin);
      window.NodeTicker.setAutoPingMin(mins);
      toast(mins > 0 ? `已开启每 ${mins} 分钟定时轻测速` : '已关闭定时轻测速');
      renderBody();
    });

    document.getElementById('showSecToggle')?.addEventListener('change', (e) => {
      if (window.ClockOptions?.setShowSeconds) {
        window.ClockOptions.setShowSeconds(e.target.checked);
        toast(e.target.checked ? '主时钟已显示秒数' : '主时钟已隐藏秒数');
      }
    });

    document.getElementById('wcChips')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-tz]');
      if (!btn || !window.WorldClocks) return;
      const tz = btn.dataset.tz;
      const label = btn.dataset.label;
      const cur = window.WorldClocks.getZones().slice();
      const idx = cur.findIndex(z => z.tz === tz);
      if (idx >= 0) cur.splice(idx, 1);
      else cur.push({ label, tz });
      window.WorldClocks.saveZones(cur);
      renderBody();
    });

    document.getElementById('wcResetBtn')?.addEventListener('click', () => {
      if (!window.WorldClocks) return;
      window.WorldClocks.saveZones(window.WorldClocks.DEFAULT_ZONES.slice());
      toast('已恢复默认世界时间');
      renderBody();
    });

    const BACKUP_KEYS = [
      'nav_engines', 'nav_engine', 'nav_bookmarks', 'nav_router_config',
      'nav_oc_cards', 'nav_wallpaper_config', 'nav_weather_fx', 'nav_weather_city',
      'nav_world_clocks', 'nav_ticker_enabled', 'nav_auto_ping_min', 'nav_show_seconds'
    ];
    document.getElementById('cfgExportBtn').addEventListener('click', () => {
      const payload = { version: 1, exportedAt: new Date().toISOString(), data: {} };
      BACKUP_KEYS.forEach(k => {
        const v = localStorage.getItem(k);
        if (v !== null) payload.data[k] = v;
      });
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'shihatsu-dash-config.json';
      a.click();
      URL.revokeObjectURL(a.href);
      toast('配置已导出');
    });

    document.getElementById('cfgImportBtn').addEventListener('click', () => {
      document.getElementById('cfgImportInput').click();
    });

    document.getElementById('cfgImportInput').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        const data = parsed?.data || parsed;
        if (!data || typeof data !== 'object') throw new Error();
        let count = 0;
        BACKUP_KEYS.forEach(k => {
          if (typeof data[k] === 'string') {
            localStorage.setItem(k, data[k]);
            count++;
          }
        });
        if (!count) throw new Error();
        toast('配置已导入，正在刷新...');
        setTimeout(() => location.reload(), 600);
      } catch {
        toast('配置文件格式无效');
      }
    });
  }

  // --- 5. 关于 Tab + 版本更新检查 ---
  function compareVer(a, b) {
    const pa = String(a || '').replace(/^v/i, '').split('.').map(Number);
    const pb = String(b || '').replace(/^v/i, '').split('.').map(Number);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const na = pa[i] || 0, nb = pb[i] || 0;
      if (na !== nb) return na > nb ? 1 : -1;
    }
    return 0;
  }

  async function checkGithubUpdate(force = false) {
    try {
      if (!force) {
        const cached = JSON.parse(localStorage.getItem(UPDATE_CACHE_KEY) || 'null');
        if (cached && Date.now() - cached.ts < 6 * 3600 * 1000) {
          cached.hasNew = compareVer(cached.tag, APP_VERSION) > 0;
          return cached;
        }
      }
      const res = await fetch('https://api.github.com/repos/upvx/Shihatsu_Dash/releases/latest', {
        headers: { Accept: 'application/vnd.github+json' }
      });
      if (!res.ok) throw new Error();
      const d = await res.json();
      const info = {
        ts: Date.now(),
        tag: d.tag_name || `v${APP_VERSION}`,
        url: d.html_url || 'https://github.com/upvx/Shihatsu_Dash/releases',
        hasNew: compareVer(d.tag_name, APP_VERSION) > 0
      };
      localStorage.setItem(UPDATE_CACHE_KEY, JSON.stringify(info));
      return info;
    } catch {
      return null;
    }
  }

  function renderAboutTab(body) {
    const autoCheck = localStorage.getItem(UPDATE_AUTO_KEY) !== 'false';
    let cachedUpdate = null;
    try {
      cachedUpdate = JSON.parse(localStorage.getItem(UPDATE_CACHE_KEY) || 'null');
      if (cachedUpdate) cachedUpdate.hasNew = compareVer(cachedUpdate.tag, APP_VERSION) > 0;
    } catch {}

    body.innerHTML = `
      <div class="s-group">
        <div class="s-about-hero">
          <div class="s-about-brand">
            <span class="s-about-name">始発駅 · Shihatsu_Dash</span>
            <span class="s-about-ver">v${APP_VERSION}</span>
          </div>
          <span class="s-label">MIT License</span>
        </div>
        <div class="s-group-desc">始発駅（しはつえき）—— 希望这片安静、克制的毛玻璃站台，成为你每天检视网络、出发远行的第一站。</div>
        <div class="s-about-links">
          <a class="s-about-link" href="https://github.com/upvx" target="_blank" rel="noopener">
            <span class="s-about-link-title">GitHub 主页 ↗</span>
            <span class="s-about-link-sub">upvx (KasperHekmatyar)</span>
          </a>
          <a class="s-about-link" href="https://github.com/upvx/Shihatsu_Dash" target="_blank" rel="noopener">
            <span class="s-about-link-title">项目仓库 ↗</span>
            <span class="s-about-link-sub">upvx/Shihatsu_Dash</span>
          </a>
          <a class="s-about-link" href="https://x.com/huh_nani51553" target="_blank" rel="noopener">
            <span class="s-about-link-title">X (Twitter) ↗</span>
            <span class="s-about-link-sub">茄味意面 (@huh_nani51553)</span>
          </a>
        </div>
      </div>

      <div class="s-group">
        <div class="s-group-head">
          <div class="s-group-title">版本更新</div>
          <button class="s-mini-btn" id="checkUpdateBtn" type="button">立即检查更新</button>
        </div>
        <label class="s-switch-row">
          <span>启动时自动检查 GitHub 新版本</span>
          <input type="checkbox" id="autoUpdateToggle" ${autoCheck ? 'checked' : ''} />
        </label>
        <div class="s-group-desc" id="updateStatusText" style="margin-top:0;">
          ${cachedUpdate
            ? (cachedUpdate.hasNew
              ? `发现新版本 <strong style="color:var(--green);">${esc(cachedUpdate.tag)}</strong>，<a href="${esc(cachedUpdate.url)}" target="_blank" rel="noopener" style="color:#64d2ff;">前往 GitHub Release 下载 ↗</a>`
              : `当前已是最新版本（${esc(cachedUpdate.tag)}）`)
            : '点击右侧按钮检查 GitHub 最新发布版本'}
        </div>
      </div>

      <div class="s-group">
        <div class="s-group-title">v${APP_VERSION} 最新特性</div>
        <ul class="s-changelog">
          <li><strong>iOS Safari 滑动上下栏遮挡彻底修复</strong>：修复隐藏弹窗遮罩 <code>.g-modal-mask</code> 与 iOS 下全屏 <code>position: fixed</code> 壁纸/画布层在滑动时触发 Safari 边缘采样纯色条的问题，恢复原生顶部渐进模糊与底部悬浮地址栏透出内容体验。</li>
          <li><strong>iOS Safari 原生全屏沉浸体验修复</strong>：移除触发 Safari 固定栏采样锁色的全屏 <code>position: fixed</code> 实色背景层与常驻隐藏弹窗遮罩，使网页内容与壁纸自然延伸至底部悬浮地址栏与顶部渐进模糊状态栏区域。</li>
          <li><strong>移动端沉浸体验与搜索栏修复</strong>：移除 <code>theme-color</code> 强制纯色栏声明以消除 iPhone Safari 上下黑边；修复安卓 Chrome 等窄屏设备下搜索框输入框挤压导致蓝色搜索按钮溢出卡片的问题，并精简去掉搜索栏占位提示文字。</li>
          <li><strong>行情跑马灯国旗视觉微调</strong>：针对 Windows/macOS 字体下行留白偏移，对行情条国旗图标做 <code>-1px</code> 光学居中补偿，与右侧节点名称严格齐平。</li>
          <li><strong>行情跑马灯小卡片居中对齐优化</strong>：统一节点行情卡片固定高度与 <code>line-height: 1</code>，确保国旗图标、节点名、延迟数字、涨跌箭头与趋势图严格位于小卡片垂直中线上。</li>
          <li><strong>排版与视觉细节修复</strong>：修复世界时间（城市名、时间与 <code>+1/-1</code> 角标）及行情快讯栏国旗/数字的基线对齐问题；优化天气特效卡片边缘反光，移除多余顶边亮线。</li>
          <li><strong>天气特效与毛玻璃卡片互动</strong>：新增前景轻量交互层与玻璃边框光影联动——雨滴落到卡片顶边溅起微弱水花、雪花落边轻积并支持悬停震落、雷雨闪电打亮卡片顶边、晴朗微光边缘暖色折射。</li>
          <li><strong>在线 Demo 演示模式</strong>：支持托管于 GitHub Pages（或 URL 附带 <code>?demo=1</code>），内置硬件监控、代理速率曲线、14 节点与 12 策略组模拟数据。</li>
          <li><strong>多硬件设备 iOS 叠放卡片</strong>：支持添加多台 OpenWrt 路由器、软路由或本机电脑，卡片下方显示白色分页圆点，鼠标移至卡片左右边缘显示极简毛玻璃切换按钮，支持移动端滑动手势与自定义定时自动轮播（悬停暂停）。</li>
          <li><strong>双曲线趋势图正圆锚点优化</strong>：修复 OpenClash 与设备卡片趋势图圆点在宽屏下被拉伸为椭圆的问题，新增上传速率与温度实时圆点，并在两点重合时自动智能错开与描边分层。</li>
          <li><strong>行情与趋势图全面升级</strong>：折线升级为二次贝塞尔平滑曲线 + 底部渐变面积填充 + 末端实时水波扩散圆点动画，并修复偶发超时压扁正常延迟曲线的问题。</li>
          <li><strong>常用站点分组与拖拽排序</strong>：支持自定义分组（如 常用网站 / 内网服务 / AI 工具）与按住 <code>⋮⋮</code> 拖拽排序，同时修复更新检测缓存比对问题。</li>
          <li><strong>时钟与日期增强</strong>：支持在设置中自由开关主时钟秒数显示，日期行新增年份展示。</li>
          <li><strong>股票行情条与金融快讯</strong>：顶部展示活跃节点延迟涨跌（↑/↓/→）、迷你趋势折线与区域/全网行情快讯，自动过滤机场信息伪节点，支持定时轻测速。</li>
          <li><strong>双栏对称实时监控</strong>：OpenClash 支持一键切模式、自定义监控小卡片与速率曲线；右侧支持自动识别多款路由器型号与 CPU/温度趋势图。</li>
          <li><strong>桌面端与浏览器扩展</strong>：支持 Mihomo / Clash Verge / Sparkle / FlClash 一键预设、Chrome/Edge 新标签页扩展及零依赖 <code>local-server.py</code> 本机运行。</li>
          <li><strong>视觉与高度自定义</strong>：动态天气背景特效、Bing/网址/本地上传壁纸平滑淡入、自定义搜索引擎快捷键、常用站点、世界时间与 JSON 配置备份，全面适配 iPhone / iPad。</li>
        </ul>
      </div>

      <div class="s-about-foot">
        感谢使用 始発駅 (Shihatsu_Dash)，如果觉得好用欢迎去 GitHub 点个 Star ⭐<br/>
        Powered by Gemini · Crafted with ♥ by upvx
      </div>
    `;

    document.getElementById('autoUpdateToggle')?.addEventListener('change', (e) => {
      localStorage.setItem(UPDATE_AUTO_KEY, e.target.checked ? 'true' : 'false');
      toast(e.target.checked ? '已开启自动检查更新' : '已关闭自动检查更新');
    });

    document.getElementById('checkUpdateBtn')?.addEventListener('click', async () => {
      const statusEl = document.getElementById('updateStatusText');
      if (statusEl) statusEl.textContent = '正在检查 GitHub 最新版本...';
      const info = await checkGithubUpdate(true);
      if (!info) {
        if (statusEl) statusEl.textContent = '检查更新失败，请检查网络连接';
        toast('检查更新失败');
        return;
      }
      if (info.hasNew) {
        if (statusEl) statusEl.innerHTML = `发现新版本 <strong style="color:var(--green);">${esc(info.tag)}</strong>，<a href="${esc(info.url)}" target="_blank" rel="noopener" style="color:#64d2ff;">前往 GitHub Release 下载 ↗</a>`;
        toast(`发现新版本 ${info.tag}`);
      } else {
        if (statusEl) statusEl.textContent = `当前已是最新版本（${info.tag}）`;
        toast('当前已是最新版本');
      }
    });
  }

  // 启动时自动检查更新（静默，每 6 小时最多 1 次）
  if (localStorage.getItem(UPDATE_AUTO_KEY) !== 'false') {
    setTimeout(async () => {
      const info = await checkGithubUpdate(false);
      if (info && info.hasNew) {
        toast(`发现新版本 ${info.tag}，可在「设置 → 关于」查看`);
      }
    }, 3500);
  }

  // --- 首次使用快速引导弹窗 ---
  if (!localStorage.getItem(ONBOARD_KEY)) {
    const obMask = document.createElement('div');
    obMask.className = 's-modal-mask open';
    obMask.innerHTML = `
      <div class="s-modal" style="max-width:460px;">
        <div class="s-header">
          <div class="s-title">欢迎来到 始発駅 · Shihatsu_Dash</div>
          <button class="s-close" id="obCloseBtn" type="button">✕</button>
        </div>
        <div class="s-body" style="gap:12px;">
          <div class="s-group-desc" style="margin-top:0;font-size:13px;line-height:1.6;">
            只需简单一步配置，即可开始使用你的个人毛玻璃导航与网络监控站台：
          </div>
          <ul class="s-changelog">
          <li><strong>iOS Safari 滑动上下栏遮挡彻底修复</strong>：修复隐藏弹窗遮罩 <code>.g-modal-mask</code> 与 iOS 下全屏 <code>position: fixed</code> 壁纸/画布层在滑动时触发 Safari 边缘采样纯色条的问题，恢复原生顶部渐进模糊与底部悬浮地址栏透出内容体验。</li>
          <li><strong>iOS Safari 原生全屏沉浸体验修复</strong>：移除触发 Safari 固定栏采样锁色的全屏 <code>position: fixed</code> 实色背景层与常驻隐藏弹窗遮罩，使网页内容与壁纸自然延伸至底部悬浮地址栏与顶部渐进模糊状态栏区域。</li>
          <li><strong>移动端沉浸体验与搜索栏修复</strong>：移除 <code>theme-color</code> 强制纯色栏声明以消除 iPhone Safari 上下黑边；修复安卓 Chrome 等窄屏设备下搜索框输入框挤压导致蓝色搜索按钮溢出卡片的问题，并精简去掉搜索栏占位提示文字。</li>
            <li><strong>连接代理与设备</strong>：点击右上角 ⚙ →「内核与设备」，选择 OpenClash（路由器）或 Mihomo / Sparkle / FlClash（本机），填好外部控制地址与密钥。</li>
            <li><strong>本机硬件监控</strong>：浏览器扩展默认仅展示代理卡片；如需查看本机 CPU/内存，运行 <code>python local-server.py</code> 并选择「本机电脑」预设。</li>
            <li><strong>个性定制</strong>：可在设置中自由修改搜索引擎快捷键、常用站点、壁纸（支持本地上传）与动态天气特效。</li>
          </ul>
          <div class="s-btn-row" style="margin-top:4px;">
            <button class="s-btn" id="obSkipBtn" type="button">稍后配置</button>
            <button class="s-btn primary" id="obConfigBtn" type="button">立即配置</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(obMask);
    const finishOnboard = (openCfg) => {
      localStorage.setItem(ONBOARD_KEY, '1');
      obMask.classList.remove('open');
      setTimeout(() => obMask.remove(), 250);
      if (openCfg) openSettings('router');
    };
    obMask.querySelector('#obCloseBtn').addEventListener('click', () => finishOnboard(false));
    obMask.querySelector('#obSkipBtn').addEventListener('click', () => finishOnboard(false));
    obMask.querySelector('#obConfigBtn').addEventListener('click', () => finishOnboard(true));
  }
})();
