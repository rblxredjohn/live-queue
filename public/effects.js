// Everything that is decoration: what falls down, snow and lights on the bricks, what flies when someone skips,
// and the big moment when someone skips the whole queue. All of it can be switched off in the Design tab.
const cv = $('sparks'), cx = cv.getContext('2d'), bv = document.createElement('canvas'), bx = bv.getContext('2d'); bv.id = 'behind'; document.body.prepend(bv);
const fitCanvas = () => { for (const c of [cv, bv]) { c.width = innerWidth; c.height = innerHeight; } falling.length = 0; }; addEventListener('resize', () => fitCanvas());
const rand = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2;

// ---------- the little pictures ----------
// Each one is drawn around 0,0 and reaches about `s` in every direction.
const DRAW = {
  bricks(g, s, c) {
    g.fillStyle = c; g.fillRect(-s, -s * .6, s * 2, s * 1.2);
    g.fillStyle = mix(c, '#ffffff', .4); g.fillRect(-s * .7, -s * .95, s * .5, s * .4); g.fillRect(s * .2, -s * .95, s * .5, s * .4); g.fillRect(-s, -s * .6, s * 2, s * .28);
  },
  snow(g, s, c) { const r = g.createRadialGradient(0, 0, s * .35, 0, 0, s); r.addColorStop(0, c); r.addColorStop(.6, `${c}e0`); r.addColorStop(1, `${c}00`); g.fillStyle = r; g.beginPath(); g.arc(0, 0, s, 0, TAU); g.fill(); },
  flakes(g, s, c) {
    const arms = (w) => { g.lineWidth = w; g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * TAU / 6, x = Math.cos(a), y = Math.sin(a); g.moveTo(0, 0); g.lineTo(x * s * .92, y * s * .92); for (const [at, len] of [[.45, .3], [.7, .22]]) for (const t of [-1, 1]) { g.moveTo(x * s * at, y * s * at); g.lineTo(x * s * at + Math.cos(a + t * .95) * s * len, y * s * at + Math.sin(a + t * .95) * s * len); } } g.stroke(); };
    g.lineCap = 'round'; g.strokeStyle = mix(c, '#2f6aa8', .55) + '66'; arms(s * .27); g.strokeStyle = c; arms(s * .15); // the thin blue edge keeps it visible on white
  },
  stars(g, s, c) {
    const path = (r) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * TAU / 10, k = i % 2 ? r * .46 : r; g.lineTo(Math.cos(a) * k, Math.sin(a) * k); } g.closePath(); };
    g.lineJoin = 'round'; path(s * .9); g.fillStyle = c; g.strokeStyle = mix(c, '#000000', .3); g.lineWidth = s * .16; g.stroke(); g.fill();
    g.fillStyle = mix(c, '#ffffff', .5); g.beginPath(); g.moveTo(0, 0); for (const i of [8, 9, 0]) { const a = -Math.PI / 2 + i * TAU / 10, k = i % 2 ? s * .41 : s * .9; g.lineTo(Math.cos(a) * k, Math.sin(a) * k); } g.fill();
  },
  candy(g, s, c) {
    const hook = () => { g.beginPath(); g.moveTo(-s * .28, s * .8); g.lineTo(-s * .28, -s * .3); g.arc(s * .1, -s * .3, s * .38, Math.PI, 0); g.lineTo(s * .48, -s * .12); };
    g.lineCap = 'round'; hook(); g.strokeStyle = mix(c, '#000000', .45); g.lineWidth = s * .46; g.stroke(); hook(); g.strokeStyle = '#ffffff'; g.lineWidth = s * .34; g.stroke();
    g.lineCap = 'butt'; g.setLineDash([s * .2, s * .22]); hook(); g.strokeStyle = c; g.lineWidth = s * .34; g.stroke(); g.setLineDash([]);
  },
  gifts(g, s, c) {
    const bow = light(c) > .35 ? SKIN.show[0] : SKIN.front[0], w = s * .82;
    g.fillStyle = mix(c, '#000000', .14); g.fillRect(-w, -s * .28, w * 2, s * 1.12); g.fillStyle = c; g.fillRect(-w, -s * .28, w * 2, s * .98);
    g.fillStyle = mix(c, '#ffffff', .22); g.fillRect(-w * 1.12, -s * .5, w * 2.24, s * .36); g.fillStyle = bow; g.fillRect(-s * .15, -s * .5, s * .3, s * 1.34);
    g.strokeStyle = bow; g.lineWidth = s * .15; for (const t of [-1, 1]) { g.beginPath(); g.ellipse(t * s * .28, -s * .7, s * .25, s * .15, t * .5, 0, TAU); g.stroke(); }
  },
};
const pictures = new Map();
function picture(kind, s, c) { // drawn once, then reused
  const k = `${kind} ${s = Math.max(2, Math.round(s))} ${c} ${SKIN.front[0]} ${SKIN.show[0]}`; let p = pictures.get(k);
  if (!p) { if (pictures.size > 400) pictures.clear(); p = document.createElement('canvas'); p.width = p.height = Math.ceil(s * 2.5) + 4; const g = p.getContext('2d'); g.translate(p.width / 2, p.height / 2); DRAW[kind](g, s, c); pictures.set(k, p); }
  return p;
}
const stamp = (g, p, x, y, r = 0, a = 1) => { g.globalAlpha = a; if (r) { g.save(); g.translate(x, y); g.rotate(r); g.drawImage(p, -p.width / 2, -p.height / 2); g.restore(); } else g.drawImage(p, x - p.width / 2, y - p.height / 2); g.globalAlpha = 1; };
const icy = () => mix(SNOW, '#8fcdfb', .5);
const tints = (kind, colors) => ({ flakes: [SNOW, SNOW, icy()], snow: [SNOW], stars: [SKIN.front[0], mix(SKIN.front[0], '#ffffff', .45)], candy: [SKIN.show[0]] }[kind] ?? colors);
const presents = () => [SKIN.show[0], ...LEVELS];

