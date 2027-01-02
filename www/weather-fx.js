(function () {
  const FX_KEY = 'nav_weather_fx'; // 'auto' | 'off' | 'snow' | 'rain' | 'drizzle' | 'storm' | 'fog' | 'sun' | 'cloudy'

  const canvas = document.createElement('canvas');
  canvas.id = 'weatherCanvas';
  document.body.prepend(canvas);
  const ctx = canvas.getContext('2d');

  const frontCanvas = document.createElement('canvas');
  frontCanvas.id = 'weatherFxFront';
  document.body.appendChild(frontCanvas);
  const fctx = frontCanvas.getContext('2d');

  let width = 0;
  let height = 0;
  let dpr = 1;
  let rafId = null;
  let particles = [];
  let frontParticles = [];
  let splashes = [];
  let settledSnow = [];
  let cardRects = [];
  let lastRectScan = 0;
  let pointerX = -9999;
  let pointerY = -9999;
  let activeEffect = 'none';
  let liveEffect = 'none';
  let flashAlpha = 0;
  let nextFlashTime = 0;

  const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function wmoToEffect(code) {
    if (code === undefined || code === null) return 'none';
    if (code === 0) return 'sun';
    if (code <= 3) return 'cloudy';
    if (code <= 48) return 'fog';
    if (code <= 57) return 'drizzle';
    if (code <= 67 || (code >= 80 && code <= 82)) return 'rain';
    if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) return 'snow';
    if (code >= 95) return 'storm';
    return 'none';
  }

  function scanCardRects() {
    const els = document.querySelectorAll('.container .glass');
    const rects = [];
    for (let i = 0; i < els.length; i++) {
      const r = els[i].getBoundingClientRect();
      if (r.width < 40 || r.height < 24) continue;
      if (r.bottom < 0 || r.top > height) continue;
      rects.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
    }
    cardRects = rects;
    lastRectScan = performance.now();
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    frontCanvas.width = Math.floor(width * dpr);
    frontCanvas.height = Math.floor(height * dpr);
    fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    scanCardRects();
  }
  resize();

  window.addEventListener('resize', () => {
    resize();
    if (activeEffect !== 'none') initParticles(activeEffect);
  });
  window.addEventListener('scroll', () => {
    if (activeEffect !== 'none') scanCardRects();
  }, { passive: true });
  window.addEventListener('pointermove', (e) => {
    pointerX = e.clientX;
    pointerY = e.clientY;
  }, { passive: true });
  window.addEventListener('pointerleave', () => {
    pointerX = -9999;
    pointerY = -9999;
  }, { passive: true });

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function initParticles(effect) {
    particles = [];
    frontParticles = [];
    splashes = [];
    settledSnow = [];
    flashAlpha = 0;
    document.documentElement.style.setProperty('--weather-flash', '0');
    nextFlashTime = performance.now() + rand(5000, 12000);
    const isMobile = width < 768;

    if (effect === 'snow') {
      const count = Math.min(60, Math.max(28, Math.floor(width / 26)));
      for (let i = 0; i < count; i++) {
        particles.push({
          x: rand(0, width),
          y: rand(0, height),
          r: rand(1.2, 3.2),
          vy: rand(0.35, 1.0),
          vx: rand(-0.25, 0.25),
          phase: rand(0, Math.PI * 2),
          sway: rand(0.25, 0.7),
          alpha: rand(0.18, 0.45)
        });
      }
      const fCount = isMobile ? 10 : 18;
      for (let i = 0; i < fCount; i++) {
        frontParticles.push({
          x: rand(0, width),
          y: rand(-40, height),
          r: rand(1.3, 2.6),
          vy: rand(0.45, 1.05),
          vx: rand(-0.2, 0.2),
          phase: rand(0, Math.PI * 2),
          sway: rand(0.2, 0.55),
          alpha: rand(0.28, 0.58)
        });
      }
    } else if (effect === 'rain' || effect === 'drizzle' || effect === 'storm') {
      const factor = effect === 'drizzle' ? 34 : effect === 'storm' ? 16 : 22;
      const count = Math.min(96, Math.max(32, Math.floor(width / factor)));
      for (let i = 0; i < count; i++) {
        particles.push({
          x: rand(-50, width + 50),
          y: rand(0, height),
          len: effect === 'drizzle' ? rand(8, 14) : rand(12, 24),
          vy: effect === 'drizzle' ? rand(4.5, 7) : effect === 'storm' ? rand(10, 15) : rand(7.5, 11.5),
          vx: effect === 'storm' ? rand(-2.2, -1.2) : rand(-1.0, -0.5),
          alpha: effect === 'drizzle' ? rand(0.08, 0.18) : rand(0.12, 0.26)
        });
      }
      const fCount = isMobile
        ? (effect === 'drizzle' ? 6 : 10)
        : (effect === 'drizzle' ? 10 : effect === 'storm' ? 22 : 16);
      for (let i = 0; i < fCount; i++) {
        frontParticles.push({
          x: rand(-40, width + 60),
          y: rand(-60, height),
          len: effect === 'drizzle' ? rand(7, 12) : rand(10, 18),
          vy: effect === 'drizzle' ? rand(4.8, 7.2) : effect === 'storm' ? rand(10.5, 14.5) : rand(7.8, 11.2),
          vx: effect === 'storm' ? rand(-2.0, -1.1) : rand(-0.9, -0.4),
          alpha: effect === 'drizzle' ? rand(0.12, 0.22) : rand(0.18, 0.34)
        });
      }
    } else if (effect === 'fog' || effect === 'cloudy') {
      const count = effect === 'fog' ? 7 : 5;
      for (let i = 0; i < count; i++) {
        particles.push({
          x: rand(-200, width + 200),
          y: rand(0, height * (effect === 'cloudy' ? 0.65 : 1)),
          r: rand(180, 340),
          vx: rand(0.08, 0.24) * (Math.random() > 0.5 ? 1 : -1),
          alpha: effect === 'fog' ? rand(0.035, 0.075) : rand(0.025, 0.055)
        });
      }
    } else if (effect === 'sun') {
      const count = 20;
      for (let i = 0; i < count; i++) {
        particles.push({
          x: rand(0, width),
          y: rand(0, height),
          r: rand(1.0, 2.4),
          vy: rand(-0.18, -0.05),
          vx: rand(-0.12, 0.12),
          phase: rand(0, Math.PI * 2),
          alpha: rand(0.08, 0.22)
        });
      }
      const fCount = isMobile ? 5 : 8;
      for (let i = 0; i < fCount; i++) {
        frontParticles.push({
          x: rand(0, width),
          y: rand(0, height),
          r: rand(1.2, 2.4),
          vy: rand(-0.16, -0.04),
          vx: rand(-0.14, 0.14),
          phase: rand(0, Math.PI * 2),
          alpha: rand(0.1, 0.24)
        });
      }
    }
    scanCardRects();
  }

  function hitCardTop(x, prevY, nextY) {
    for (let i = 0; i < cardRects.length; i++) {
      const c = cardRects[i];
      if (x >= c.left + 10 && x <= c.right - 10 && prevY <= c.top + 4 && nextY >= c.top) {
        return c;
      }
    }
    return null;
  }

  function spawnSplash(x, y, isStorm) {
    const n = isStorm ? 3 : 2;
    for (let i = 0; i < n; i++) {
      splashes.push({
        x: x + rand(-2, 2),
        y: y,
        vx: rand(-1.3, 1.3),
        vy: rand(-2.2, -0.9),
        r: rand(0.8, 1.5),
        alpha: rand(0.32, 0.56)
      });
    }
    if (splashes.length > 90) splashes.splice(0, splashes.length - 90);
  }

  function step(now) {
    ctx.clearRect(0, 0, width, height);
    fctx.clearRect(0, 0, width, height);

    if (now - lastRectScan > 1200) {
      scanCardRects();
    }

    if (activeEffect === 'snow') {
      for (const p of particles) {
        p.phase += 0.012;
        p.x += p.vx + Math.sin(p.phase) * p.sway;
        p.y += p.vy;
        if (p.y > height + 10) { p.y = -10; p.x = rand(0, width); }
        if (p.x > width + 10) p.x = -10;
        if (p.x < -10) p.x = width + 10;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(235, 244, 255, ${p.alpha})`;
        ctx.fill();
      }

      for (const p of frontParticles) {
        const prevY = p.y;
        p.phase += 0.014;
        p.x += p.vx + Math.sin(p.phase) * p.sway;
        p.y += p.vy;

        const hit = hitCardTop(p.x, prevY, p.y);
        if (hit && Math.random() < 0.72) {
          settledSnow.push({
            x: p.x,
            y: hit.top + rand(0.5, 1.8),
            r: Math.min(2.4, p.r * 0.95),
            alpha: Math.min(0.62, p.alpha + 0.14),
            decay: rand(0.0012, 0.0024),
            vy: 0,
            card: hit
          });
          if (settledSnow.length > 64) settledSnow.shift();
          p.y = -10 - rand(0, 30);
          p.x = rand(0, width);
          continue;
        }

        if (p.y > height + 10) { p.y = -10; p.x = rand(0, width); }
        if (p.x > width + 10) p.x = -10;
        if (p.x < -10) p.x = width + 10;

        fctx.beginPath();
        fctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        fctx.fillStyle = `rgba(240, 248, 255, ${p.alpha})`;
        fctx.fill();
      }

      for (let i = settledSnow.length - 1; i >= 0; i--) {
        const s = settledSnow[i];
        const c = s.card;
        const hovered = c && pointerX >= c.left && pointerX <= c.right && pointerY >= c.top && pointerY <= c.bottom;
        if (hovered && s.vy === 0) {
          s.vy = rand(0.55, 1.25);
        }
        if (s.vy > 0) {
          s.y += s.vy;
          s.alpha -= 0.018;
        } else {
          s.alpha -= s.decay;
        }
        if (s.alpha <= 0.01) {
          settledSnow.splice(i, 1);
          continue;
        }
        fctx.beginPath();
        fctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        fctx.fillStyle = `rgba(240, 248, 255, ${s.alpha})`;
        fctx.fill();
      }
    } else if (activeEffect === 'rain' || activeEffect === 'drizzle' || activeEffect === 'storm') {
      ctx.lineWidth = 1;
      ctx.lineCap = 'round';
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.y > height + 30) {
          p.y = -p.len - rand(0, 40);
          p.x = rand(-40, width + 60);
        }
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + p.vx * 1.6, p.y + p.len);
        ctx.strokeStyle = `rgba(186, 224, 255, ${p.alpha})`;
        ctx.stroke();
      }

      fctx.lineWidth = 1;
      fctx.lineCap = 'round';
      for (const p of frontParticles) {
        const prevY = p.y + p.len;
        p.x += p.vx;
        p.y += p.vy;
        const nextY = p.y + p.len;
        const hit = hitCardTop(p.x, prevY, nextY);
        if (hit) {
          spawnSplash(p.x, hit.top, activeEffect === 'storm');
          p.y = -p.len - rand(0, 50);
          p.x = rand(-40, width + 60);
          continue;
        }
        if (p.y > height + 30) {
          p.y = -p.len - rand(0, 40);
          p.x = rand(-40, width + 60);
        }
        fctx.beginPath();
        fctx.moveTo(p.x, p.y);
        fctx.lineTo(p.x + p.vx * 1.4, p.y + p.len);
        fctx.strokeStyle = `rgba(198, 232, 255, ${p.alpha})`;
        fctx.stroke();
      }

      for (let i = splashes.length - 1; i >= 0; i--) {
        const s = splashes[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vy += 0.16;
        s.alpha -= 0.026;
        if (s.alpha <= 0.01) {
          splashes.splice(i, 1);
          continue;
        }
        fctx.beginPath();
        fctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        fctx.fillStyle = `rgba(210, 236, 255, ${s.alpha})`;
        fctx.fill();
      }

      if (activeEffect === 'storm') {
        if (now > nextFlashTime) {
          flashAlpha = 0.12;
          nextFlashTime = now + rand(6500, 15000);
        }
        if (flashAlpha > 0.002) {
          ctx.fillStyle = `rgba(210, 228, 255, ${flashAlpha})`;
          ctx.fillRect(0, 0, width, height);
          document.documentElement.style.setProperty('--weather-flash', Math.min(1, flashAlpha * 7).toFixed(3));
          flashAlpha *= 0.88;
        } else if (flashAlpha !== 0) {
          flashAlpha = 0;
          document.documentElement.style.setProperty('--weather-flash', '0');
        }
      }
    } else if (activeEffect === 'fog' || activeEffect === 'cloudy') {
      for (const p of particles) {
        p.x += p.vx;
        if (p.x - p.r > width + 100) p.x = -p.r - 100;
        if (p.x + p.r < -100) p.x = width + p.r + 100;
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
        grad.addColorStop(0, `rgba(220, 230, 245, ${p.alpha})`);
        grad.addColorStop(1, 'rgba(220, 230, 245, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (activeEffect === 'sun') {
      const glow = ctx.createRadialGradient(width * 0.85, height * 0.08, 0, width * 0.85, height * 0.08, Math.max(width, height) * 0.45);
      glow.addColorStop(0, 'rgba(255, 214, 102, 0.09)');
      glow.addColorStop(1, 'rgba(255, 214, 102, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      for (const p of particles) {
        p.phase += 0.015;
        p.x += p.vx;
        p.y += p.vy;
        if (p.y < -10) { p.y = height + 10; p.x = rand(0, width); }
        if (p.x < -10) p.x = width + 10;
        if (p.x > width + 10) p.x = -10;
        const a = p.alpha * (0.65 + 0.35 * Math.sin(p.phase));
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 236, 179, ${a})`;
        ctx.fill();
      }

      for (const p of frontParticles) {
        p.phase += 0.018;
        p.x += p.vx;
        p.y += p.vy;
        if (p.y < -10) { p.y = height + 10; p.x = rand(0, width); }
        if (p.x < -10) p.x = width + 10;
        if (p.x > width + 10) p.x = -10;

        let nearEdge = false;
        for (let i = 0; i < cardRects.length; i++) {
          const c = cardRects[i];
          if (p.x >= c.left && p.x <= c.right && Math.abs(p.y - c.top) < 18) {
            nearEdge = true;
            break;
          }
        }
        const boost = nearEdge ? 1.7 : 1;
        const a = Math.min(0.45, p.alpha * (0.65 + 0.35 * Math.sin(p.phase)) * boost);
        fctx.beginPath();
        fctx.arc(p.x, p.y, p.r * (nearEdge ? 1.25 : 1), 0, Math.PI * 2);
        fctx.fillStyle = `rgba(255, 236, 179, ${a})`;
        fctx.fill();
      }
    }

    rafId = requestAnimationFrame(step);
  }

  function start(effect) {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    ctx.clearRect(0, 0, width, height);
    fctx.clearRect(0, 0, width, height);
    document.documentElement.style.setProperty('--weather-flash', '0');
    activeEffect = prefersReduced ? 'none' : effect;
    if (activeEffect === 'none' || activeEffect === 'off') {
      delete document.body.dataset.weatherFx;
      return;
    }
    document.body.dataset.weatherFx = activeEffect;
    if (document.hidden) return;
    initParticles(activeEffect);
    rafId = requestAnimationFrame(step);
  }

  function applyCurrentMode() {
    const mode = localStorage.getItem(FX_KEY) || 'auto';
    if (mode === 'off') {
      start('none');
    } else if (mode === 'auto') {
      start(liveEffect);
    } else {
      start(mode);
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    } else {
      applyCurrentMode();
    }
  });

  window.addEventListener('weather:updated', (e) => {
    liveEffect = wmoToEffect(e.detail?.code);
    applyCurrentMode();
  });

  window.WeatherFX = {
    getMode: () => localStorage.getItem(FX_KEY) || 'auto',
    setMode: (mode) => {
      localStorage.setItem(FX_KEY, mode);
      applyCurrentMode();
    },
    getLiveEffect: () => liveEffect
  };

  if (typeof window.__currentWeatherCode === 'number') {
    liveEffect = wmoToEffect(window.__currentWeatherCode);
  }
  applyCurrentMode();
})();
