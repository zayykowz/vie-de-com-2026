const stage = document.getElementById('stage');
const screens = [...document.querySelectorAll('.screen')];
const bars = document.getElementById('bars');
const label = document.getElementById('label');
const themeMeta = document.querySelector('meta[name=theme-color]');
const INK = '#15131A', PAPER = '#FFF8EC';
let cur = -1;

bars.innerHTML = screens.map(() => '<i></i>').join('');

/* ---------- navigation ---------- */
function go(i) {
  i = Math.max(0, Math.min(screens.length - 1, i));
  if (i === cur) return;
  cur = i;
  const s = screens[i];
  screens.forEach(x => x.classList.remove('active'));
  void s.offsetWidth; // relance les animations CSS à chaque arrivée
  s.classList.add('active');
  [...bars.children].forEach((b, k) => { b.className = k < i ? 'done' : k === i ? 'on' : ''; });
  label.textContent = s.dataset.label || '';
  stage.style.setProperty('--bg', s.dataset.bg);
  stage.style.setProperty('--fg', s.dataset.fg === 'paper' ? PAPER : INK);
  document.body.style.setProperty('--page', s.dataset.page);
  themeMeta.content = s.dataset.bg;
  s.querySelectorAll('[data-count]').forEach(countUp);
  if (s.classList.contains('s-recap')) drawRecap();
  history.replaceState(null, '', '#' + i);
  syncMusic();
}
let started = false;
const next = () => { started = true; go(cur + 1); }, prev = () => { started = true; go(cur - 1); };

let swiped = false;
stage.addEventListener('click', e => {
  if (swiped || e.target.closest('.no-nav, button, a')) return;
  const r = stage.getBoundingClientRect();
  (e.clientX - r.left < r.width * 0.3) ? prev() : next();
});
let tx = 0, ty = 0, tStart = null;
stage.addEventListener('touchstart', e => { const t = e.touches[0]; tx = t.clientX; ty = t.clientY; tStart = e.target; }, { passive: true });
stage.addEventListener('touchend', e => {
  if (!tStart || tStart.closest('.no-nav')) return;
  const t = e.changedTouches[0], dx = t.clientX - tx, dy = t.clientY - ty;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
    swiped = true; setTimeout(() => swiped = false, 400);
    dx < 0 ? next() : prev();
  }
});
addEventListener('keydown', e => {
  if (['ArrowRight', 'ArrowDown', ' ', 'PageDown'].includes(e.key)) { e.preventDefault(); next(); }
  if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); prev(); }
});
let wheelLock = 0;
addEventListener('wheel', e => {
  if (e.target.closest && e.target.closest('.no-nav')) return;
  const now = Date.now();
  if (now < wheelLock || Math.abs(e.deltaY) < 25) return;
  wheelLock = now + 800;
  e.deltaY > 0 ? next() : prev();
}, { passive: true });

/* ---------- compteurs ---------- */
function countUp(el) {
  const n = +el.dataset.count, t0 = performance.now(), dur = n > 100 ? 1800 : 900;
  const fmt = v => v.toLocaleString('fr-FR');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = fmt(n); return; }
  (function tick(t) {
    const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    el.textContent = fmt(Math.round(n * e));
    if (k < 1 && el.closest('.screen').classList.contains('active')) requestAnimationFrame(tick);
    else el.textContent = fmt(n);
  })(t0);
}

/* ---------- grille Lightroom ---------- */
// 15 photos différentes, ordre mélangé pour ne pas regrouper les favorites
const grid = [7, 12, 2, 14, 5, 9, 1, 13, 4, 11, 8, 15, 3, 10, 6];
document.getElementById('lrGrid').innerHTML = grid.map((n, i) =>
  `<img src="img/grille/g${String(n).padStart(2, '0')}.jpg" style="--i:${i}" alt="">`).join('');

/* ---------- carrousel ---------- */
const car = document.getElementById('carousel'), dots = document.getElementById('dots');
const figs = [...car.children];
dots.innerHTML = figs.map(() => '<i></i>').join('');
const carIndex = () => Math.round(car.scrollLeft / (figs[1].offsetLeft - figs[0].offsetLeft));
const syncDots = () => [...dots.children].forEach((d, k) => d.classList.toggle('on', k === carIndex()));
car.addEventListener('scroll', syncDots, { passive: true }); syncDots();
car.addEventListener('click', () => { // au clic : photo suivante, puis écran suivant
  const i = carIndex();
  i < figs.length - 1 ? figs[i + 1].scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' }) : next();
});

