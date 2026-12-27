// Opens every stream graphic from scratch in a real browser, the way LIVE Studio does, with every effect switched on,
// and checks that all pieces are in place, everything keeps moving, and nothing goes wrong.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { CHOICES } from '../src/queue.mjs';
const PORT = 3141, base = `http://127.0.0.1:${PORT}`, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-stream-')), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const places = [process.env.CHROME, ...['ProgramFiles(x86)', 'ProgramFiles'].map((k) => process.env[k] && path.join(process.env[k], 'Microsoft', 'Edge', 'Application', 'msedge.exe')), '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
const browser = places.find((p) => p && fs.existsSync(p)); if (!browser) throw new Error('No browser found. Set CHROME to one.');
if (await fetch(`${base}/ping`).then(() => true).catch(() => false)) throw new Error(`Something else is using port ${PORT}.`);
const server = spawn(process.execPath, ['src/server.mjs'], { env: { ...process.env, QUEUE_PORT: PORT, QUEUE_DATA: path.join(tmp, 'data'), QUEUE_NO_BROWSER: '1' }, stdio: 'ignore' });
const view = spawn(browser, ['--headless=new', '--no-sandbox', '--remote-debugging-port=9444', `--user-data-dir=${path.join(tmp, 'browser')}`, '--no-first-run', '--window-size=1200,900', 'about:blank'], { stdio: 'ignore' });
const act = async (action, o = {}) => { const r = await fetch(`${base}/do`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, ...o }) }).then((x) => x.json()); if (r.error) throw new Error(r.error); };
async function open(url) { // one page, talked to over the browser's own debugging line
  const t = await fetch(`http://127.0.0.1:9444/json/new?${encodeURIComponent(url)}`, { method: 'PUT' }).then((r) => r.json()), ws = new WebSocket(t.webSocketDebuggerUrl), waiting = new Map(), problems = []; let id = 0;
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { waiting.get(m.id)?.(m); waiting.delete(m.id); } if (m.method === 'Runtime.exceptionThrown') problems.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') problems.push(m.params.args.map((a) => a.description ?? a.value).join(' ')); };
  const send = (method, params = {}) => new Promise((ok) => { waiting.set(++id, ok); ws.send(JSON.stringify({ id, method, params })); }); await send('Runtime.enable');
  return { problems, run: async (code) => { const r = await send('Runtime.evaluate', { expression: code, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description); return r.result.result.value; }, close: async () => { ws.close(); await fetch(`http://127.0.0.1:9444/json/close/${t.id}`); } };
}
const LOOK = `(()=>{const all=[...document.querySelectorAll('.brick')],r=all.map(b=>b.getBoundingClientRect());return{bricks:all.length,placed:all.filter(b=>b.style.transform).length,spots:new Set(r.map(b=>Math.round(b.x)+','+Math.round(b.y))).size,t:clock.t}})()`;
async function good(p, what, on = (c) => c) { // in place, not on top of each other, and still moving
  let a; for (let i = 0; i < 40; i++) { a = await p.run(on(LOOK)).catch(() => ({})); if (a.bricks > 2 && a.placed === a.bricks && a.spots === a.bricks && a.t > 1500) break; await wait(150); } await wait(200); const b = await p.run(on('clock.t'));
  if (!(a.bricks > 2 && a.placed === a.bricks && a.spots === a.bricks)) throw new Error(`${what}: pieces are not in place ${JSON.stringify(a)} ${p.problems.join('\n')}`); if (!(b > a.t)) throw new Error(`${what}: nothing moves any more`); if (p.problems.length) throw new Error(`${what}: ${p.problems.join('\n')}`);
}
let count = 0;
try {
  for (let i = 0; ; i++) { if (await fetch(`${base}/ping`).then(() => fetch('http://127.0.0.1:9444/json/version')).then(() => true).catch(() => false)) break; if (i > 60) throw new Error('The app or the browser did not start.'); await wait(300); }
  for (let i = 0; i < 7; i++) await act('practiceJoin'); await act('practiceGift', { coins: 99 }); await act('next');
  const pages = ['/overlay', '/banner?slim', '/banner'], sets = [{}];
  for (const k of ['fall', 'trim', 'lights', 'burst', 'big']) for (const v of CHOICES[k]) sets.push({ [k]: v });
  const began = Date.now(); for (const [i, s] of sets.entries()) {
    const fx = { fall: 'snow', trim: 'both', lights: 'twinkle', burst: 'flakes', big: 'sleigh', ...s }, look = { shape: CHOICES.shape[i % 3], motion: i % 7 === 5 ? CHOICES.motion[1 + i % 2] : 'full', titleFont: CHOICES.titleFont[i % 8], listFont: CHOICES.listFont[i % 7] };
    await act('settings', { settings: { reset: 'fx' } }); await act('settings', { settings: { fx, look } });
    await Promise.all(pages.map(async (u) => { const p = await open(base + u); await good(p, `${u} ${JSON.stringify({ ...fx, ...look })}`); await p.close(); count++; }));
    if (i % 6 === 5) console.log(`${count} opened, ${Math.round((Date.now() - began) / 1000)} seconds`);
  }
  await act('settings', { settings: { fx: { fall: 'snow', trim: 'both', big: 'sleigh' }, look: { shape: 'brick', motion: 'full' } } });
  for (const u of pages) { // a page that lives through a whole stream: skips, stop, open again, a new look
    const p = await open(base + u); await good(p, u); await act('practiceJoin'); await act('practiceGift', { coins: 1000 }); await wait(1200); await good(p, `${u} after a skip`);
    for (const big of ['gifts', 'storm']) { await act('settings', { settings: { fx: { big } } }); await wait(500); await act('practiceJoin'); await act('practiceGift', { coins: 1000 }); await wait(900); await good(p, `${u} after ${big}`); }
    await act('status', { status: 'done' }); await wait(1800); const d = await p.run(LOOK); if (d.placed !== d.bricks || !d.bricks) throw new Error(`${u}: the stop sign is not in place`); await act('status', { status: 'open' }); await wait(1500); await good(p, `${u} opened again`);
    await act('settings', { settings: { fx: { fall: 'stars', trim: 'lights', big: 'sleigh' } } }); await wait(600); await good(p, `${u} with a new look`); await p.close(); count++;
  }
  for (const u of pages) { // LIVE Studio can open a page before it has a size
    const p = await open(`${base}/`); await wait(400); await p.run(`(()=>{const f=document.createElement('iframe');f.id='late';f.src='${u}';f.style.cssText='position:fixed;left:0;top:0;width:0;height:0;border:0';document.body.append(f)})()`); await wait(1500); await p.run(`document.getElementById('late').style.cssText='position:fixed;left:0;top:0;width:560px;height:840px;border:0'`);
    await good(p, `${u} without a size at first`, (c) => `document.getElementById('late').contentWindow.eval(${JSON.stringify(c)})`); await p.close(); count++;
  }
  console.log(`All good: ${count} graphics opened, every piece in place.`);
} catch (e) { console.error(`PROBLEM ${e.message}`); process.exitCode = 1; } finally { server.kill(); view.kill(); }
setTimeout(() => process.exit(), 300);
