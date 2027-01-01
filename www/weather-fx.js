(function () {
  const FX_KEY = 'nav_weather_fx'; // 'auto' | 'off' | 'snow' | 'rain' | 'drizzle' | 'storm' | 'fog' | 'sun' | 'cloudy'

  const canvas = document.createElement('canvas');
  canvas.id = 'weatherCanvas';
  document.body.prepend(canvas);
  const ctx = canvas.getContext('2d');

  let width = 0;
  let height = 0;
  let dpr = 1;
  let rafId = null;
  let particles = [];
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

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', () => {
    resize();
    if (activeEffect !== 'none') initParticles(activeEffect);
  });

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function initParticles(effect) {
    particles = [];
    flashAlpha = 0;
    nextFlashTime = performance.now() + rand(5000, 12000);

    if (effect === 'snow') {
      const count = Math.min(65, Math.max(30, Math.floor(width / 24)));
      for (let i = 0; i < count; i++) {
        particles.push({
          x: rand(0, width),
          y: rand(0, height),
          r: rand(1.2, 3.4),
          vy: rand(0.35, 1.05),
          vx: rand(-0.25, 0.25),
          phase: rand(0, Math.PI * 2),
          sway: rand(0.25, 0.7),
          alpha: rand(0.18, 0.48)
        });
      }
    } else if (effect === 'rain' || effect === 'drizzle' || effect === 'storm') {
      const factor = effect === 'drizzle' ? 32 : effect === 'storm' ? 14 : 20;
      const count = Math.min(110, Math.max(35, Math.floor(width / factor)));
      for (let i = 0; i < count; i++) {
        particles.push({
          x: rand(-50, width + 50),
          y: rand(0, height),
          len: effect === 'drizzle' ? rand(8, 14) : rand(12, 24),
          vy: effect === 'drizzle' ? rand(4.5, 7) : effect === 'storm' ? rand(10, 15) : rand(7.5, 11.5),
          vx: effect === 'storm' ? rand(-2.2, -1.2) : rand(-1.0, -0.5),
          alpha: effect === 'drizzle' ? rand(0.08, 0.2) : rand(0.12, 0.28)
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
      const count = 24;
      for (let i = 0; i < count; i++) {
        particles.push({
          x: rand(0, width),
          y: rand(0, height),
          r: rand(1.0, 2.6),
          vy: rand(-0.18, -0.05),
          vx: rand(-0.12, 0.12),
          phase: rand(0, Math.PI * 2),
          alpha: rand(0.08, 0.24)
        });
      }
    }
  }

  function step(now) {
    ctx.clearRect(0, 0, width, height);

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

      if (activeEffect === 'storm') {
        if (now > nextFlashTime) {
          flashAlpha = 0.12;
          nextFlashTime = now + rand(6500, 15000);
        }
        if (flashAlpha > 0.002) {
          ctx.fillStyle = `rgba(210, 228, 255, ${flashAlpha})`;
          ctx.fillRect(0, 0, width, height);
          flashAlpha *= 0.88;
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
    }

    rafId = requestAnimationFrame(step);
  }

  function start(effect) {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    ctx.clearRect(0, 0, width, height);
    activeEffect = prefersReduced ? 'none' : effect;
    if (activeEffect === 'none' || activeEffect === 'off' || document.hidden) return;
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
