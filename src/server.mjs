// Live Queue: a viewer queue for TikTok LIVE. Runs only on this computer.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { Queue } from './queue.mjs';
import { TikTok } from './tiktok.mjs';
import { Updater, RESTART, PAGE, REPO } from './update.mjs';

const VERSION = 5;
const APP = process.env.QUEUE_APP === '1'; // started by the Windows app
const HERE = path.dirname(fileURLToPath(import.meta.url));
const RELEASE = typeof __RELEASE__ === 'string' ? __RELEASE__ : JSON.parse(fs.readFileSync(path.join(HERE, '..', 'package.json'), 'utf8')).version; // the build fills this in
const PUBLIC = [path.join(HERE, 'public'), path.join(HERE, '..', 'public')].find((p) => fs.existsSync(p));
// Your list lives in your Windows user folder, so replacing the app folder never loses it.
const BESIDE = path.join(HERE, '..', 'saved');
const DATA = process.env.QUEUE_DATA || (process.platform === 'win32' && process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'TikTok Roblox Queue') : path.join(os.homedir(), '.tiktok-roblox-queue'));
const PORT = Number(process.env.QUEUE_PORT || 3131);
const URL_BASE = `http://localhost:${PORT}`;
// TikTok LIVE Studio refuses links that start with localhost or 127.0.0.1. localtest.me is a public name that
// always points back to your own computer, so LIVE Studio accepts it. Only the overlay is served under it.
const STUDIO_HOST = `localtest.me:${PORT}`;
const STUDIO_PATHS = new Set(['/overlay', '/banner', '/events', '/base.css', '/brick.css', '/brick.js', '/effects.js', '/sizes.js', '/logo', ...fs.readdirSync(PUBLIC).filter((f) => f.endsWith('.woff2')).map((f) => `/${f}`)]);
const FILE = path.join(DATA, 'queue.json'), KEYFILE = path.join(DATA, 'key.txt');

fs.mkdirSync(DATA, { recursive: true });
if (!process.env.QUEUE_DATA && !fs.existsSync(FILE)) for (const f of ['queue.json', 'key.txt']) try { fs.copyFileSync(path.join(BESIDE, f), path.join(DATA, f)); } catch {}
let saved = null;
try { saved = JSON.parse(fs.readFileSync(FILE, 'utf8')); }
catch (e) { if (e.code !== 'ENOENT') { try { fs.renameSync(FILE, FILE + '.broken'); } catch {} } }
let key = ''; try { key = fs.readFileSync(KEYFILE, 'utf8').trim(); } catch {}