// LIVE Studio can open a page before it has a size. Nothing is drawn until it has one.
const ready = () => cv.width > 0 && cv.height > 0 && REM() > 0;

// ---------- what falls down ----------
const falling = [];
function newFlake(anywhere) {
  const kind = FX.fall, u = REM(), near = rand(.35, 1), [a, b] = { snow: [.1, .3], flakes: [.3, .62], stars: [.26, .46], candy: [.42, .7] }[kind], list = tints(kind, presents());
  return { kind, front: Math.random() < .42, s: (a + (b - a) * near * near) * u, c: list[Math.floor(Math.random() * list.length)], x: rand(0, cv.width), y: anywhere ? rand(0, cv.height) : -.7 * u, v: (1.1 + 2.3 * near) * u, sway: rand(.15, .75) * u, w: rand(.5, 1.3), p: rand(0, TAU), r: rand(0, TAU), vr: kind === 'snow' ? 0 : rand(-1, 1) };
}
function moveFalling(d) {
  if (!ready()) return;
  const on = FX.fall !== 'off' && LOOK.motion !== 'off', u = REM(), slow = LOOK.motion === 'calm' ? .55 : 1;
  const want = on ? Math.round(cv.width * cv.height / (u * u) * FX.amount / 100 * ({ snow: .24, flakes: .15 }[FX.fall] ?? .085)) : 0;
  if (falling.length > want) falling.length = want;
  while (falling.length < want) falling.push(newFlake(true));
  for (let i = 0; i < falling.length; i++) { const f = falling[i]; f.y += f.v * slow * d; f.p += f.w * slow * d * 2; f.r += f.vr * slow * d; if (f.y > cv.height + u * .5) falling[i] = newFlake(false); }
}
function drawFalling() {
  const u = REM(), edge = (v, max) => Math.max(0, Math.min(1, v / (1.1 * u), (max - v) / (1.3 * u))); // fades out before the edge, so nothing is cut off on stream
  for (const f of falling) { const x = f.x + Math.sin(f.p) * f.sway, a = edge(f.y, cv.height) * Math.min(1, edge(x, cv.width) * 2); if (a > 0) stamp(f.front ? cx : bx, picture(f.kind, f.s, f.c), x, f.y, f.r, a * (f.front ? .92 : 1)); }
}

