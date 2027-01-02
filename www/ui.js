(function () {
  const getApiBase = () => {
    if (window.NavApp?.getClashApiBase) return window.NavApp.getClashApiBase();
    return location.protocol === 'https:'
      ? '/api/clash'
      : `http://${location.hostname || '192.168.8.1'}:9090`;
  };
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

  // 全局捕获国旗图片加载失败（兼容 Manifest V3 CSP，不使用内联 onerror）
  document.addEventListener('error', (e) => {
    if (e.target && e.target.classList && e.target.classList.contains('flag-img')) {
      e.target.style.display = 'none';
    }
  }, true);

  // --- 2. 国旗 Emoji 转高清图标 ---
  function formatNodeHtml(name) {
    const safe = name.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return safe.replace(/[\u{1F1E6}-\u{1F1FF}]{2}/gu, (pair) => {
      const pts = [...pair].map(c => c.codePointAt(0) - 0x1F1E6 + 97);
      let code = String.fromCharCode(pts[0], pts[1]);
      if (code === 'um') code = 'us';
      return `<img class="flag-img" src="https://flagcdn.com/w40/${code}.png" alt="${code.toUpperCase()}">`;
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

  const IS_DEMO_MODE = (() => {
    try {
      const host = location.hostname || '';
      const params = new URLSearchParams(location.search);
      return host === 'github.io' || host.endsWith('.github.io') || params.get('demo') === '1' || params.get('demo') === 'true';
    } catch {
      return false;
    }
  })();

  function makeDemoHistory(baseDelay) {
    const arr = [];
    let cur = baseDelay;
    for (let i = 0; i < 10; i++) {
      cur = Math.max(12, Math.round(cur + (Math.random() - 0.48) * Math.max(4, baseDelay * 0.12)));
      arr.push({ delay: cur });
    }
    return arr;
  }

  function createDemoProxies() {
    const nodeSpecs = [
      ['🇭🇰 香港 IEPL 01', 'Shadowsocks', 36],
      ['🇭🇰 香港 BGP 02', 'Trojan', 45],
      ['🇯🇵 东京 软银 01', 'VMess', 62],
      ['🇯🇵 大阪 IIJ 02', 'Trojan', 71],
      ['🇸🇬 新加坡 GIA 01', 'Shadowsocks', 53],
      ['🇹🇼 台北 Hinet 01', 'VMess', 49],
      ['🇰🇷 首尔 KT 01', 'Shadowsocks', 68],
      ['🇺🇸 洛杉矶 CN2 01', 'VLESS', 138],
      ['🇺🇸 圣何塞 9929 02', 'Trojan', 152],
      ['🇬🇧 伦敦 01', 'VLESS', 194],
      ['🇩🇪 法兰克福 01', 'Trojan', 182],
      ['🇳🇱 阿姆斯特丹 01', 'VLESS', 188],
      ['🇦🇺 悉尼 01', 'Shadowsocks', 146],
      ['🇨🇦 温哥华 01', 'Trojan', 158]
    ];
    const proxies = {
      DIRECT: { name: 'DIRECT', type: 'Direct', history: [] },
      REJECT: { name: 'REJECT', type: 'Reject', history: [] }
    };
    const allNodes = [];
    nodeSpecs.forEach(([name, type, base]) => {
      allNodes.push(name);
      proxies[name] = { name, type, history: makeDemoHistory(base) };
    });
    proxies['🚀 节点选择'] = {
      name: '🚀 节点选择',
      type: 'Selector',
      now: '🇭🇰 香港 IEPL 01',
      all: ['⚡ 自动选择', ...allNodes]
    };
    proxies['⚡ 自动选择'] = {
      name: '⚡ 自动选择',
      type: 'URLTest',
      now: '🇭🇰 香港 BGP 02',
      all: ['🇭🇰 香港 IEPL 01', '🇭🇰 香港 BGP 02', '🇹🇼 台北 Hinet 01', '🇸🇬 新加坡 GIA 01', '🇯🇵 东京 软银 01']
    };
    proxies['🤖 AI 服务'] = {
      name: '🤖 AI 服务',
      type: 'Selector',
      now: '🇺🇸 洛杉矶 CN2 01',
      all: ['🇺🇸 洛杉矶 CN2 01', '🇺🇸 圣何塞 9929 02', '🇯🇵 东京 软银 01', '🇸🇬 新加坡 GIA 01', '🇬🇧 伦敦 01']
    };
    proxies['🎬 流媒体'] = {
      name: '🎬 流媒体',
      type: 'Selector',
      now: '🇸🇬 新加坡 GIA 01',
      all: ['🇭🇰 香港 IEPL 01', '🇹🇼 台北 Hinet 01', '🇸🇬 新加坡 GIA 01', '🇯🇵 东京 软银 01', '🇺🇸 洛杉矶 CN2 01']
    };
    proxies['📺 YouTube'] = {
      name: '📺 YouTube',
      type: 'Selector',
      now: '🇹🇼 台北 Hinet 01',
      all: ['🇹🇼 台北 Hinet 01', '🇭🇰 香港 IEPL 01', '🇯🇵 东京 软银 01', '🇸🇬 新加坡 GIA 01', '🇺🇸 圣何塞 9929 02']
    };
    proxies['🎮 游戏加速'] = {
      name: '🎮 游戏加速',
      type: 'Fallback',
      now: '🇯🇵 东京 软银 01',
      all: ['🇯🇵 东京 软银 01', '🇯🇵 大阪 IIJ 02', '🇰🇷 首尔 KT 01', '🇭🇰 香港 IEPL 01']
    };
    proxies['✈️ Telegram'] = {
      name: '✈️ Telegram',
      type: 'Selector',
      now: '🇯🇵 大阪 IIJ 02',
      all: ['🇯🇵 大阪 IIJ 02', '🇸🇬 新加坡 GIA 01', '🇭🇰 香港 BGP 02', '🇳🇱 阿姆斯特丹 01']
    };
    proxies['💻 GitHub'] = {
      name: '💻 GitHub',
      type: 'Selector',
      now: '🇺🇸 圣何塞 9929 02',
      all: ['🇺🇸 圣何塞 9929 02', '🇺🇸 洛杉矶 CN2 01', '🇯🇵 东京 软银 01', '🇬🇧 伦敦 01']
    };
    proxies['🎵 Spotify'] = {
      name: '🎵 Spotify',
      type: 'Selector',
      now: '🇰🇷 首尔 KT 01',
      all: ['🇰🇷 首尔 KT 01', '🇯🇵 东京 软银 01', '🇺🇸 洛杉矶 CN2 01', '🇬🇧 伦敦 01']
    };
    proxies['🇪🇺 欧洲节点'] = {
      name: '🇪🇺 欧洲节点',
      type: 'URLTest',
      now: '🇩🇪 法兰克福 01',
      all: ['🇩🇪 法兰克福 01', '🇬🇧 伦敦 01', '🇳🇱 阿姆斯特丹 01']
    };
    proxies['🌏 亚太备用'] = {
      name: '🌏 亚太备用',
      type: 'Fallback',
      now: '🇦🇺 悉尼 01',
      all: ['🇦🇺 悉尼 01', '🇨🇦 温哥华 01', '🇬🇧 伦敦 01']
    };
    proxies['🎯 全球直连'] = {
      name: '🎯 全球直连',
      type: 'Selector',
      now: 'DIRECT',
      all: ['DIRECT', '🚀 节点选择']
    };
    return proxies;
  }

  let demoProxies = IS_DEMO_MODE ? createDemoProxies() : null;

  function jitterDemoNodes(names) {
    if (!demoProxies) return;
    names.forEach(name => {
      const p = demoProxies[name];
      if (!p || !Array.isArray(p.history) || !p.history.length) return;
      const last = p.history[p.history.length - 1].delay || 50;
      const next = Math.max(12, Math.round(last + (Math.random() - 0.48) * Math.max(6, last * 0.16)));
      p.history.push({ delay: next });
      if (p.history.length > 20) p.history.shift();
    });
  }

  // 测速单组（使用 Mihomo 组延迟接口）
  async function pingGroup(groupName, btnEl) {
    if (btnEl) btnEl.textContent = '测速中...';
    if (IS_DEMO_MODE) {
      await new Promise(r => setTimeout(r, 320));
      const g = demoProxies?.[groupName];
      if (g && Array.isArray(g.all)) jitterDemoNodes(g.all);
      await loadPolicies();
      showToast(`已更新 ${groupName} 延迟（演示）`);
      return;
    }
    try {
      await fetch(`${getApiBase()}/group/${encodeURIComponent(groupName)}/delay?url=${encodeURIComponent(TEST_URL)}&timeout=3000`, {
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
    if (IS_DEMO_MODE) {
      await new Promise(r => setTimeout(r, 350));
      jitterDemoNodes([...targets]);
      if (!silent) {
        pingAllBtn.textContent = '测速';
        showToast(`已更新 ${targets.size} 个活跃节点延迟（演示）`);
      }
      await loadPolicies();
      return;
    }
    await Promise.all([...targets].map(name =>
      fetch(`${getApiBase()}/proxies/${encodeURIComponent(name)}/delay?url=${encodeURIComponent(TEST_URL)}&timeout=3000`, {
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
      if (IS_DEMO_MODE) {
        proxiesCache = demoProxies || createDemoProxies();
      } else {
        const res = await fetch(`${getApiBase()}/proxies`, { headers: getHeaders() });
        if (!res.ok) throw new Error();
        const data = await res.json();
        proxiesCache = data.proxies || {};
      }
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
              if (IS_DEMO_MODE) {
                if (demoProxies && demoProxies[g.name]) {
                  demoProxies[g.name].now = node;
                }
                showToast(`已切换 ${g.name} → ${node}（演示）`);
                loadPolicies();
                return;
              }
              try {
                const putRes = await fetch(`${getApiBase()}/proxies/${encodeURIComponent(g.name)}`, {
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

  const headerEl = document.querySelector('.header');

  const briefEl = document.createElement('div');
  briefEl.className = 'node-briefing hidden';
  briefEl.id = 'nodeBriefing';
  briefEl.title = '点击切换下一条行情快讯（悬停暂停轮播）';
  if (headerEl) headerEl.appendChild(briefEl);

  const tickerEl = document.createElement('div');
  tickerEl.className = 'node-ticker hidden';
  tickerEl.id = 'nodeTicker';
  tickerEl.title = '点击刷新活跃节点延迟（悬停可暂停滚动）';
  if (headerEl) headerEl.appendChild(tickerEl);

  let briefItems = [];
  let briefIdx = 0;
  let briefTimer = null;
  let briefPaused = false;

  briefEl.addEventListener('mouseenter', () => { briefPaused = true; });
  briefEl.addEventListener('mouseleave', () => { briefPaused = false; });
  briefEl.addEventListener('click', () => {
    if (briefItems.length > 1) rotateBriefing(true);
  });

  function detectRegion(name) {
    const s = String(name || '');
    if (/(🇭🇰|🇯🇵|🇸🇬|🇹🇼|🇰🇷|🇲🇴|🇲🇾|🇹🇭|🇻🇳|🇮🇳|香港|日本|东京|大阪|新加坡|狮城|台湾|台北|韩国|首尔|澳门|马来|泰国|越南|印度|\b(HK|JP|SG|TW|KR|MO|MY|TH|VN|IN)\b)/i.test(s)) return '亚洲区';
    if (/(🇺🇸|🇨🇦|🇲🇽|美国|洛杉矶|圣何塞|纽约|西雅图|芝加哥|硅谷|加拿大|温哥华|多伦多|\b(US|USA|CA|LA|SJC|NYC)\b)/i.test(s)) return '北美区';
    if (/(🇬🇧|🇩🇪|🇫🇷|🇳🇱|🇨🇭|🇮🇹|🇪🇸|🇷🇺|🇸🇪|🇹🇷|英国|伦敦|德国|法兰克福|法国|巴黎|荷兰|瑞士|俄罗斯|瑞典|土耳其|\b(UK|GB|DE|FR|NL|CH|RU|EU)\b)/i.test(s)) return '欧洲区';
    return '其他区域';
  }

  function buildBriefings(activeNodes) {
    const stats = activeNodes.map(name => {
      const hist = (proxiesCache[name]?.history || []).slice(-10).map(h => h.delay);
      const cur = hist.length ? hist[hist.length - 1] : null;
      const prev = hist.length >= 2 ? hist[hist.length - 2] : null;
      return { name, region: detectRegion(name), cur, prev };
    });

    const online = stats.filter(s => typeof s.cur === 'number' && s.cur > 0);
    const offline = stats.filter(s => s.cur === 0);
    const list = [];

    if (offline.length > 0) {
      list.push(`异动提醒：<span class="brief-bad">${offline.length} 个活跃节点超时</span>，建议检查或切换策略组`);
    }

    if (online.length > 0) {
      const avg = Math.round(online.reduce((a, b) => a + b.cur, 0) / online.length);
      const withPrev = online.filter(s => typeof s.prev === 'number' && s.prev > 0);
      let deltaHtml = '';
      if (withPrev.length > 0) {
        const prevAvg = withPrev.reduce((a, b) => a + b.prev, 0) / withPrev.length;
        const curAvg = withPrev.reduce((a, b) => a + b.cur, 0) / withPrev.length;
        const pct = ((curAvg - prevAvg) / prevAvg) * 100;
        if (pct < -1.5) deltaHtml = `，较上次 <span class="brief-down">回落 ${Math.abs(pct).toFixed(1)}%</span>`;
        else if (pct > 1.5) deltaHtml = `，较上次 <span class="brief-up">走高 ${pct.toFixed(1)}%</span>`;
        else deltaHtml = `，整体走势平稳`;
      }
      list.push(`全网活跃节点 <span class="brief-hi">${online.length}/${stats.length}</span> 在线，均延迟 <span class="brief-hi">${avg}ms</span>${deltaHtml}`);

      const best = online.slice().sort((a, b) => a.cur - b.cur)[0];
      const worstUp = withPrev
        .map(s => ({ ...s, diff: s.cur - s.prev }))
        .filter(s => s.diff > 5)
        .sort((a, b) => b.diff - a.diff)[0];
      if (worstUp) {
        list.push(`全网领跑：${formatNodeHtml(best.name)} <span class="brief-down">${best.cur}ms</span> · 波动最大：${formatNodeHtml(worstUp.name)} <span class="brief-up">+${worstUp.diff}ms ↑</span>`);
      } else {
        list.push(`全网领跑节点：${formatNodeHtml(best.name)} <span class="brief-down">${best.cur}ms</span>`);
      }

      const byRegion = {};
      online.forEach(s => {
        if (!byRegion[s.region]) byRegion[s.region] = [];
        byRegion[s.region].push(s);
      });
      Object.entries(byRegion).forEach(([region, arr]) => {
        if (region === '其他区域' && Object.keys(byRegion).length > 1) return;
        const rAvg = Math.round(arr.reduce((a, b) => a + b.cur, 0) / arr.length);
        const rBest = arr.slice().sort((a, b) => a.cur - b.cur)[0];
        const rPrev = arr.filter(s => typeof s.prev === 'number' && s.prev > 0);
        let trend = `均值 <span class="brief-hi">${rAvg}ms</span>`;
        if (rPrev.length > 0) {
          const pAvg = rPrev.reduce((a, b) => a + b.prev, 0) / rPrev.length;
          const cAvg = rPrev.reduce((a, b) => a + b.cur, 0) / rPrev.length;
          const pct = ((cAvg - pAvg) / pAvg) * 100;
          if (pct < -1.5) trend = `延迟<span class="brief-down">降低 ${Math.abs(pct).toFixed(1)}%</span>（均值 ${rAvg}ms）`;
          else if (pct > 1.5) trend = `延迟<span class="brief-up">上涨 ${pct.toFixed(1)}%</span>（均值 ${rAvg}ms）`;
        }
        list.push(`${region}${trend}，表现最优：${formatNodeHtml(rBest.name)} <span class="brief-down">${rBest.cur}ms</span>`);
      });
    }
    return list;
  }

  function renderBriefText(html) {
    const textEl = briefEl.querySelector('.brief-text');
    if (!textEl) {
      briefEl.innerHTML = `<span class="brief-tag">快讯</span><span class="brief-text">${html}</span>`;
      return;
    }
    textEl.classList.add('fade');
    setTimeout(() => {
      textEl.innerHTML = html;
      textEl.classList.remove('fade');
    }, 240);
  }

  function rotateBriefing(force = false) {
    if (!briefItems.length || (!force && briefPaused)) return;
    briefIdx = (briefIdx + 1) % briefItems.length;
    renderBriefText(briefItems[briefIdx]);
  }

  function updateBriefingBar(activeNodes) {
    clearInterval(briefTimer);
    briefTimer = null;
    if (!isTickerEnabled() || !activeNodes.length) {
      briefEl.classList.add('hidden');
      return;
    }
    briefItems = buildBriefings(activeNodes);
    if (!briefItems.length) {
      briefEl.classList.add('hidden');
      return;
    }
    briefIdx = 0;
    briefEl.classList.remove('hidden');
    briefEl.innerHTML = `<span class="brief-tag">快讯</span><span class="brief-text">${briefItems[0]}</span>`;
    if (briefItems.length > 1) {
      briefTimer = setInterval(() => rotateBriefing(false), 5500);
    }
  }

  tickerEl.addEventListener('click', () => pingActiveNodes(false));

  let sparkGradSeq = 0;
  function buildSmoothPath(coords) {
    if (coords.length < 2) return '';
    let d = `M ${coords[0][0].toFixed(1)},${coords[0][1].toFixed(1)}`;
    for (let i = 0; i < coords.length - 1; i++) {
      const [x0, y0] = coords[i];
      const [x1, y1] = coords[i + 1];
      const mx = ((x0 + x1) / 2).toFixed(1);
      const my = ((y0 + y1) / 2).toFixed(1);
      if (i === 0) {
        d += ` L ${mx},${my}`;
      } else {
        d += ` Q ${x0.toFixed(1)},${y0.toFixed(1)} ${mx},${my}`;
      }
    }
    const last = coords[coords.length - 1];
    d += ` L ${last[0].toFixed(1)},${last[1].toFixed(1)}`;
    return d;
  }

  function buildTickerSpark(points, color) {
    if (!points || points.length < 2) {
      return `<svg class="ticker-spark" viewBox="0 0 38 15"><line x1="1" y1="8" x2="33" y2="8" stroke="${color}" stroke-width="1.3" opacity="0.55"/><circle cx="33" cy="8" r="1.6" fill="${color}"/><circle class="spark-ripple" cx="33" cy="8" r="1.6" fill="none" stroke="${color}" stroke-width="0.9"/></svg>`;
    }
    // 仅用正常(>0)延迟计算缩放范围，避免偶发超时把正常波动压扁
    const normals = points.filter(v => typeof v === 'number' && v > 0);
    const min = normals.length ? Math.min(...normals) : 0;
    const max = normals.length ? Math.max(...normals) : 100;
    const span = Math.max(12, max - min);

    const coords = [];
    const timeoutDots = [];
    points.forEach((v, i) => {
      const x = 1 + (i / (points.length - 1)) * 32;
      if (v === 0) {
        coords.push([x, 2]);
        timeoutDots.push(`<circle cx="${x.toFixed(1)}" cy="2" r="1.3" fill="#ff453a"/>`);
      } else {
        const y = 13 - ((v - min) / span) * 10;
        coords.push([x, y]);
      }
    });

    const linePath = buildSmoothPath(coords);
    const first = coords[0];
    const last = coords[coords.length - 1];
    const areaPath = `${linePath} L ${last[0].toFixed(1)},14.5 L ${first[0].toFixed(1)},14.5 Z`;
    const gid = `sg${++sparkGradSeq}`;

    return `<svg class="ticker-spark" viewBox="0 0 38 15">
      <defs>
        <linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${color}" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="${color}" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <path d="${areaPath}" fill="url(#${gid})"/>
      <path d="${linePath}" fill="none" stroke="${color}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
      ${timeoutDots.join('')}
      <circle class="spark-ripple" cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="1.6" fill="none" stroke="${color}" stroke-width="0.9"/>
      <circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="1.6" fill="${color}"/>
    </svg>`;
  }

  function renderNodeTicker() {
    if (!isTickerEnabled()) {
      tickerEl.classList.add('hidden');
      updateBriefingBar([]);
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
      updateBriefingBar([]);
      return;
    }
    updateBriefingBar(activeNodes);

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

  const AUTO_PING_KEY = 'nav_auto_ping_min';
  let autoPingTimer = null;

  function getAutoPingMin() {
    const v = Number(localStorage.getItem(AUTO_PING_KEY));
    return [3, 5, 10].includes(v) ? v : 0;
  }

  function setupAutoPing() {
    clearInterval(autoPingTimer);
    autoPingTimer = null;
    const mins = getAutoPingMin();
    if (mins > 0) {
      autoPingTimer = setInterval(() => {
        if (!document.hidden) pingActiveNodes(true);
      }, mins * 60 * 1000);
    }
  }

  window.NodeTicker = {
    isEnabled: isTickerEnabled,
    setEnabled: (val) => {
      localStorage.setItem(TICKER_KEY, val ? 'true' : 'false');
      renderNodeTicker();
    },
    getAutoPingMin,
    setAutoPingMin: (mins) => {
      const v = [3, 5, 10].includes(Number(mins)) ? Number(mins) : 0;
      localStorage.setItem(AUTO_PING_KEY, String(v));
      setupAutoPing();
    }
  };

  window.addEventListener('clash:config-updated', () => loadPolicies());
  setupAutoPing();
  loadPolicies();
})();
