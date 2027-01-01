(function () {
  const DEFAULT_WORLD_ZONES = [
    { label: '东京', tz: 'Asia/Tokyo' },
    { label: '洛杉矶', tz: 'America/Los_Angeles' },
    { label: '纽约', tz: 'America/New_York' },
    { label: '伦敦', tz: 'Europe/London' }
  ];
  const WC_KEY = 'nav_world_clocks';
  let WORLD_ZONES = (function () {
    try {
      const raw = localStorage.getItem(WC_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return DEFAULT_WORLD_ZONES.slice();
  })();

  const svg = (inner) =>
    `<svg class="w-svg" viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

  const W_ICONS = {
    sun: svg(`<circle cx="12" cy="12" r="4" stroke="#ffd60a" fill="rgba(255,214,10,0.22)"/><path stroke="#ffd60a" d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>`),
    partly: svg(`<circle cx="16" cy="8.5" r="3" stroke="#ffd60a" fill="rgba(255,214,10,0.22)"/><path stroke="#ffd60a" d="M16 3v1.2M21.5 8.5h-1.2M19.8 4.7l-.8.8M12.2 4.7l.8.8"/><path stroke="#e2e8f0" fill="rgba(226,232,240,0.12)" d="M16.5 19H8a5 5 0 1 1 4.9-6.2h3.6a3.1 3.1 0 1 1 0 6.2Z"/>`),
    cloudy: svg(`<path stroke="#cbd5e1" fill="rgba(203,213,225,0.12)" d="M17.5 18.5H8.5a5.5 5.5 0 1 1 5.3-7h3.7a3.5 3.5 0 1 1 0 7Z"/>`),
    fog: svg(`<path stroke="#cbd5e1" d="M4 8h16M2.5 12h19M6 16h12"/>`),
    drizzle: svg(`<path stroke="#cbd5e1" fill="rgba(203,213,225,0.1)" d="M17 15H8.5a4.8 4.8 0 1 1 4.6-6.1H17a3.1 3.1 0 1 1 0 6.1Z"/><path stroke="#64d2ff" d="M10 18l-.8 2.2M15 18l-.8 2.2"/>`),
    rain: svg(`<path stroke="#cbd5e1" fill="rgba(203,213,225,0.1)" d="M17 15H8.5a4.8 4.8 0 1 1 4.6-6.1H17a3.1 3.1 0 1 1 0 6.1Z"/><path stroke="#38bdf8" d="M8.5 18l-1 3M13 18l-1 3M17.5 18l-1 3"/>`),
    snow: svg(`<path stroke="#cbd5e1" fill="rgba(203,213,225,0.1)" d="M17 15H8.5a4.8 4.8 0 1 1 4.6-6.1H17a3.1 3.1 0 1 1 0 6.1Z"/><g stroke="#bae6fd" stroke-width="2.4"><path d="M9 18.5h.01M13 20.5h.01M17 18.5h.01M11 21h.01M15 18.5h.01"/></g>`),
    storm: svg(`<path stroke="#cbd5e1" fill="rgba(203,213,225,0.1)" d="M17 14.5H8.5a4.8 4.8 0 1 1 4.6-6.1H17a3.1 3.1 0 1 1 0 6.1Z"/><path stroke="#ffd60a" fill="rgba(255,214,10,0.2)" d="M13 14.5l-2.2 3.5h2.6l-1.4 3.5"/><path stroke="#64d2ff" d="M8 18l-.7 2M17 18l-.7 2"/>`)
  };

  const DROP_SVG = `<svg class="w-drop-svg" viewBox="0 0 24 24" fill="#64d2ff"><path d="M12 2.7l5.7 5.7a8 8 0 1 1-11.4 0z"/></svg>`;

  const header = document.querySelector('.header');
  const oldClockEl = document.getElementById('clock');
  const oldDateEl = document.getElementById('date');

  const extClockEl = document.createElement('div');
  extClockEl.className = 'ext-clock';
  extClockEl.id = 'extClock';
  oldClockEl.insertAdjacentElement('beforebegin', extClockEl);

  const dateRow = document.createElement('div');
  dateRow.className = 'date-weather-row';
  dateRow.innerHTML = `<span id="extDate"></span><span class="weather-inline" id="inlineWeather" title="点击切换城市">加载天气...</span>`;
  oldDateEl.replaceWith(dateRow);

  const wcRow = document.createElement('div');
  wcRow.className = 'world-clocks';
  wcRow.id = 'worldClocks';
  header.appendChild(wcRow);

  const bmEl = document.getElementById('bookmarks');
  const weatherSec = document.createElement('div');
  weatherSec.className = 'glass weather-card';
  weatherSec.innerHTML = `
    <div class="panel-head">
      <div class="panel-title">
        <span>未来七天天气</span>
        <span class="badge" id="wCityBadge">定位中</span>
      </div>
      <button class="badge" id="changeCityBtn" type="button">切换城市</button>
    </div>
    <div class="weather-days" id="weatherDays">
      <div style="color:var(--text-sub);font-size:13px;">正在拉取天气数据...</div>
    </div>`;
  bmEl.insertAdjacentElement('afterend', weatherSec);

  function getDayDiff(now, tz) {
    const parts = (z) => new Intl.DateTimeFormat('en-CA', {
      timeZone: z, year: 'numeric', month: '2-digit', day: '2-digit'
    }).format(now).split('-').map(Number);
    const [ly, lm, ld] = parts(undefined);
    const [ty, tm, td] = parts(tz);
    return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(ly, lm - 1, ld)) / 86400000);
  }

  const SHOW_SEC_KEY = 'nav_show_seconds';
  const getShowSeconds = () => localStorage.getItem(SHOW_SEC_KEY) !== 'false';

  function tickAllClocks() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    extClockEl.textContent = getShowSeconds() ? `${hh}:${mm}:${ss}` : `${hh}:${mm}`;

    document.getElementById('extDate').textContent =
      now.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });

    if (!WORLD_ZONES.length) {
      wcRow.style.display = 'none';
      return;
    }
    wcRow.style.display = '';
    wcRow.innerHTML = WORLD_ZONES.map(z => {
      const t = new Intl.DateTimeFormat('zh-CN', {
        timeZone: z.tz, hour: '2-digit', minute: '2-digit', hour12: false
      }).format(now);
      const diff = getDayDiff(now, z.tz);
      const tag = diff > 0 ? `<span class="wc-day">+${diff}</span>` : diff < 0 ? `<span class="wc-day">${diff}</span>` : '';
      return `<span class="wc-item"><span>${z.label}</span><span class="wc-time">${t}${tag}</span></span>`;
    }).join('');
  }
  tickAllClocks();
  setInterval(tickAllClocks, 1000);

  window.WorldClocks = {
    DEFAULT_ZONES: DEFAULT_WORLD_ZONES,
    getZones: () => WORLD_ZONES,
    saveZones: (list) => {
      WORLD_ZONES = Array.isArray(list) ? list : DEFAULT_WORLD_ZONES.slice();
      localStorage.setItem(WC_KEY, JSON.stringify(WORLD_ZONES));
      tickAllClocks();
    }
  };

  window.ClockOptions = {
    getShowSeconds,
    setShowSeconds: (val) => {
      localStorage.setItem(SHOW_SEC_KEY, val ? 'true' : 'false');
      tickAllClocks();
    }
  };

  function parseWmo(code) {
    if (code === 0) return [W_ICONS.sun, '晴'];
    if (code <= 2) return [W_ICONS.partly, '多云'];
    if (code === 3) return [W_ICONS.cloudy, '阴'];
    if (code <= 48) return [W_ICONS.fog, '雾'];
    if (code <= 57) return [W_ICONS.drizzle, '毛毛雨'];
    if (code <= 67) return [W_ICONS.rain, '雨'];
    if (code <= 77) return [W_ICONS.snow, '雪'];
    if (code <= 82) return [W_ICONS.drizzle, '阵雨'];
    if (code <= 86) return [W_ICONS.snow, '阵雪'];
    return [W_ICONS.storm, '雷雨'];
  }

  function getSavedCity() {
    try {
      const raw = localStorage.getItem('nav_weather_city');
      if (raw) return JSON.parse(raw);
    } catch {}
    return { name: '上海', lat: 31.2304, lon: 121.4737 };
  }

  async function loadWeather() {
    const city = getSavedCity();
    document.getElementById('wCityBadge').textContent = city.name;
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=7`;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error();
      const d = await res.json();

      const [curIcon, curText] = parseWmo(d.current.weather_code);
      const curTemp = Math.round(d.current.temperature_2m);
      document.getElementById('inlineWeather').innerHTML = `${city.name} ${curIcon} ${curTemp}°C ${curText}`;
      window.__currentWeatherCode = d.current.weather_code;
      window.dispatchEvent(new CustomEvent('weather:updated', { detail: { code: d.current.weather_code } }));

      const daysEl = document.getElementById('weatherDays');
      const weekMap = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
      daysEl.innerHTML = d.daily.time.map((dateStr, i) => {
        const dt = new Date(dateStr + 'T00:00:00');
        const label = i === 0 ? '今天' : i === 1 ? '明天' : weekMap[dt.getDay()];
        const [icon, desc] = parseWmo(d.daily.weather_code[i]);
        const tmax = Math.round(d.daily.temperature_2m_max[i]);
        const tmin = Math.round(d.daily.temperature_2m_min[i]);
        const pop = d.daily.precipitation_probability_max[i] ?? 0;
        return `
          <div class="w-day" title="${dateStr} ${desc}">
            <div class="w-day-name">${label}</div>
            <div class="w-day-icon">${icon}</div>
            <div class="w-day-temp">${tmax}° <span class="w-day-min">/ ${tmin}°</span></div>
            <div class="w-day-pop">${pop > 0 ? DROP_SVG + pop + '%' : desc}</div>
          </div>`;
      }).join('');
    } catch {
      document.getElementById('inlineWeather').textContent = `${city.name} 天气获取失败`;
    }
  }

  async function switchCity() {
    const cur = getSavedCity();
    const input = prompt('输入城市名（支持中文或英文，如 北京、上海、Tokyo）：', cur.name);
    if (!input || !input.trim()) return;
    try {
      const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(input.trim())}&count=1&language=zh&format=json`;
      const res = await fetch(geoUrl);
      const data = await res.json();
      if (!data.results || !data.results.length) {
        alert('未找到该城市，请换个名称或英文重试');
        return;
      }
      const r = data.results[0];
      localStorage.setItem('nav_weather_city', JSON.stringify({
        name: r.name, lat: r.latitude, lon: r.longitude
      }));
      loadWeather();
    } catch {
      alert('城市查询失败，请检查网络连接');
    }
  }

  document.getElementById('inlineWeather').addEventListener('click', switchCity);
  document.getElementById('changeCityBtn').addEventListener('click', switchCity);

  loadWeather();
  setInterval(loadWeather, 1800000);
})();