// ---------- snow on the bricks ----------
const snowy = () => FX.trim === 'snow' || FX.trim === 'both';
function dress(b) {
  if (!snowy()) { b.cap?.remove(); b.cap = null; return; }
  if (b.capW === b.w && b.cap) return; b.cap?.remove(); b.capW = b.w;
  const toy = LOOK.shape === 'brick', kind = b.cls === 'mid two' ? 'two' : b.cls, count = Math.max(1, Math.round(b.w / 1.75)), p = b.w / count, top = toy ? (['how', 'done', 'two'].includes(kind) ? -.8 : -.94) : -.34, dip = toy ? -.44 : -.18;
  const drip = { cell: .01, more: .03, row: .2, now: .1, two: .06, how: .12 }[kind] ?? .3; // short where words sit close to the edge
  const low = kind === 'cell' ? -.03 : .06, all = !['row', 'cell', 'more'].includes(kind), runs = [];
  if (all) runs.push([0, count]); else if (count < 4) runs.push(Math.random() < .5 ? [0, 1] : [count - 1, count]); else { const l = Math.floor(rand(1, count * .34 + 1)), r = Math.floor(rand(1, count * .42 + 1)); runs.push([0, l], [count - r, count]); }
  let d = '';
  for (const [a, z] of runs) {
    const x0 = a ? a * p : -.12, x1 = z < count ? z * p : b.w + .12, end = (v, edge) => (edge ? dip * .5 : .05);
    d += `M${x0} ${low} L${x0} ${end(0, !a)}`;
    for (let i = a; i < z; i++) { // up over each stud and down again
      const c = (i + .5) * p, h = top * rand(.9, 1.06), w = p * rand(.4, .47), last = i === z - 1, down = last ? end(0, z === count) : dip;
      d += `C${c - w} ${dip} ${c - w} ${h} ${c - w * .35} ${h}Q${c} ${h - .07} ${c + w * .35} ${h}C${c + w} ${h} ${c + w} ${dip} ${last ? x1 : (i + 1) * p} ${down}`;
    }
    d += `L${x1} ${low}`;
    for (let x = x1; x > x0 + .05;) { const w = Math.min(x - x0, rand(.45, 1.15)), deep = x - w < x0 + .05 ? drip * .4 : drip * rand(.15, 1); d += `C${(x - w * .12).toFixed(2)} ${(low + deep * 1.3).toFixed(2)} ${(x - w * .88).toFixed(2)} ${(low + deep * 1.3).toFixed(2)} ${(x - w).toFixed(2)} ${low}`; x -= w; }
    d += 'Z';
  }
  const box = el('cap'); box.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-.2 -1.2 ${b.w + .4} 1.9"><path d="${d}" transform="translate(0 .07)"/><path d="${d}"/></svg>`;
  const [shade, snow] = box.querySelectorAll('path'); shade.setAttribute('fill', mix(SNOW, '#3f6f9f', .45)); snow.setAttribute('fill', SNOW);
  box.style.width = `${b.w + .4}rem`; b.cap = box; b.el.append(box);
}