const clients = new Set();
const send = (res, event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
const everything = () => ({ version: VERSION, release: RELEASE, app: APP, ...queue.view(), tiktok: tiktok.status, hasKey: !!key, update: updater.view(), releasePage: PAGE,
  links: { studio: `http://${STUDIO_HOST}`, backup: `http://127.0.0.1:${PORT}`, obs: URL_BASE } });
let pushTimer, saveTimer;
const push = () => { pushTimer ??= setTimeout(() => { pushTimer = null; const d = everything(); for (const c of clients) send(c, 'state', d); }, 60); };
function saveNow() {
  clearTimeout(saveTimer); saveTimer = null;
  queue.s.savedAt = Date.now();
  try { fs.writeFileSync(FILE + '.tmp', JSON.stringify(queue.s)); fs.renameSync(FILE + '.tmp', FILE); }
  catch (e) { console.error('Could not save the queue:', e.message); }
}
const changed = () => { push(); saveTimer ??= setTimeout(saveNow, 400); };

const queue = new Queue(saved, changed, (skip) => { for (const c of clients) send(c, 'skip', skip); });
const tiktok = new TikTok({ onChat: (m) => queue.chat(m), onGift: (g) => queue.gift(g), onStatus: push });

const updater = new Updater({ release: RELEASE, folder: APP ? path.dirname(HERE) : null, feed: process.env.QUEUE_UPDATE_FEED, onChange: push,
  onReady: () => setTimeout(() => { saveNow(); process.exit(RESTART); }, 900) }); // the starter sees this number, swaps the files and opens the app again
const lookForUpdates = () => { if (queue.s.settings.updates) updater.check(); };
setTimeout(lookForUpdates, 1500).unref(); setInterval(lookForUpdates, 6 * 3600e3).unref();

let practiceNo = 0;
const PRACTICE = ['BuilderMia', 'NoobSlayer22', 'xSkyWolfx', 'PixelTom', 'LunaBlox', 'TurboDino', 'IceQueen_7', 'JumpyFrog'];
const actions = {
  connect: ({ username }) => {
    queue.setSettings({ username });
    if (!queue.s.settings.username) return { error: 'Type your TikTok username first.' };
    tiktok.start(queue.s.settings.username, key);
  },
  disconnect: () => tiktok.stop(),
  next: () => queue.next(), finish: () => queue.finish(), putBack: () => queue.putBack(),
  playNow: ({ id }) => queue.playNow(id), toFront: ({ id }) => queue.toFront(id),
  remove: ({ id }) => queue.remove(id), block: ({ id }) => queue.block(id), unblock: ({ id }) => queue.unblock(id),
  rename: ({ id, name }) => queue.rename(id, name), add: ({ name }) => queue.addByHand(name),
  status: ({ status }) => queue.setStatus(status), reset: () => queue.reset(), clearGifts: () => queue.clearGifts(),
  settings: ({ settings }) => queue.setSettings(settings),
  key: ({ value }) => {
    key = String(value ?? '').trim();
    if (key) fs.writeFileSync(KEYFILE, key, { mode: 0o600 }); else fs.rmSync(KEYFILE, { force: true });
    if (tiktok.status.state !== 'off') tiktok.start(queue.s.settings.username, key);
  },
  update: () => {
    if (tiktok.status.state === 'live') return { error: 'You are live. Update when your live is over.' };
    updater.install();
  },
  refresh: () => { let pages = 0; for (const c of clients) if (!c.control) { send(c, 'refresh', {}); pages++; } return { ok: true, pages }; }, // every open stream graphic loads again
  checkUpdate: async () => { const r = await updater.check(); return { state: r.state, latest: r.latest, error: r.error }; },
  removeLogo: () => { queue.s.settings.logo = null; fs.rmSync(LOGO, { force: true }); changed(); },
  openLink: ({ url }) => { // the app opens outside links in your normal browser, and only these sites
    const u = new URL(url); if (u.protocol !== 'https:' || !(['www.roblox.com', 'www.eulerstream.com'].includes(u.hostname) || (u.hostname === 'github.com' && u.pathname.startsWith(`/${REPO}/`)))) return { error: 'That link cannot be opened from here.' };
    openInBrowser(u.href);
  },
  practiceJoin: () => {
    const n = practiceNo++, name = PRACTICE[n % PRACTICE.length] + (n >= PRACTICE.length ? n : '');
    const text = queue.s.settings.entryType === 'game' ? `!join ${name}'s Tycoon` : `!join ${name}`;
    queue.chat({ user: { id: `practice:${n}`, uniqueId: name.toLowerCase(), nickname: name }, text, practice: true });
  },
  practiceGift: ({ coins }) => {
    const e = queue.s.entries.filter((x) => x.practice && !x.vip).at(-1); // never touches real viewers
    if (!e) return { error: 'Press Viewer joins first.' };
    queue.gift({ user: { id: e.id, uniqueId: e.tiktok, nickname: e.nickname }, giftId: 'practice', giftName: 'a practice gift', coinsEach: Math.max(1, Math.min(100000, Number(coins) || 1)), count: 1, practice: true });
  },
};

const LOGO = path.join(DATA, 'logo'), PICTURES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const TYPES = { '.png': 'image/png', '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.woff2': 'font/woff2' };
const PAGES = { '/': 'control.html', '/overlay': 'overlay.html', '/banner': 'banner.html' };
const HOSTS = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`]);

const server = http.createServer((req, res) => {
  const reply = (code, body, type = 'application/json') => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); res.end(body); };
  // Only pages served by this app may talk to it. Other websites open in your browser cannot.
  const { pathname } = new URL(req.url, URL_BASE);
  const forStudio = req.headers.host === STUDIO_HOST && req.method === 'GET' && STUDIO_PATHS.has(pathname);
  if (!HOSTS.has(req.headers.host) && !forStudio) return reply(403, '{"error":"Not allowed"}');
  if (req.method === 'GET' && pathname === '/ping') return reply(200, JSON.stringify({ app: 'tiktok-roblox-queue', version: VERSION, release: RELEASE, live: tiktok.status.state === 'live', control: [...clients].filter((c) => c.control).length }));
  if (pathname === '/favicon.ico') { res.writeHead(204); return res.end(); }
  if (req.method === 'GET' && pathname === '/events') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
    res.control = req.url.includes('page=control'); clients.add(res); send(res, 'state', everything());
    req.on('close', () => clients.delete(res));
    return;
  }
  if (req.method === 'GET' && pathname === '/logo') {
    const l = queue.s.settings.logo;
    try { return reply(200, fs.readFileSync(LOGO), PICTURES.has(l?.type) ? l.type : 'image/png'); } catch { return reply(404, 'No picture', 'text/plain'); }
  }
  if (req.method === 'POST' && pathname === '/logo') {
    const o = req.headers.origin, type = req.headers['content-type'];
    if (o && !HOSTS.has(o.replace(/^http:\/\//, ''))) return reply(403, '{"error":"Not allowed"}');
    if (!PICTURES.has(type)) return reply(415, '{"error":"Use a PNG, JPG, WEBP or GIF picture."}');
    const parts = []; let size = 0, big = false;
    req.on('data', (d) => { size += d.length; if (size > 5e6) big = true; else parts.push(d); });
    req.on('end', () => {
      if (big) return reply(413, '{"error":"That picture is over 5 MB. Use a smaller one."}');
      fs.writeFileSync(LOGO, Buffer.concat(parts)); queue.s.settings.logo = { type, v: Date.now() }; changed(); reply(200, '{"ok":true}');
    });
    return;
  }
  if (req.method === 'POST' && pathname === '/do') {
    const o = req.headers.origin;
    if (o && !HOSTS.has(o.replace(/^http:\/\//, ''))) return reply(403, '{"error":"Not allowed"}');
    if (!/^application\/json/.test(req.headers['content-type'] ?? '')) return reply(415, '{"error":"JSON only"}');
    let body = '';
    req.on('data', (d) => { body += d; if (body.length > 60000) req.destroy(); });
    req.on('end', async () => {
      try {
        const p = JSON.parse(body);
        if (!Object.hasOwn(actions, p.action)) return reply(400, '{"error":"Unknown button"}');
        const r = await actions[p.action](p);
        push();
        reply(200, JSON.stringify(r && typeof r === 'object' ? r : { ok: true }));
      } catch (e) { console.error(e); reply(400, '{"error":"That did not work. Try again."}'); }
    });
    return;
  }
  const file = PAGES[pathname] ?? path.basename(pathname);
  const full = path.join(PUBLIC, file);
  if (req.method !== 'GET' || !TYPES[path.extname(file)] || !fs.existsSync(full)) return reply(404, 'Not found', 'text/plain');
  reply(200, fs.readFileSync(full), TYPES[path.extname(file)]);
});
setInterval(() => { for (const c of clients) c.write(': still here\n\n'); }, 20000).unref();

function openBrowser() { if (!APP) openInBrowser(URL_BASE); }
function openInBrowser(url) {
  if (process.env.QUEUE_NO_BROWSER) return;
  const [cmd, args] = process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  const p = spawn(cmd, args, { stdio: 'ignore', detached: true }); p.on('error', () => {}); p.unref();
}
// If an older version is still open, copy its list, wait for it to be closed, then take over.
async function readOther() {
  const res = await fetch(`${URL_BASE}/events`, { signal: AbortSignal.timeout(1500) });
  let text = '';
  for await (const part of res.body) { text += Buffer.from(part).toString('utf8'); if (text.includes('\n\n')) break; }
  return JSON.parse(/^data: (.*)$/m.exec(text)[1]);
}
function takeList(v) {
  const entry = (e, i) => ({ id: e.id, tiktok: e.tiktok, nickname: e.nickname, roblox: e.roblox, said: e.said, coins: e.coins, joinedAt: e.joinedAt, practice: e.practice, seq: i + 1, skipSeq: i + 1, front: 0 });
  const names = {}; for (const e of [...v.history, ...v.queue]) if (e.roblox && !e.practice && !String(e.id).startsWith('manual')) names[`${v.settings.entryType}:${e.id}`] = e.roblox;
  // The old page sends its list already in order, so keep exactly that order.
  const up = (e, i) => e && { ...entry(e, i), spent: e.skipper ? e.coins : 0, bonus: 0, used: 0, skipped: 0, pinned: !!e.front, vip: false };
  queue.load({ v: 2, status: v.open ? 'open' : 'paused', entries: v.queue.map(up), current: up(v.current, 0), history: v.history.map(up),
    credits: Object.fromEntries(v.waitingGifts.map((g) => [g.id, { coins: g.coins, spots: 0, tiktok: g.tiktok, nickname: g.nickname }])),
    blocked: Object.fromEntries(v.blocked.map((b) => [b.id, b.name])), names: { ...queue.s.names, ...names }, log: v.log, seen: queue.s.seen, streaks: {},
    seq: v.queue.length + 10, savedAt: Date.now(), settings: v.settings });
  saveNow();
}
let told = false, reload = false;
server.on('error', async (e) => {
  if (e.code !== 'EADDRINUSE') { console.error(e.message); process.exit(1); }
  const other = await fetch(`${URL_BASE}/ping`, { signal: AbortSignal.timeout(1500) }).then((r) => r.json()).catch(() => null);
  if (other?.app === 'tiktok-roblox-queue' && other.release === RELEASE && !told) {
    console.log('The queue is already running. Opening it in your browser.'); openBrowser(); return setTimeout(() => process.exit(0), 1500);
  }
  if (other?.app === 'tiktok-roblox-queue') {
    if (other.version >= 2) reload = true; // it saves its list in the same place, so read it once it has closed
    else try { takeList(await readOther()); } catch (x) { console.error('Could not copy the list yet:', x.message); }
    if (!told) { told = true; console.log(`\n  An older version of the queue is still open. Your list comes along.\n\n  Now close the OTHER window. This one takes over by itself.\n`); }
  } else if (!told) { console.error(`Another program is using port ${PORT}. Close it and try again.`); process.exit(1); }
  setTimeout(start, 700);
});
server.on('listening', () => {
  if (reload) try { queue.load(JSON.parse(fs.readFileSync(FILE, 'utf8'))); } catch {}
  console.log(`\n  Your queue is running.\n\n  Control page:  ${URL_BASE}\n\n  Keep this window open while you are live. Close it to stop.\n`);
  if (told && queue.s.settings.username) tiktok.start(queue.s.settings.username, key);
  openBrowser();
});
const start = () => server.listen(PORT, '127.0.0.1');
start();
if (APP) { // when the app window closes or stops, this ends too, after saving
  const end = () => { if (server.listening) saveNow(); process.exit(0); };
  process.stdin.on('end', end); process.stdin.on('close', end); process.stdin.on('error', end); process.stdin.resume();
}
// A single bad message from TikTok must never end the stream queue.
process.on('uncaughtException', (e) => console.error('Problem:', e?.message ?? e));
process.on('unhandledRejection', (e) => console.error('Problem:', e?.message ?? e));
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { if (server.listening) saveNow(); process.exit(0); });
