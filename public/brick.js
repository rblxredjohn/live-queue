// Shared by the queue list and the banner: toy bricks with depth, springs, sparks, and one clock for everything that moves.
const params = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const el = (cls, text) => { const d = document.createElement('div'); d.className = cls; if (text !== undefined) d.textContent = text; return d; };
const n = (x) => Number(x).toLocaleString('en-GB');
if (params.has('solid')) document.body.classList.add('solid');

// ---------- colours ----------
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
// Every coin level has its own colour. The same colour marks that person in the list.
const BASE = ['#1b8f41', '#1c6fdb', '#7a41de', '#cf2a80', '#d4530a', '#0b8080', '#96432f', '#4248c4'];
let LEVELS = BASE;
const SKIN = {};
const light = (c) => { const [r, g, b] = rgb(c).map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const skin = (c) => [c, 1.05 / (light(c) + .05) >= 3 ? '#ffffff' : mix(c, '#0a1020', .88)]; // white or dark letters, whichever can be read
const FONT = { bungee: 'Bungee', rubik: 'Rubik', lilita: 'Lilita', titan: 'Titan', pixel: 'Pixel', russo: 'Russo', fredoka: 'Fredoka', cinzel: 'Cinzel', bangers: 'Bangers', oswald: 'Oswald' };
let LOOK = { motion: 'full', solid: 100, shape: 'brick', size: 100, seconds: 6 }, SHOW = {}, TEXT = {}, STEP = .45, TOP = .95;
let quiet = false; // true while the page redraws itself after a design change, so nothing drops in again
function useLook(s) {
  LOOK = s.settings.look; SHOW = s.settings.show; TEXT = s.settings.texts; const g = Sizes.gaps(s.settings); STEP = g.step; TOP = g.top;
  const st = document.documentElement.style; st.setProperty('--title-font', FONT[LOOK.titleFont]); st.setProperty('--title-weight', LOOK.titleFont === 'rubik' ? 900 : 400); st.setProperty('--list-font', FONT[LOOK.listFont]); st.setProperty('--k', LOOK.size / 100); document.body.dataset.shape = LOOK.shape;
  return Promise.all([document.fonts.load(`400 20px ${FONT[LOOK.titleFont]}`), ...[500, 600, 700, 800].map((w) => document.fonts.load(`${w} 20px ${FONT[LOOK.listFont]}`))]).catch(() => {});
}
function useColors(s) {
  const c = s.settings.colors; LEVELS = s.settings.tiers.map((t, i) => t.color || BASE[i % BASE.length]);
  Object.assign(SKIN, { wait: skin(c.wait), info: skin(c.sign), show: skin(c.title), front: skin(c.front), more: skin(mix(c.wait, '#000000', .28)) });
}
const skinOf = (level) => (level === 'front' ? SKIN.front : level >= 0 ? skin(LEVELS[level] ?? BASE[level % BASE.length]) : SKIN.wait);
const party = () => [SKIN.front[0], '#ffffff', ...LEVELS];
const studCache = {};
function studs(c) {
  if (studCache[c]) return studCache[c];
  const top = mix(c, '#ffffff', .3), side = mix(c, '#000000', .12), dark = mix(c, '#000000', .34), cap = mix(c, '#ffffff', .42), plate = mix(c, '#ffffff', .17);
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='40' height='20' viewBox='0 0 40 20' preserveAspectRatio='none'><defs><linearGradient id='g'><stop offset='0' stop-color='${top}'/><stop offset='.35' stop-color='${c}'/><stop offset='1' stop-color='${dark}'/></linearGradient></defs>`
    + `<path d='M0 10h40v10H0z' fill='${plate}'/><ellipse cx='21' cy='15.4' rx='12.6' ry='3.4' fill='${side}'/><path d='M8 5.4v9a12 3.2 0 0 0 24 0v-9z' fill='url(#g)'/><ellipse cx='20' cy='5.2' rx='12' ry='3.4' fill='${cap}'/></svg>`;
  return (studCache[c] = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
}

// ---------- one clock ----------
const clock = { t: 0, timers: [], steps: new Set(), paints: new Set() };
const after = (ms, fn) => { const j = { at: clock.t + ms, fn }; clock.timers.push(j); return j; };
const cancel = (j) => { const i = clock.timers.indexOf(j); if (i >= 0) clock.timers.splice(i, 1); };
function advance(ms) {
  const end = clock.t + ms;
  while (clock.t < end - 1e-6) {
    const d = Math.min(8, end - clock.t); clock.t += d;
    for (const j of clock.timers.filter((x) => x.at <= clock.t)) { cancel(j); j.fn(); }
    for (const f of [...clock.steps]) f(d / 1000);
  }
  for (const f of clock.paints) f();
}
function tween(ms, f, done, ease = (x) => x) {
  let t = 0; f(ease(0));
  const step = (d) => { t += d * 1000; const k = Math.min(1, t / ms); f(ease(k)); if (k === 1) { clock.steps.delete(step); done?.(); } };
  clock.steps.add(step);
}
const backOut = (x) => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2;
if (params.has('film')) window.film = advance; // lets the pages be filmed frame by frame
else { let last; const loop = (now) => { advance(Math.min(100, now - (last ?? now))); last = now; requestAnimationFrame(loop); }; requestAnimationFrame(loop); }

class Spring {
  constructor(v, k = 210, c = 21) { this.v = this.to = v; this.k = k; this.c = c; this.s = 0; }
  step(d) { this.s += ((this.to - this.v) * this.k - this.s * this.c) * d; this.v += this.s * d; }
}

// ---------- bricks (all sizes in rem) ----------
const bricks = new Set();
class Brick {
  constructor({ w, h, x = 0, y = 0, z = 1, skin: look = SKIN.info, cls = '' }) {
    this.el = el(`brick ${cls}`); this.studs = el('studs'); this.face = el('face'); this.el.append(this.studs, this.face);
    this.x = new Spring(x); this.y = new Spring(y); this.grow = new Spring(1, 320, 17); this.squash = new Spring(1, 420, 16); this.turn = new Spring(0, 160, 12);
    this.flip = 0; this.alpha = 1; this.z = z; this.shineAt = -1;
    this.size(w, h); this.paint(look); $('stage').append(this.el); bricks.add(this);
  }
  size(w, h) { this.w = w; this.h = h; this.el.style.width = `${w}rem`; this.el.style.height = `${h}rem`; }
  paint([c, ink]) {
    const gold = c === SKIN.front[0]; if (this.color === c && (gold && LOOK.motion === 'full') === !!this.shine) return; this.color = c; this.ink = ink;
    this.studs.style.backgroundImage = studs(c);
    const a = Math.round(LOOK.solid * 2.55).toString(16).padStart(2, '0'); this.studs.style.opacity = LOOK.solid / 100;
    this.face.style.backgroundImage = LOOK.shape === 'brick' ? `linear-gradient(180deg, ${mix(c, '#ffffff', .1)}${a}, ${c}${a} 34%, ${mix(c, '#000000', .09)}${a})` : `linear-gradient(${c}${a}, ${c}${a})`;
    this.face.style.color = ink; this.el.style.setProperty('--deep', mix(c, '#000000', .45));
    if (gold && !this.shine && LOOK.motion === 'full') { this.shine = el('shine'); this.shineFor = clock.t + 900; } if (!gold) { this.shine?.remove(); this.shine = null; }
    this.mountShine();
  }
  mountShine() { if (this.shine && this.shine.parentNode !== this.face) this.face.append(this.shine); }
  fill(...kids) { this.face.replaceChildren(...kids); this.mountShine(); }
  swap(change) { // turn the brick over and show something new on it
    if (LOOK.motion === 'off' || quiet) return change();
    if (this.turning) { this.queued = change; return; }
    this.turning = true;
    tween(170, (k) => { this.flip = 90 * k; }, () => { change(); tween(380, (k) => { this.flip = -90 * (1 - k); }, () => { this.turning = false; const q = this.queued; this.queued = null; if (q) this.swap(q); }, backOut); }, (x) => x * x);
  }
  drop(from, delay = 0) { if (LOOK.motion === 'off' || quiet) { this.y.v = this.y.to; after(delay, () => this.onLand?.()); return this; } this.y.v = from; this.held = true; this.alpha = 0; after(delay, () => { this.held = false; this.alpha = 1; this.falling = true; this.y.s = 8; }); return this; }
  hop(up = 7) { if (LOOK.motion !== 'full') return; this.y.s -= up; this.squash.s -= 2.2; }
  land() { this.squash.s -= 5; }
  tumble(delay = 0) {
    this.gone = true; if (LOOK.motion === 'off') return this.remove();
    if (LOOK.motion === 'calm') { tween(350, (k) => { this.alpha = 1 - k; }, () => this.remove()); return; }
    after(delay, () => { this.free = { vx: (Math.random() - .5) * 9, vy: -5 - Math.random() * 4, vr: (Math.random() - .5) * 260, r: 0 }; });
  }
  step(d) {
    if (this.free) { const f = this.free; f.vy += 62 * d; this.x.v += f.vx * d; this.y.v += f.vy * d; f.r += f.vr * d; if (this.y.v > 60) this.remove(); return; }
    if (this.held) return;
    if (LOOK.motion === 'off') { this.x.v = this.x.to; this.y.v = this.y.to; this.grow.v = this.squash.v = 1; this.turn.v = 0; return; }
    if (this.falling) { // falls, then snaps on
      this.y.s += 150 * d; this.y.v += this.y.s * d;
      if (this.y.v >= this.y.to) { this.y.v = this.y.to; this.y.s = 0; this.falling = false; this.land(); this.onLand?.(); }
    } else this.y.step(d);
    this.x.step(d); this.grow.step(d); this.squash.step(d); this.turn.step(d);
  }
  draw() {
    const g = this.grow.v, sq = Math.max(.6, Math.min(1.3, this.squash.v)), r = this.free ? this.free.r : this.turn.v;
    const t = `translate3d(${this.x.v.toFixed(3)}rem,${this.y.v.toFixed(3)}rem,0)${r ? ` rotate(${r.toFixed(2)}deg)` : ''}${this.flip ? ` perspective(34rem) rotateX(${this.flip.toFixed(1)}deg)` : ''} scale(${(g * (2 - sq) ** .5).toFixed(4)},${(g * sq).toFixed(4)})`;
    if (t !== this.last) this.el.style.transform = this.last = t;
    if (this.alpha !== this.lastA) this.el.style.opacity = this.lastA = this.alpha;
    if (this.z !== this.lastZ) this.el.style.zIndex = this.lastZ = this.z;
    if (this.shine) { const p = (clock.t - this.shineFor) / 900; if (p > 1) this.shineFor = clock.t + 3800; this.shine.style.transform = `translateX(${p > 0 ? -4 + p * (this.w + 6) : -6}rem) skewX(-18deg)`; }
  }
  remove() { bricks.delete(this); this.el.remove(); }
}
clock.steps.add((d) => { for (const b of [...bricks]) b.step(d); });
clock.paints.add(() => { for (const b of bricks) b.draw(); });

// ---------- sparks: tiny bricks that fly when someone skips ----------
const sparks = []; const cv = $('sparks'), cx = cv.getContext('2d');
const fitCanvas = () => { cv.width = innerWidth; cv.height = innerHeight; }; fitCanvas(); addEventListener('resize', fitCanvas);
const REM = () => parseFloat(getComputedStyle(document.documentElement).fontSize);
function burst(xRem, yRem, colors, count, power = 1) {
  if (!SHOW.confetti || LOOK.motion !== 'full' || quiet) return;
  const u = REM();
  for (let i = 0; i < count; i++) {
    const a = -Math.PI / 2 + (Math.random() - .5) * 2.6, v = (9 + Math.random() * 15) * power * u;
    sparks.push({ x: xRem * u + (Math.random() - .5) * 3 * u, y: yRem * u, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6, vr: (Math.random() - .5) * 12, s: (.28 + Math.random() * .34) * u, c: colors[i % colors.length], life: 1.1 + Math.random() * .7 });
  }
}
clock.steps.add((d) => { const g = 38 * REM(); for (let i = sparks.length - 1; i >= 0; i--) { const p = sparks[i]; p.life -= d; p.vy += g * d; p.x += p.vx * d; p.y += p.vy * d; p.r += p.vr * d; if (p.life <= 0) sparks.splice(i, 1); } });
let dirty = false;
clock.paints.add(() => {
  if (!sparks.length && !dirty) return;
  cx.clearRect(0, 0, cv.width, cv.height); dirty = sparks.length > 0;
  for (const p of sparks) {
    cx.save(); cx.globalAlpha = Math.min(1, p.life * 3); cx.translate(p.x, p.y); cx.rotate(p.r);
    cx.fillStyle = p.c; cx.fillRect(-p.s, -p.s * .6, p.s * 2, p.s * 1.2);
    cx.fillStyle = mix(p.c, '#ffffff', .4); cx.fillRect(-p.s * .7, -p.s * .95, p.s * .5, p.s * .4); cx.fillRect(p.s * .2, -p.s * .95, p.s * .5, p.s * .4); cx.fillRect(-p.s, -p.s * .6, p.s * 2, p.s * .28);
    cx.restore();
  }
});

// ---------- text ----------
function fit(node, size, max) { // largest size up to `size` rem that fits in `max` rem
  node.style.fontSize = `${size}rem`; const w = node.scrollWidth / REM();
  if (w > max) node.style.fontSize = `${(size * max / w * .985).toFixed(3)}rem`;
  return node;
}
const joinWord = (s) => (s.settings.entryType === 'game' ? 'game name' : 'Roblox name');
const levels = (s) => [...s.settings.tiers.map((t, i) => ({ ...t, level: i })), { coins: s.settings.frontCoins, level: 'front' }];
const spots = (x) => `${n(x)} ${x === 1 ? TEXT.spot : TEXT.spots}`;
// Fills {join}, {game}, {spots} and the others into your words.
const say = (key, v = {}) => String(key in TEXT ? TEXT[key] : key).replace(/\{(\w+)\}/g, (all, k) => ({ join: S.settings.command, game: joinWord(S), ...v }[k] ?? all));

// Sample people for the preview in the app, used only when nobody is waiting.
const SAMPLE = [['Mia', 'Sky Island Tycoon', 0], ['Leo', 'Escape the Lava', 1000], ['Zara', 'Pet Village', 99], ['Bone', '', 0], ['Kai', 'Speed Run Legends', 10], ['Ana', 'Build a Boat Race', 0], ['Tom', 'Dungeon Quest', 0], ['Ivy', 'Cafe Story', 0], ['Max', 'Robot Arena', 0], ['Eli', 'Ocean Trip', 0], ['Noa', 'Farm Life', 0], ['Sam', 'City Cops', 0], ['Joy', 'Magic School', 0], ['Rex', 'Dino Park', 0]];
function listen(onState, onSkip, wipe) {
  let version, look, showDone = false, real = null; const preview = params.has('preview');
  if (preview) document.body.classList.add('preview');
  const go = async (s) => {
    if (version !== undefined && s.version !== version) return location.reload();
    version = s.version; real = s;
    if (preview) {
      const t = s.settings.tiers, level = (c) => (c >= s.settings.frontCoins ? 'front' : t.reduce((at, x, i) => (c >= x.coins ? i : at), -1));
      if (!s.queue.length && !s.current) { const [now, ...rest] = SAMPLE.map(([nickname, roblox, c], i) => { const coins = c === 1000 ? s.settings.frontCoins : c === 99 ? t[Math.floor(t.length / 2)].coins : c ? t[0].coins : 0; return { id: `s${i}`, nickname, roblox, coins, level: level(coins) }; }); s = { ...s, status: 'open', current: now, queue: rest }; }
      s = { ...s, status: showDone ? 'done' : s.status === 'done' ? 'open' : s.status };
    }
    const x = s.settings, sign = JSON.stringify([x.look, x.show, x.texts, x.extra, x.colors, x.command, x.entryType, x.logo]);
    if (sign !== look) { const first = look === undefined; look = sign; await useLook(s); await document.fonts.ready; useColors(s); if (!first) { wipe(); quiet = true; onState(s); after(60, () => { quiet = false; }); return; } }
    useColors(s); onState(s);
  };
  let line = Promise.resolve(); const state = (s) => (line = line.then(() => go(s)).catch((e) => console.error(e))), skip = (m) => { line = line.then(() => onSkip(m)); };
  if (params.has('film')) { window.setState = state; window.sendSkip = skip; return; }
  if (preview) addEventListener('message', (e) => { // buttons under the preview
    if (e.origin !== location.origin || !real) return;
    if (e.data === 'done' || e.data === 'open') { showDone = e.data === 'done'; state(real); }
    if (e.data === 'skip' || e.data === 'front') { const front = e.data === 'front', x = real.settings, i = Math.min(2, x.tiers.length - 1); skip({ id: 'preview', name: 'Zara', spots: front ? 12 : x.tiers[i].spots, to: front ? 1 : 3, front, coins: front ? x.frontCoins : x.tiers[i].coins, level: front ? 'front' : i }); }
  });
  const es = new EventSource('/events');
  es.addEventListener('state', (e) => state(JSON.parse(e.data)));
  es.addEventListener('skip', (e) => skip(JSON.parse(e.data)));
}