// ---------- the string of lights ----------
let bulbs = null;
function hangLights() {
  const u = REM(), w = Math.min(cv.width / u, location.pathname === '/banner' ? 27 : 17), n2 = Math.max(2, Math.round(w / 4.4)), step = (w - .5) / n2, line = []; bulbs = { key: `${u} ${cv.width}`, line, list: [] };
  for (let i = 0; i < n2; i++) line.push([.25 + i * step, .25 + (i + 1) * step]);
  const each = Math.max(3, Math.round(step / 1.15));
  for (const [a, b] of line) for (let i = 0; i < each; i++) { const k = (i + .5) / each; bulbs.list.push({ x: a + (b - a) * k, y: .16 + 4 * .5 * k * (1 - k), w: rand(1.6, 3.4), p: rand(0, TAU) }); }
}
function glow(i, b, t) {
  if (LOOK.motion === 'off' || FX.lights === 'steady') return 1;
  if (FX.lights === 'chase') { const k = ((i - t / 260) % 3 + 3) % 3; return k < 1 ? 1 : k > 2 ? k - 2 : .12; }
  if (FX.lights === 'blink') return (Math.floor(t / 750) + i) % 2 ? 1 : .1;
  return .12 + .88 * (.5 + .5 * Math.sin(t / 1000 * b.w + b.p)) ** 1.6;
}
function drawLights() {
  const u = REM(); if (!bulbs || bulbs.key !== `${u} ${cv.width}`) hangLights();
  const colors = [SKIN.show[0], SKIN.front[0], ...LEVELS.slice(0, 3)];
  for (const [w, c] of [[.13, '#0d2b1c'], [.07, '#2f6b48']]) { cx.strokeStyle = c; cx.lineWidth = w * u; cx.lineCap = 'round'; cx.beginPath(); for (const [a, b] of bulbs.line) { cx.moveTo(a * u, .16 * u); cx.quadraticCurveTo((a + b) / 2 * u, 1.16 * u, b * u, .16 * u); } cx.stroke(); }
  bulbs.list.forEach((b, i) => {
    const c = colors[i % colors.length], g = glow(i, b, clock.t), x = b.x * u, y = b.y * u;
    if (g > .2) stamp(cx, halo(c, u), x, y + .42 * u, 0, Math.min(1, g) * .8);
    cx.fillStyle = '#17402b'; cx.fillRect(x - .11 * u, y - .02 * u, .22 * u, .22 * u);
    cx.fillStyle = mix(mix(c, '#000000', .5), mix(c, '#ffffff', .3), g); cx.beginPath(); cx.ellipse(x, y + .45 * u, .21 * u, .31 * u, 0, 0, TAU); cx.fill();
    cx.fillStyle = `rgba(255,255,255,${.25 + .6 * g})`; cx.beginPath(); cx.ellipse(x - .06 * u, y + .36 * u, .06 * u, .1 * u, .3, 0, TAU); cx.fill();
  });
}
function halo(c, u) { const k = `halo ${c} ${Math.round(u)}`; let p = pictures.get(k); if (!p) { p = document.createElement('canvas'); p.width = p.height = Math.max(1, Math.ceil(u * 1.9)); const g = p.getContext('2d'), m = p.width / 2, r = g.createRadialGradient(m, m, 0, m, m, m), b = mix(c, '#ffffff', .25); r.addColorStop(0, `${b}cc`); r.addColorStop(.4, `${b}55`); r.addColorStop(1, `${b}00`); g.fillStyle = r; g.fillRect(0, 0, p.width, p.width); pictures.set(k, p); } return p; }

