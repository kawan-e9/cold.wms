/* Cold WMS — sky.js (v4.6)
   Langit cuaca latar samar + langit panel Input Cepat + jam hidup.
   Satu layanan cuaca bersama: Open-Meteo diambil ulang sungguhan
   sekitar tiap 10 menit, saat kembali terlihat bila basi, saat online
   kembali, dan saat label cuaca diketuk. Cache lama hanya cadangan
   dan selalu berlabel cache, tidak menyamar live. Tanpa pohon,
   bukit, atau karakter; mengikuti cuaca dan jam aktual Eumseong. */
(function () {
  "use strict";
  var WEATHER_URL = "https://api.open-meteo.com/v1/forecast?latitude=36.94&longitude=127.69" +
    "&current=weather_code,is_day,cloud_cover,precipitation,rain,snowfall,wind_speed_10m,wind_direction_10m" +
    "&daily=sunrise,sunset&timezone=Asia%2FSeoul&forecast_days=1";
  var CACHE_KEY = "cold-wms-weather-cache-v1";
  var REFRESH_MS = 600000;      /* sekitar 10 menit */
  var STALE_MS = 120000;        /* basi bila >2 menit saat kembali terlihat */
  var COND = {0:"cerah",1:"sebagian cerah",2:"berawan sebagian",3:"berawan",45:"berkabut",48:"kabut membeku",
    51:"gerimis ringan",53:"gerimis",55:"gerimis lebat",61:"hujan ringan",63:"hujan",65:"hujan lebat",
    66:"hujan membeku",67:"hujan membeku lebat",71:"salju ringan",73:"salju",75:"salju lebat",77:"butiran salju",
    80:"hujan sesaat ringan",81:"hujan sesaat",82:"hujan sesaat lebat",85:"salju sesaat",86:"salju sesaat lebat",
    95:"badai petir",96:"badai petir beres",99:"badai petir beres lebat"};

  var sky = document.createElement("div"); sky.id = "sky";
  sky.innerHTML = '<div class="orb" id="sky-orb"></div><canvas id="sky-cv"></canvas>';
  document.body.prepend(sky);
  var cv = document.getElementById("sky-cv"), ctx = cv.getContext("2d");
  var orb = document.getElementById("sky-orb");
  var panel = document.getElementById("quick-panel"), qcv = document.getElementById("quick-sky");
  var qx = qcv ? qcv.getContext("2d") : null;
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var weather = null;       /* {code,isDay,cloud,precip,wind,windDir,sunrise,sunset,at} */
  var mode = "clear", phase = "day", parts = [], drops = [], lastFetchAt = 0, inFlight = null, tickN = 0;

  function hhmm(ts) {
    var d = new Date(ts);
    return String(d.getHours()).padStart(2, "0") + "." + String(d.getMinutes()).padStart(2, "0");
  }
  function setLabel(text) {
    var el = document.getElementById("weather-status");
    if (el) el.textContent = text;
  }
  function labelLive() {
    if (!weather) return;
    setLabel("Cuaca Eumseong · " + (COND[weather.code] || "tidak dikenal") +
      " · diperbarui " + hhmm(weather.at) + " · Open-Meteo live");
  }
  function labelCache() {
    if (!weather) { setLabel("Cuaca: belum terambil · ketuk untuk coba lagi"); return; }
    setLabel("Cuaca Eumseong · " + (COND[weather.code] || "tidak dikenal") +
      " · cache " + hhmm(weather.at) + ", belum live · ketuk untuk perbarui");
  }
  function minutesOf(iso, fallback) {
    if (!iso) return fallback;
    var m = /T(\d{2}):(\d{2})/.exec(iso);
    return m ? Number(m[1]) * 60 + Number(m[2]) : fallback;
  }
  function phaseNow() {
    var now = new Date(), mins = now.getHours() * 60 + now.getMinutes();
    var mon = now.getMonth() + 1;
    var rise = minutesOf(weather && weather.sunrise, mon >= 11 || mon <= 2 ? 456 : mon >= 5 && mon <= 8 ? 312 : 378);
    var set = minutesOf(weather && weather.sunset, mon >= 11 || mon <= 2 ? 1038 : mon >= 5 && mon <= 8 ? 1188 : 1092);
    var ph = mins < rise - 45 || mins >= set + 30 ? "night" : mins < rise + 60 ? "dawn" : mins >= set - 72 ? "dusk" : "day";
    return { phase: ph, mins: mins, rise: rise, set: set };
  }
  function modeOf(code) {
    if ([71,73,75,77,85,86].indexOf(code) >= 0) return "snow";
    if ([95,96,99].indexOf(code) >= 0) return "thunder";
    if ([51,53,55,61,63,65,66,67,80,81,82].indexOf(code) >= 0) return "rain";
    if ([45,48].indexOf(code) >= 0) return "fog";
    if ([2,3].indexOf(code) >= 0) return "cloud";
    return "clear";
  }
  function seed() {
    parts = [];
    var cloud = weather ? weather.cloud : 0;
    var n = mode === "snow" ? 120 : mode === "rain" || mode === "thunder" ? 150 :
            mode === "cloud" || mode === "fog" ? Math.round(10 + cloud / 4) : 60;
    for (var i = 0; i < n; i++) parts.push({
      x: Math.random() * Math.max(1, cv.width), y: Math.random() * Math.max(1, cv.height),
      r: Math.random() * 2.4 + .7, s: Math.random() * 1.6 + .5, o: Math.random() * .7 + .25
    });
    drops = [];
    for (var j = 0; j < 50; j++) drops.push({ x: Math.random(), y: Math.random(), s: Math.random() * 3 + 3 });
  }
  function apply() {
    var p = phaseNow(); phase = p.phase;
    mode = weather ? modeOf(weather.code) : "clear";
    document.body.dataset.sky = phase;
    document.body.dataset.weather = mode;
    var bg = {
      dawn: "linear-gradient(180deg,#f6c9a8,#f9e8d8 55%,#fdf6ec)",
      day: "linear-gradient(180deg,#a8d4f0,#dff1fb 55%,#fdf8ee)",
      dusk: "linear-gradient(180deg,#e8907c,#f6c39a 55%,#fdf0e2)",
      night: "linear-gradient(180deg,#16233d,#2b3d5c 55%,#3d4a63)"
    };
    sky.style.background =
      mode === "rain" || mode === "thunder" ? "linear-gradient(180deg,#5d6f82,#93a5b5 60%,#c3ccd2)" :
      mode === "snow" ? "linear-gradient(180deg,#b9c9d9,#e6eef5 60%,#fbfcfe)" :
      mode === "fog" ? "linear-gradient(180deg,#9fb0ba,#c8d3d8 60%,#eef2f2)" :
      mode === "cloud" ? "linear-gradient(180deg,#8fb6cf,#cfdfeb 55%,#f4f1e8)" : bg[phase];
    var dayLen = Math.max(1, p.set - p.rise);
    var t = phase === "night"
      ? Math.min(1, Math.max(0, ((p.mins - p.set + 1440) % 1440) / Math.max(1, 1440 - dayLen)))
      : Math.min(1, Math.max(0, (p.mins - p.rise) / dayLen));
    orb.style.left = (8 + t * 76) + "%";
    orb.style.top = (phase === "night" ? 9 : 26 - Math.sin(t * Math.PI) * 16) + "%";
    orb.style.background = phase === "night"
      ? "radial-gradient(circle at 38% 38%,#fdf6d8,#e8ddae)"
      : "radial-gradient(circle at 40% 40%,#fff3b0,#f7b731)";
    orb.style.boxShadow = phase === "night"
      ? "0 0 40px 10px rgba(250,240,190,.45)" : "0 0 60px 22px rgba(247,183,49,.5)";
    orb.style.opacity = (mode === "rain" || mode === "thunder" || mode === "cloud" || mode === "fog") ? .25 : 1;
    seed();
    if (reduceMotion) drawFrame();
  }
  function size() {
    cv.width = Math.max(1, sky.clientWidth); cv.height = Math.max(1, sky.clientHeight);
    if (panel && qcv) { qcv.width = Math.max(1, panel.clientWidth); qcv.height = Math.max(1, panel.clientHeight); }
    seed();
    if (reduceMotion) drawFrame();
  }
  function drawMain() {
    var W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    var wind = weather ? weather.wind : 0;
    var slant = Math.max(-8, Math.min(8, wind / 4));
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (mode === "rain" || mode === "thunder") {
        ctx.strokeStyle = "rgba(190,215,240," + p.o + ")"; ctx.beginPath();
        ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - 3 - slant, p.y + 16); ctx.stroke();
        p.y += 9 * p.s; p.x -= 1.2 + slant / 3;
      } else if (mode === "snow") {
        ctx.fillStyle = "rgba(255,255,255," + (p.o + .2) + ")"; ctx.beginPath();
        ctx.arc(p.x, p.y, p.r + 1, 0, 7); ctx.fill(); p.y += p.s; p.x += Math.sin(p.y / 40) * .6;
      } else if (mode === "cloud" || mode === "fog") {
        ctx.fillStyle = "rgba(255,255,255," + (p.o * .35) + ")"; ctx.beginPath();
        ctx.ellipse(p.x, p.y, 70 * p.r, 20 * p.r, 0, 0, 7); ctx.fill(); p.x += p.s * .25 + wind / 60;
      } else {
        var night = phase === "night";
        ctx.fillStyle = night ? "rgba(255,246,200," + p.o + ")" : "rgba(255,255,255," + (p.o * .5) + ")";
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * .8, 0, 7); ctx.fill(); p.y -= p.s * .12;
      }
      if (p.y > H + 20) { p.y = -20; p.x = Math.random() * W; }
      if (p.y < -20) p.y = H + 10;
      if (p.x > W + 90) p.x = -90;
      if (p.x < -90) p.x = W + 90;
    }
    if (mode === "thunder" && tickN % 240 < 3) {
      ctx.fillStyle = "rgba(255,250,210,.14)"; ctx.fillRect(0, 0, W, H);
    }
  }
  function drawQuick() {
    if (!panel || !qcv || !qx) return;
    var W = qcv.width, H = qcv.height;
    if (!W || !H) return;
    var p = phaseNow(), hr = p.mins / 60;
    var night = phase === "night", dusk = phase === "dusk", dawn = phase === "dawn";
    var mon = new Date().getMonth() + 1;
    var season = mon >= 3 && mon <= 5 ? "#ec4899" : mon >= 6 && mon <= 8 ? "#f97316" : mon >= 9 && mon <= 11 ? "#dc2626" : "#38bdf8";
    var skies = mode === "rain" || mode === "thunder" ? ["#334155", "#64748b"] :
      mode === "snow" || mode === "fog" ? ["#475569", "#94a3b8"] :
      night ? ["#0b1226", "#1e2a4a"] : dusk ? ["#4c3a6b", "#b45309"] :
      dawn ? ["#7c5a7a", "#d97706"] : ["#155e8a", "#38bdf8"];
    var g = qx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, skies[0]); g.addColorStop(1, skies[1]);
    qx.globalAlpha = .55; qx.fillStyle = g; qx.fillRect(0, 0, W, H); qx.globalAlpha = 1;
    var prog = Math.min(1, Math.max(0, (p.mins - p.rise) / Math.max(1, p.set - p.rise)));
    var sx = night ? W * .84 : W * (.1 + prog * .8);
    var sy = night ? H * .12 : H * (.34 - Math.sin(prog * Math.PI) * .22);
    var glow = qx.createRadialGradient(sx, sy, 2, sx, sy, 90);
    glow.addColorStop(0, night ? "rgba(253,246,216,.7)" : "rgba(255,225,130,.8)");
    glow.addColorStop(1, "rgba(255,225,130,0)");
    qx.fillStyle = glow; qx.beginPath(); qx.arc(sx, sy, 90, 0, 7); qx.fill();
    qx.fillStyle = night ? "#fdf6d8" : "#ffd94d";
    qx.beginPath(); qx.arc(sx, sy, 20, 0, 7); qx.fill();
    if (night) {
      qx.fillStyle = skies[0]; qx.beginPath(); qx.arc(sx + 8, sy - 5, 17, 0, 7); qx.fill();
      for (var i = 0; i < 40; i++) {
        qx.fillStyle = "rgba(255,255,255," + (.25 + .6 * Math.abs(Math.sin(tickN / 30 + i))) + ")";
        qx.fillRect((i * 89) % W, (i * 47) % (H * .7), 2, 2);
      }
    }
    qx.fillStyle = season; qx.globalAlpha = .18; qx.fillRect(0, H - 6, W, 6); qx.globalAlpha = 1;
    if (mode === "rain" || mode === "thunder") {
      qx.strokeStyle = "rgba(220,238,255,.7)"; qx.lineWidth = 1.6;
      drops.forEach(function (d) {
        qx.beginPath(); qx.moveTo(d.x * W, d.y * H); qx.lineTo(d.x * W - 3, d.y * H + 13); qx.stroke();
        d.y += d.s * .004; if (d.y > 1.03) { d.y = -.03; d.x = Math.random(); }
      });
    }
    if (mode === "snow") {
      qx.fillStyle = "rgba(255,255,255,.85)";
      drops.forEach(function (d) {
        qx.beginPath(); qx.arc(d.x * W, d.y * H, 2.2, 0, 7); qx.fill();
        d.y += d.s * .0014; d.x += Math.sin(d.y * 30) * .0006;
        if (d.y > 1.03) { d.y = -.03; d.x = Math.random(); }
      });
    }
    void hr;
  }
  function drawFrame() { tickN++; drawMain(); drawQuick(); }
  var lastDraw = 0;
  function loop(ts) {
    requestAnimationFrame(loop);
    if (document.hidden || reduceMotion) return;
    if (ts - lastDraw < 33) return;   /* sekitar 30fps, hemat baterai */
    lastDraw = ts;
    drawFrame();
  }

  function readCache() {
    try {
      var w = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
      if (w && typeof w.code === "number" && w.at) return w;
    } catch (e) {}
    return null;
  }
  function fetchWeather() {
    if (inFlight) return inFlight;
    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 8000) : null;
    inFlight = fetch(WEATHER_URL, ctrl ? { signal: ctrl.signal } : undefined)
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (d) {
        if (!d || !d.current || typeof d.current.weather_code !== "number") throw new Error("cuaca kosong");
        weather = {
          code: d.current.weather_code,
          isDay: d.current.is_day,
          cloud: Number(d.current.cloud_cover) || 0,
          precip: Number(d.current.precipitation) || 0,
          wind: Number(d.current.wind_speed_10m) || 0,
          windDir: Number(d.current.wind_direction_10m) || 0,
          sunrise: d.daily && d.daily.sunrise && d.daily.sunrise[0],
          sunset: d.daily && d.daily.sunset && d.daily.sunset[0],
          at: Date.now()
        };
        lastFetchAt = weather.at;
        try { localStorage.setItem(CACHE_KEY, JSON.stringify(weather)); } catch (e) {}
        apply(); labelLive();
        if (window.__coldWmsPublishWidget) window.__coldWmsPublishWidget();
        return weather;
      })
      .catch(function () {
        var cached = readCache();
        if (cached) { weather = cached; apply(); }
        labelCache();
        if (window.__coldWmsPublishWidget) window.__coldWmsPublishWidget();
        return weather;
      })
      .then(function (w) { if (timer) clearTimeout(timer); inFlight = null; return w; });
    return inFlight;
  }

  var cached0 = readCache();
  if (cached0) { weather = cached0; }
  size(); apply();
  if (cached0) labelCache(); else setLabel("Cuaca: memuat…");
  fetchWeather();
  setInterval(fetchWeather, REFRESH_MS);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && Date.now() - lastFetchAt > STALE_MS) fetchWeather();
    if (!document.hidden) apply();
  });
  window.addEventListener("online", fetchWeather);
  window.addEventListener("resize", size);
  if (window.visualViewport) window.visualViewport.addEventListener("resize", size);
  var statusBtn = document.getElementById("weather-status");
  if (statusBtn) statusBtn.addEventListener("click", function () { setLabel("Cuaca: memperbarui…"); fetchWeather(); });
  window.ColdWmsWeather = {
    refresh: fetchWeather,
    getState: function () {
      return { weather: weather, mode: mode, phase: phase, lastFetchAt: lastFetchAt, refreshMs: REFRESH_MS };
    }
  };
  requestAnimationFrame(loop);
})();

(function () {
  function tick() {
    var el = document.getElementById("live-clock");
    if (!el) return;
    var d = new Date();
    el.textContent = String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }
  tick(); setInterval(tick, 10000);
})();