/* ---------- lecteur Spotify ---------- */
const player = document.getElementById('player');
document.getElementById('tracks').addEventListener('click', e => {
  const b = e.target.closest('button[data-id]'); if (!b) return;
  document.querySelectorAll('#tracks .playing').forEach(x => x.classList.remove('playing'));
  b.classList.add('playing');
  const uri = `spotify:track:${b.dataset.id}`;
  if (spCtl) { spCtl.loadUri(uri); spCtl.play(); return; }
  if (spApi) { // premier clic : on crée le lecteur, il se lance dès qu'il est prêt
    const el = document.createElement('div'); player.replaceChildren(el);
    spApi.createController(el, { uri, width: '100%', height: 80, theme: 'dark' }, c => {
      spCtl = c; c.addListener('ready', () => c.play());
    });
    return;
  }
  // API Spotify indisponible : ancien lecteur (2e clic nécessaire)
  player.innerHTML = `<iframe title="Lecteur Spotify : ${b.textContent.trim()}" src="https://open.spotify.com/embed/track/${b.dataset.id}?utm_source=generator&theme=0" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>`;
});
// API iFrame Spotify : permet de lancer la lecture au clic sur un titre
let spApi = null, spCtl = null;
window.onSpotifyIframeApiReady = api => { spApi = api; };
document.head.appendChild(Object.assign(document.createElement('script'), { src: 'https://open.spotify.com/embed/iframe-api/v1', async: true }));

/* ---------- carte récap (canvas → image téléchargeable) ---------- */
let recapURL = null;
async function drawRecap() {
  if (recapURL) return;
  try { await Promise.all(['800 100px "Bricolage Grotesque"', '400 30px "JetBrains Mono"', '700 30px "JetBrains Mono"'].map(f => document.fonts.load(f))); } catch (e) {}
  const W = 1080, H = 1920, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const D = '"Bricolage Grotesque", system-ui, sans-serif', M = '"JetBrains Mono", monospace';
  x.fillStyle = '#FFD83D'; x.fillRect(0, 0, W, H);
  x.fillStyle = INK; let fs = 190; do { x.font = `800 ${fs}px ${D}`; fs -= 4; } while (x.measureText("VIE DE COM'").width > W - 140);
  x.fillText("VIE DE COM'", 70, 270);
  x.font = `700 34px ${M}`; x.fillText('ÉDITION 2026 · ANGELO · LYON 2', 76, 340);
  const bands = [
    ['#5B5BFF', PAPER, '🎓 ÉTUDIANT', '≈330 h', 'de cours · 6 projets de groupe · 9 outils'],
    ['#FF4D2E', INK, '📸 PHOTOGRAPHE', '5 342', 'photos · 42 matchs · 466 867 vues'],
    ['#1FD18B', INK, '💼 COMMUNICANT', '37 j', 'en entreprise · 10 visuels · ≈400 Tasty Crousty'],
    ['#FF9ECF', INK, '🎉 VIE ÉTUDIANTE', '~2 mois', 'de blocus · 9 sons pour tenir'],
  ];
  bands.forEach(([bg, fg, k, big, sub], i) => {
    const y = 400 + i * 340;
    x.fillStyle = bg; x.fillRect(0, y, W, 340);
    x.fillStyle = INK; x.fillRect(0, y, W, 6);
    x.fillStyle = fg; x.font = `700 30px ${M}`; x.fillText(k, 76, y + 70);
    x.font = `800 150px ${D}`; x.fillText(big, 70, y + 220);
    x.font = `400 34px ${M}`; x.fillText(sub, 76, y + 290);
  });
  x.fillStyle = INK; x.fillRect(0, 1760, W, 160);
  x.fillStyle = PAPER; x.font = `700 28px ${M}`; x.fillText('FORMES ET FORMATS DU WEB · M2 GECI', 76, 1850);
  // repères de recadrage, signature du projet
  x.strokeStyle = INK; x.lineWidth = 8;
  [[40, 40, 1, 1], [W - 40, 40, -1, 1]].forEach(([a, b, sx, sy]) => { x.beginPath(); x.moveTo(a, b + 60 * sy); x.lineTo(a, b); x.lineTo(a + 60 * sx, b); x.stroke(); });
  recapURL = c.toDataURL('image/png');
  document.getElementById('recapImg').src = recapURL;
}
document.getElementById('dl').addEventListener('click', async () => {
  await drawRecap();
  const a = document.createElement('a'); a.href = recapURL; a.download = 'vie-de-com-2026-angelo.png'; a.click();
});
document.getElementById('replay').addEventListener('click', () => go(0));

/* ---------- instrus de fond, une par casquette ----------
   1) MP3 du dossier audio/ : fondus entre casquettes
   2) si absents : lecteur YouTube invisible (avec pubs) */
