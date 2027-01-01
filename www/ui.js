(function () {
  const API_BASE = location.protocol === 'https:'
    ? '/api/clash'
    : `http://${location.hostname || '192.168.8.1'}:9090`;
  const TEST_URL = 'http://www.gstatic.com/generate_204';

  let proxiesCache = {};
  let autoPingedOnce = false;

  const getSecret = () => localStorage.getItem('clash_secret') || '';
  const getHeaders = () => {
    const s = getSecret();
    return s ? { Authorization: `Bearer ${s}` } : {};
  };

  // --- 1. Toast 与 iOS 毛玻璃输入弹窗 ---
  const toastEl = document.createElement('div');
  toastEl.className = 'g-toast';
  document.body.appendChild(toastEl);
  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
  }

  const maskEl = document.createElement('div');
  maskEl.className = 'g-modal-mask';
  maskEl.innerHTML = `
    <div class="g-modal">
      <div class="g-modal-title" id="gModalTitle"></div>
      <div class="g-modal-desc" id="gModalDesc"></div>
      <input class="g-modal-input" id="gModalInput" type="text" autocomplete="off" />
      <div class="g-modal-actions">
        <button class="g-btn g-btn-cancel" id="gModalCancel" type="button">取消</button>
        <button class="g-btn g-btn-ok" id="gModalOk" type="button">确定</button>
      </div>
    </div>`;
  document.body.appendChild(maskEl);

  function openGlassModal({ title, desc = '', value = '', placeholder = '', type = 'text' }) {
    return new Promise((resolve) => {
      const input = document.getElementById('gModalInput');
      document.getElementById('gModalTitle').textContent = title;
      document.getElementById('gModalDesc').textContent = desc;
      input.type = type;
      input.value = value;
      input.placeholder = placeholder;
      maskEl.classList.add('open');
      setTimeout(() => { input.focus(); input.select(); }, 20);

      const close = (val) => {
        maskEl.classList.remove('open');
        cleanup();
        resolve(val);
      };
      const onOk = () => close(input.value);
      const onCancel = () => close(null);
      const onMask = (e) => { if (e.target === maskEl) close(null); };
      const onKey = (e) => {
        if (e.key === 'Enter') onOk();
        if (e.key === 'Escape') onCancel();
      };
      const cleanup = () => {
        document.getElementById('gModalOk').removeEventListener('click', onOk);
        document.getElementById('gModalCancel').removeEventListener('click', onCancel);
        maskEl.removeEventListener('click', onMask);
        input.removeEventListener('keydown', onKey);
      };
      document.getElementById('gModalOk').addEventListener('click', onOk);
      document.getElementById('gModalCancel').addEventListener('click', onCancel);
      maskEl.addEventListener('click', onMask);
      input.addEventListener('keydown', onKey);
    });
  }

  // 接管按钮（移除旧的 prompt 监听）
  function replaceBtn(id, handler) {
    const oldBtn = document.getElementById(id);
    if (!oldBtn) return null;
    const newBtn = oldBtn.cloneNode(true);
    oldBtn.replaceWith(newBtn);
    newBtn.addEventListener('click', handler);
    return newBtn;
  }

  // 接管 OpenClash 密钥按钮
  replaceBtn('setSecretBtn', async () => {
    const val = await openGlassModal({
      title: 'OpenClash 密钥',
      desc: '输入控制面板 Secret，留空则不使用密钥',
      value: getSecret(),
      placeholder: '请输入 Secret'
    });
    if (val !== null) {
      localStorage.setItem('clash_secret', val.trim());
      showToast('密钥已保存');
      loadPolicies();
    }
  });

  // 接管天气城市切换按钮
  async function handleCityModal() {
    let curName = '上海';
    try { curName = JSON.parse(localStorage.getItem('nav_weather_city'))?.name || curName; } catch {}
    const input = await openGlassModal({
      title: '切换天气城市',
      desc: '支持中文或英文城市名（如 北京、上海、Tokyo）',
      value: curName,
      placeholder: '输入城市名'
    });
    if (!input || !input.trim()) return;
    showToast('正在查询城市...');
    try {
      const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(input.trim())}&count=1&language=zh&format=json`);
      const data = await res.json();
      if (!data.results || !data.results.length) {
        showToast('未找到该城市，请换个名称重试');
        return;
      }
      const r = data.results[0];
      localStorage.setItem('nav_weather_city', JSON.stringify({ name: r.name, lat: r.latitude, lon: r.longitude }));
      location.reload();
    } catch {
      showToast('城市查询失败');
    }
  }
  replaceBtn('inlineWeather', handleCityModal);
  replaceBtn('changeCityBtn', handleCityModal);

  // 过滤机场订阅注入的通用信息/公告/流量/到期伪节点
  const INFO_NODE_RE = /(到期|过期|剩余|流量|已用|重置|获取|更新|订阅|官网|网址|域名|失联|公告|通知|客服|群组|电报群|频道|套餐|有效期|提醒|建议|维护|expire|expired|traffic|remaining|reset|website|notice|channel|support|quota|\b\d+(\.\d+)?\s*(gb|tb|mb)\s*\/|\b20\d{2}[-/.]\d{1,2}[-/.]\d{1,2}\b)/i;
  function isInfoNode(name) {
    if (!name) return true;
    return INFO_NODE_RE.test(String(name));
  }

  // --- 2. 国旗 Emoji 转高清图标 ---
  function formatNodeHtml(name) {
    const safe = name.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return safe.replace(/[\u{1F1E6}-\u{1F1FF}]{2}/gu, (pair) => {
      const pts = [...pair].map(c => c.codePointAt(0) - 0x1F1E6 + 97);
      let code = String.fromCharCode(pts[0], pts[1]);
      if (code === 'um') code = 'us';
      return `<img class="flag-img" src="https://flagcdn.com/w40/${code}.png" alt="${code.toUpperCase()}" onerror="this.style.display='none'">`;
    });
  }

  // 读取节点/策略组当前延迟（递归追踪嵌套策略组，0 流量）
  function getDelay(name, depth = 0) {
    if (depth > 4) return null;
    const p = proxiesCache[name];
    if (!p) return null;
    if (p.history && p.history.length) {
      const last = p.history[p.history.length - 1];
      if (typeof last.delay === 'number') return last.delay;
    }
    if (p.now && p.now !== name) return getDelay(p.now, depth + 1);
    return null;
  }

  function renderMs(delay) {
    if (delay === null || delay === undefined) return `<span class="ms">--</span>`;
    if (delay === 0) return `<span class="ms bad">超时</span>`;
    const cls = delay < 200 ? 'good' : delay < 500 ? 'mid' : 'bad';
    return `<span class="ms ${cls}">${delay}ms</span>`;
  }

  // --- 3. 构建新的毛玻璃策略组网格 ---
  const oldGrid = document.getElementById('policyGrid');
  const extGrid = document.createElement('div');
  extGrid.className = 'policy-grid collapsed';
  extGrid.id = 'extPolicyGrid';
  oldGrid.insertAdjacentElement('afterend', extGrid);

  // 接管展开与刷新按钮，并新增全局“测速”按钮
  const refreshBtn = replaceBtn('refreshPolicyBtn', () => loadPolicies());
  const pingAllBtn = document.createElement('button');
  pingAllBtn.className = 'badge';
  pingAllBtn.type = 'button';
  pingAllBtn.textContent = '测速';
  if (refreshBtn) refreshBtn.insertAdjacentElement('beforebegin', pingAllBtn);

  const toggleBtn = replaceBtn('togglePolicyBtn', () => {
    const isCollapsed = extGrid.classList.toggle('collapsed');
    toggleBtn.textContent = isCollapsed ? '展开 ▾' : '收起 ▴';
    // 首次展开时，仅对当前选中的去重节点做一次轻量测速（极低流量）
    if (!isCollapsed && !autoPingedOnce) {
      autoPingedOnce = true;
      pingActiveNodes(true);
    }
  });

  // 测速单组（使用 Mihomo 组延迟接口）
  async function pingGroup(groupName, btnEl) {
    if (btnEl) btnEl.textContent = '测速中...';
    try {
      await fetch(`${API_BASE}/group/${encodeURIComponent(groupName)}/delay?url=${encodeURIComponent(TEST_URL)}&timeout=3000`, {
        headers: getHeaders()
      });
      await loadPolicies();
    } catch {
      showToast('测速失败');
    }
  }

  // 轻量测速：只测当前各策略组已选中的去重节点（避免全量并发耗流量）
  async function pingActiveNodes(silent = false) {
    const targets = new Set();
    Object.values(proxiesCache).forEach(p => {
      if (['Selector', 'URLTest', 'Fallback', 'LoadBalance'].includes(p.type) && p.now && !['DIRECT', 'REJECT', 'PASS'].includes(p.now)) {
        let cur = p.now, d = 0;
        while (proxiesCache[cur]?.now && d < 4) { cur = proxiesCache[cur].now; d++; }
        if (cur && !['DIRECT', 'REJECT', 'PASS'].includes(cur) && !isInfoNode(cur)) targets.add(cur);
      }
    });
    if (!targets.size) return;
    if (!silent) pingAllBtn.textContent = '测速中...';
    await Promise.all([...targets].map(name =>
      fetch(`${API_BASE}/proxies/${encodeURIComponent(name)}/delay?url=${encodeURIComponent(TEST_URL)}&timeout=3000`, {
        headers: getHeaders()
      }).catch(() => {})
    ));
    if (!silent) {
      pingAllBtn.textContent = '测速';
      showToast(`已更新 ${targets.size} 个活跃节点延迟`);
    }
    await loadPolicies();
  }
  pingAllBtn.addEventListener('click', () => pingActiveNodes(false));

  function closeAllMenus() {
    document.querySelectorAll('.p-menu.open').forEach(m => m.classList.remove('open'));
    document.querySelectorAll('.p-card.menu-open').forEach(c => c.classList.remove('menu-open'));
  }
  document.addEventListener('click', closeAllMenus);

  async function loadPolicies() {
    try {
      const res = await fetch(`${API_BASE}/proxies`, { headers: getHeaders() });
      if (!res.ok) throw new Error();
      const data = await res.json();
      proxiesCache = data.proxies || {};
      renderNodeTicker();

      const groups = Object.values(proxiesCache).filter(
        p => ['Selector', 'URLTest', 'Fallback', 'LoadBalance'].includes(p.type) && p.name !== 'GLOBAL'
      );
      document.getElementById('policyTitle').textContent = `代理策略组 (${groups.length})`;
      if (!groups.length) {
        extGrid.innerHTML = '<div class="glass policy-card" style="color:var(--text-sub);font-size:13px;">未读取到策略组</div>';
        return;
      }

      extGrid.innerHTML = '';
      groups.forEach(g => {
        const card = document.createElement('div');
        card.className = 'glass policy-card p-card';
        const hasNodes = Array.isArray(g.all) && g.all.length > 0;
        const curDelay = getDelay(g.now);

        card.innerHTML = `
          <div class="policy-top">
            <span class="policy-name" title="${g.name}">${formatNodeHtml(g.name)}</span>
            <div class="p-head-right">
              <button class="p-ping-btn" type="button" title="测试该组节点延迟">测速</button>
              <span class="policy-type">${g.type}</span>
            </div>
          </div>
          <div class="p-drop">
            <button class="p-trigger" type="button" ${hasNodes ? '' : 'disabled'}>
              <span class="p-val">${formatNodeHtml(g.now || '--')}</span>
              <span class="p-meta">${renderMs(curDelay)}<span style="font-size:10px;opacity:0.6;">▼</span></span>
            </button>
            <div class="p-menu"></div>
          </div>`;

        const pingBtn = card.querySelector('.p-ping-btn');
        pingBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          pingGroup(g.name, pingBtn);
        });

        if (hasNodes) {
          const trigger = card.querySelector('.p-trigger');
          const menu = card.querySelector('.p-menu');
          (g.all || []).filter(node => node === g.now || !isInfoNode(node)).forEach(node => {
            const item = document.createElement('div');
            item.className = 'p-item' + (node === g.now ? ' active' : '');
            item.innerHTML = `<span class="p-val">${formatNodeHtml(node)}</span>${renderMs(getDelay(node))}`;
            item.addEventListener('click', async (e) => {
              e.stopPropagation();
              closeAllMenus();
              try {
                const putRes = await fetch(`${API_BASE}/proxies/${encodeURIComponent(g.name)}`, {
                  method: 'PUT',
                  headers: { ...getHeaders(), 'Content-Type': 'application/json' },
                  body: JSON.stringify({ name: node })
                });
                if (!putRes.ok) {
                  showToast(`内核不支持手动切换 ${g.type} 策略组`);
                  return;
                }
                showToast(`已切换 ${g.name} → ${node}`);
                loadPolicies();
              } catch {
                showToast('切换节点失败');
              }
            });
            menu.appendChild(item);
          });

          trigger.addEventListener('click', (e) => {
            e.stopPropagation();
            const wasOpen = menu.classList.contains('open');
            closeAllMenus();
            if (!wasOpen) {
              menu.classList.add('open');
              card.classList.add('menu-open');
            }
          });
        }
        extGrid.appendChild(card);
      });
    } catch {
      extGrid.innerHTML = '<div class="glass policy-card" style="color:var(--text-sub);font-size:13px;">无法加载策略组（请点击上方「密钥」填写 Secret）</div>';
    }
  }

  const TICKER_KEY = 'nav_ticker_enabled';
  const isTickerEnabled = () => localStorage.getItem(TICKER_KEY) !== 'false';

  const tickerEl = document.createElement('div');
  tickerEl.className = 'node-ticker hidden';
  tickerEl.id = 'nodeTicker';
  tickerEl.title = '点击刷新活跃节点延迟（悬停可暂停滚动）';
  const headerEl = document.querySelector('.header');
  if (headerEl) headerEl.appendChild(tickerEl);

  tickerEl.addEventListener('click', () => pingActiveNodes(false));

  function buildTickerSpark(points, color) {
    if (!points || points.length < 2) {
      return `<svg class="ticker-spark" viewBox="0 0 32 13"><line x1="1" y1="7" x2="31" y2="7" stroke="${color}" stroke-width="1.3" opacity="0.55"/></svg>`;
    }
    const valid = points.map(v => (v > 0 ? v : 1000));
    const min = Math.min(...valid);
    const max = Math.max(...valid);
    const span = Math.max(10, max - min);
    const pts = valid.map((v, i) => {
      const x = 1 + (i / (valid.length - 1)) * 30;
      const y = 11.5 - ((v - min) / span) * 9.5;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
    return `<svg class="ticker-spark" viewBox="0 0 32 13"><polyline fill="none" stroke="${color}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" points="${pts}"/></svg>`;
  }

  function renderNodeTicker() {
    if (!isTickerEnabled()) {
      tickerEl.classList.add('hidden');
      return;
    }
    const activeNodes = [];
    const seen = new Set();
    Object.values(proxiesCache).forEach(p => {
      if (['Selector', 'URLTest', 'Fallback', 'LoadBalance'].includes(p.type) && p.now && !['DIRECT', 'REJECT', 'PASS'].includes(p.now)) {
        let cur = p.now, d = 0;
        while (proxiesCache[cur]?.now && d < 4) { cur = proxiesCache[cur].now; d++; }
        if (cur && !seen.has(cur) && !['DIRECT', 'REJECT', 'PASS'].includes(cur) && !isInfoNode(cur)) {
          seen.add(cur);
          activeNodes.push(cur);
        }
      }
    });

    if (!activeNodes.length) {
      tickerEl.classList.add('hidden');
      return;
    }

    const itemsHtml = activeNodes.map(name => {
      const p = proxiesCache[name];
      const hist = (p?.history || []).slice(-10).map(h => h.delay);
      const cur = hist.length ? hist[hist.length - 1] : null;
      const prev = hist.length >= 2 ? hist[hist.length - 2] : null;

      let cls = 'flat';
      let label = '--';
      let color = '#98989d';

      if (cur === 0) {
        cls = 'bad';
        label = '超时';
        color = '#ff453a';
      } else if (typeof cur === 'number') {
        if (prev === 0) {
          cls = 'down';
          label = `${cur}ms ↓`;
          color = '#30d158';
        } else if (typeof prev === 'number' && prev > 0) {
          const diff = cur - prev;
          if (diff < -2) {
            cls = 'down';
            label = `${cur}ms ↓`;
            color = '#30d158';
          } else if (diff > 2) {
            cls = 'up';
            label = `${cur}ms ↑`;
            color = cur >= 350 ? '#ff453a' : '#ff9f0a';
          } else {
            cls = 'flat';
            label = `${cur}ms →`;
            color = '#30d158';
          }
        } else {
          cls = cur < 200 ? 'down' : cur < 450 ? 'up' : 'bad';
          label = `${cur}ms →`;
          color = cur < 200 ? '#30d158' : cur < 450 ? '#ff9f0a' : '#ff453a';
        }
      }

      return `<span class="ticker-item"><span class="ticker-name">${formatNodeHtml(name)}</span><span class="ticker-delay ${cls}">${label}</span>${buildTickerSpark(hist, color)}</span>`;
    }).join('');

    tickerEl.classList.remove('hidden', 'scrolling');
    tickerEl.innerHTML = `<div class="ticker-track">${itemsHtml}</div>`;

    requestAnimationFrame(() => {
      const track = tickerEl.querySelector('.ticker-track');
      if (!track) return;
      if (track.scrollWidth > tickerEl.clientWidth - 12) {
        track.innerHTML = itemsHtml + itemsHtml;
        const dur = Math.max(18, Math.round(activeNodes.length * 4.2));
        tickerEl.style.setProperty('--ticker-dur', `${dur}s`);
        tickerEl.classList.add('scrolling');
      }
    });
  }

  window.NodeTicker = {
    isEnabled: isTickerEnabled,
    setEnabled: (val) => {
      localStorage.setItem(TICKER_KEY, val ? 'true' : 'false');
      renderNodeTicker();
    }
  };

  loadPolicies();
})();