// ---------- what flies when someone skips ----------
const sparks = [];
const spark = (kind, x, y, vx, vy, o = {}) => { const u = REM(), list = tints(kind, o.colors ?? presents()); sparks.push({ kind, x: x * u, y: y * u, vx: vx * u, vy: vy * u, r: rand(0, 6), vr: rand(-6, 6), s: rand(.28, .62) * u, c: list[Math.floor(Math.random() * list.length)], life: rand(1.1, 1.8), g: 1, ...o, ...(o.size ? { s: o.size * u } : {}) }); };
function burst(xRem, yRem, colors, count, power = 1) {
  if (!SHOW.confetti || LOOK.motion !== 'full' || quiet) return;
  const kind = FX.burst, big = kind === 'bricks' ? 1 : 1.2;
  for (let i = 0; i < count; i++) {
    const a = -Math.PI / 2 + rand(-1.3, 1.3), v = rand(9, 24) * power;
    spark(kind, xRem + rand(-1.5, 1.5), yRem, Math.cos(a) * v, Math.sin(a) * v, { colors: [colors[i % colors.length]], size: rand(.28, .6) * big, ...(kind === 'flakes' ? { g: .5, life: rand(1.4, 2.3) } : {}) });
  }
}

// ---------- when someone skips the whole queue ----------
let sleigh = null, storm = 0;
function bigMoment() {
  if (FX.big === 'off' || LOOK.motion !== 'full' || quiet) return;
  const u = REM(), w = cv.width / u, h = cv.height / u;
  if (FX.big === 'sleigh') sleigh = { t: 0, long: 3.6, y: Math.min(h * .42, 11), cell: Math.min(w * .0235, h * .055, .42), next: 0, gift: .9 };
  if (FX.big === 'gifts') for (let i = 0; i < Math.round(w * 1.7); i++) after(i * 55, () => spark('gifts', rand(.6, w - .6), -1, rand(-2, 2), rand(2, 7), { size: rand(.55, 1.05), g: .9, vr: rand(-3, 3), life: rand(2.6, 3.5), floor: (h - rand(.5, 1.1)) * u }));
  if (FX.big === 'storm') storm = 3.6;
}
// A sleigh made of toy bricks. Each letter is one brick.
const SLEIGH = ['........RR....', '..G....RRRW...', '.SSS...WWWW...', '.SSSS..FFFF...', '.SSSSS.WWWW...', 'RSSSSS.RRRR.RR', 'RRSSSRRRRRRRRR', 'RRRRRRRRRRRRR.', '.RWRRWRRWRRR..', '..G....G...G..', 'GGGGGGGGGGGGGG'];
const DEER = [0, 1].map((i) => ['....D.D.D..', '....DD.DD..', '.....DDD...', '.....NNNN..', '.....NENNNO', 'W....NNNNN.', '.NNNNRRR...', '.NNNNNNN...', '.NNNNNN....', ...(i ? ['..DD..DD...', '..D.D.D.D..'] : ['.D.D..D.D..', 'D..D..D..D.'])]);
function toy(map, k) {
  const id = `toy ${map} ${k = Math.max(2, Math.round(k))} ${SKIN.show[0]} ${SKIN.front[0]}`; let p = pictures.get(id); if (p) return p;
  const C = { R: SKIN.show[0], G: SKIN.front[0], W: '#ffffff', S: '#8a5a33', F: '#f0bd92', N: '#8f5b34', D: '#573419', O: '#ff3b30', E: '#1a1008' }, has = (x, y) => (map[y]?.[x] ?? '.') !== '.';
  p = document.createElement('canvas'); p.width = map[0].length * k + 4; p.height = map.length * k + k; const g = p.getContext('2d'); g.translate(2, k * .6);
  g.fillStyle = 'rgba(12,20,38,.55)'; map.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') g.fillRect(x * k - 2, y * k - 2, k + 4, k + 4); })); // a dark edge, so it stands out on any stream
  map.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === '.') return; const c = C[ch]; g.fillStyle = c; g.fillRect(x * k, y * k, k, k); g.fillStyle = mix(c, '#000000', .2); g.fillRect(x * k, y * k + k * .82, k, k * .18); if (!has(x, y - 1)) { g.fillStyle = mix(c, '#ffffff', .35); g.fillRect(x * k, y * k, k, k * .18); g.fillRect(x * k + k * .22, y * k - k * .24, k * .56, k * .26); } }));
  pictures.set(id, p); return p;
}
function drawSleigh() {
  const s = sleigh, u = REM(), k = Math.max(2, Math.round(s.cell * u)), wide = 39 * k, x = -wide + (cv.width + wide * 1.1) * (s.t / s.long), y = s.y * u - 5 * k;
  const bob = (n3) => Math.sin(s.t * 7 - n3) * k * .55, team = [[27.5, 1.2], [15.5, .6]];
  cx.strokeStyle = '#3a2413'; cx.lineWidth = Math.max(2, k * .3); cx.beginPath(); cx.moveTo(x + 12.5 * k, y + 6 * k + bob(0)); for (const [at, d] of [...team].reverse()) cx.lineTo(x + (at + 6) * k, y + 5.9 * k + bob(d)); cx.stroke();
  cx.drawImage(toy(SLEIGH, k), x, y + bob(0)); const f = Math.floor(s.t * 7) % 2; team.forEach(([at, d], i) => cx.drawImage(toy(DEER[(f + i) % 2], k), x + at * k, y + bob(d) - k * 1.2)); s.x = x / u; s.at = (y + 8 * k) / u;
}