const BG = { cours: 'wdxej79X-58', photo: 'yB8Pd1TnEO8', alt: 'YvZVaPnH3vQ', vie: '_kLYgCGToio' };
const VOL = 0.35, SKIP = { cours: 2.5 }; // Good Morning démarre à 2,5 s
const soundBtn = document.getElementById('sound');
let soundOn = true, useLocal = null, yt = null, ytReady = false, curCap = null;

const local = {};
for (const cap in BG) { const a = new Audio(`audio/${cap}.mp3`); a.loop = true; a.preload = 'auto'; a.volume = 0; local[cap] = a;
  if (SKIP[cap]) a.addEventListener('loadedmetadata', () => { a.currentTime = SKIP[cap]; }, { once: true }); }
local.cours.addEventListener('loadedmetadata', () => { useLocal = true; autoStart(); }, { once: true });

// 1) on tente de lancer le son dès l'ouverture (souvent bloqué par le navigateur)
function autoStart() {
  if (started || cur < 0) return syncMusic();
  local[screens[cur].dataset.cap].play().then(() => { started = true; syncMusic(); }).catch(() => syncMusic());
}
// 2) sinon : au tout premier contact avec la page, même sans changer d'écran
const firstTouch = e => {
  if (e.target.closest && e.target.closest('#sound')) return; // le bouton son gère lui-même
  ['pointerdown', 'keydown', 'touchstart'].forEach(ev => removeEventListener(ev, firstTouch, true));
  if (!started) { started = true; syncMusic(); }
};
['pointerdown', 'keydown', 'touchstart'].forEach(ev => addEventListener(ev, firstTouch, true));
local.cours.addEventListener('error', () => { useLocal = false; loadYouTube(); }, { once: true });

// iPhone/iPad ignorent audio.volume (toujours 1) : le fondu n'aboutirait jamais et la piste ne serait jamais mise en pause
const canVol = (() => { const t = new Audio(); t.volume = 0.5; return t.volume === 0.5; })();
function fade(a, to, done) {
  clearInterval(a._f); clearTimeout(a._t);
  if (done) a._t = setTimeout(done, 900); // filet de sécurité : l'instru qui doit s'arrêter est coupée quoi qu'il arrive
  if (!canVol) { if (to === 0 && done) done(); return; } // pas de fondu : pause directe
  a._f = setInterval(() => {
    const v = a.volume + Math.sign(to - a.volume) * 0.03;
    if (Math.abs(to - a.volume) <= 0.03) { a.volume = to; clearInterval(a._f); done && done(); } else a.volume = Math.min(1, Math.max(0, v));
  }, 30);
}

function loadYouTube() {
  window.onYouTubeIframeAPIReady = () => {
    yt = new YT.Player('yt', {
      width: 200, height: 113,
      playerVars: { controls: 0, playsinline: 1, disablekb: 1, rel: 0 },
      events: {
        onReady: () => { ytReady = true; yt.setVolume(VOL * 100); syncMusic(); },
        onStateChange: e => { if (e.data === YT.PlayerState.ENDED) { yt.seekTo(0); yt.playVideo(); } },
      },
    });
  };
  const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s);
}

function syncMusic() {
  soundBtn.setAttribute('aria-pressed', soundOn);
  soundBtn.setAttribute('aria-label', soundOn ? 'Couper le son' : 'Remettre le son');
  soundBtn.classList.toggle('wait', soundOn && !(useLocal || ytReady));
  if (!started || cur < 0) return;
  const cap = screens[cur].dataset.cap;
  if (useLocal) {
    for (const k in local) {
      const a = local[k];
      if (soundOn && k === cap) { if (a.paused) a.play().catch(() => {}); fade(a, VOL); }
      else if (!a.paused) fade(a, 0, () => a.pause());
    }
  } else if (ytReady) {
    if (!soundOn) { yt.pauseVideo(); return; }
    if (cap !== curCap) { curCap = cap; yt.loadVideoById({ videoId: BG[cap], startSeconds: SKIP[cap] || 0 }); } else yt.playVideo();
  }
}
soundBtn.addEventListener('click', () => { // 1er clic = lancer le son, ensuite = couper/remettre
  if (!started) { started = true; soundOn = true; } else soundOn = !soundOn;
  syncMusic();
});
// la bande-son Spotify prend le relais : on coupe l'instru
document.getElementById('tracks').addEventListener('click', e => {
  if (e.target.closest('button[data-id]') && soundOn) { soundOn = false; syncMusic(); }
});

/* ---------- départ ---------- */
go(Math.min(+location.hash.slice(1) || 0, screens.length - 1));