// ---------- all of it, on the one clock ----------
function clearEffects() { sparks.length = falling.length = 0; bulbs = sleigh = null; storm = 0; pictures.clear(); }
clock.steps.add((d) => {
  const u = REM(), pull = 38 * u; moveFalling(d);
  if (storm > 0) { storm -= d; const w = cv.width / u, h = cv.height / u; for (let i = Math.random() < d * 95 * w / 17 ? 1 : 0; i > 0; i--) spark(Math.random() < .3 ? 'flakes' : 'snow', -1, rand(-h * .35, h * .95), rand(15, 30), rand(2, 7), { size: rand(.16, .5), g: .03, life: 2.4, colors: [SNOW] }); }
  if (sleigh) { sleigh.t += d; if (sleigh.x !== undefined) { if (sleigh.t > sleigh.next) { sleigh.next = sleigh.t + .03; spark(Math.random() < .5 ? 'stars' : 'flakes', sleigh.x + rand(0, 3), sleigh.at + rand(-1, .6), rand(-3, 1), rand(-1.5, 2), { size: rand(.14, .34), g: .1, life: rand(.5, 1.2) }); } if (sleigh.t > sleigh.gift && sleigh.t < sleigh.long * .8) { sleigh.gift = sleigh.t + .3; spark('gifts', sleigh.x + 3, sleigh.at, rand(-1, 4), rand(-6, -2), { size: rand(.5, .8), g: .55, life: 2, vr: rand(-3, 3) }); } } if (sleigh.t > sleigh.long) sleigh = null; }
  for (let i = sparks.length - 1; i >= 0; i--) { const p = sparks[i]; p.life -= d; p.vy += pull * p.g * d; p.x += p.vx * d; p.y += p.vy * d; p.r += p.vr * d; if (p.floor && p.y > p.floor) { p.y = p.floor; p.vy *= -.42; p.vx *= .7; p.vr *= .5; if (Math.abs(p.vy) < 2 * u) p.vy = 0; } if (p.life <= 0) sparks.splice(i, 1); }
});
let dirty = false, lastPaint = -1e9;
clock.paints.add(() => {
  const busy = sparks.length || falling.length || sleigh;
  if (!ready()) return;
  if (!busy && !dirty && (!LIGHTS || clock.t - lastPaint < 70)) return; // lights alone need far fewer pictures a second
  lastPaint = clock.t; dirty = !!busy; cx.clearRect(0, 0, cv.width, cv.height); bx.clearRect(0, 0, bv.width, bv.height);
  drawFalling(); if (LIGHTS) drawLights(); if (sleigh) drawSleigh();
  for (const p of sparks) stamp(cx, picture(p.kind, p.s, p.c), p.x, p.y, p.r, Math.min(1, p.life * 3));
});
fitCanvas();
