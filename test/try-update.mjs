// Updates a real copy of the app from start to finish, with a pretend GitHub on this computer.
// node test/try-update.mjs "<folder of the installed app>" <zip of the newer version> <newer version>
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const [, , here, zipFile, next] = process.argv, zip = fs.readFileSync(zipFile), exe = path.resolve(here, 'Live Queue.exe'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-try-'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), base = 'http://127.0.0.1:3131', ping = () => fetch(`${base}/ping`, { signal: AbortSignal.timeout(2000) }).then((r) => r.json()).catch(() => null);
const act = (action, o = {}) => fetch(`${base}/do`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, ...o }) }).then((r) => r.json());
async function state() { const r = await fetch(`${base}/events`); let t = ''; for await (const p of r.body) { t += Buffer.from(p); if (t.includes('\n\n')) break; } return JSON.parse(/^data: (.*)$/m.exec(t)[1]); }
async function until(what, fn, seconds = 60) { const end = Date.now() + seconds * 1000; while (Date.now() < end) { const v = await fn().catch(() => null); if (v) { console.log(`ok: ${what}`); return v; } await wait(400); } throw new Error(`Did not happen: ${what}. Now: ${JSON.stringify(await ping())} ${fs.existsSync(path.join(data, 'log.txt')) ? fs.readFileSync(path.join(data, 'log.txt'), 'utf8') : ''} ${fs.readdirSync(here)}`); }
const shop = http.createServer((q, r) => (q.url === '/zip' ? r.end(zip) : r.end(JSON.stringify({ tag_name: `v${next}`, body: '* A test version', assets: [{ name: 'Live.Queue.app.zip', size: zip.length, digest: `sha256:${createHash('sha256').update(zip).digest('hex')}`, browser_download_url: `http://127.0.0.1:${shop.address().port}/zip` }] }))));
await new Promise((ok) => shop.listen(0, '127.0.0.1', ok));
const before = createHash('sha256').update(fs.readFileSync(exe)).digest('hex'), mine = path.join(here, 'my own file.txt'); fs.writeFileSync(mine, 'keep me');
const app = spawn(exe, [], { cwd: here, env: { ...process.env, QUEUE_DATA: data, QUEUE_UPDATE_FEED: `http://127.0.0.1:${shop.address().port}/` }, stdio: 'inherit' }); let ended = false; app.on('exit', () => { ended = true; });
try {
  const old = await until('the app opened its window', async () => { const p = await ping(); return p?.control > 0 && p; }); console.log(`   version ${old.release}`);
  await act('add', { name: 'Still here after the update' }); await act('settings', { settings: { colors: { title: '#123456' } } });
  await until('it found the new version by itself', async () => (await state()).update.state === 'ready', 20); if (process.env.TRY_PAUSE) await wait(+process.env.TRY_PAUSE);
  await act('update');
  await until(`it runs version ${next}`, async () => (await ping())?.release === next); await until('the same window is connected again', async () => (await ping())?.control > 0, 30);
  const s = await state(); if (s.queue[0]?.roblox !== 'Still here after the update' || s.settings.colors.title !== '#123456') throw new Error('The list or the settings were lost.'); console.log('ok: the list and the settings were kept');
  if (createHash('sha256').update(fs.readFileSync(exe)).digest('hex') === before) throw new Error('The starter was not replaced.'); console.log('ok: the starter was replaced');
  await until('the old program ended', async () => ended, 20); await until('the old files were cleaned up', async () => !fs.readdirSync(here).some((f) => /^(old-version|update-files)/.test(f)), 30);
  if (fs.readFileSync(mine, 'utf8') !== 'keep me') throw new Error('A file of the user was changed.'); console.log('ok: other files in the folder were left alone');
  await wait(3000); if (process.platform === 'win32') spawnSync('taskkill', ['/f', '/im', 'msedge.exe', '/t']); else spawnSync('pkill', ['-f', '--', `--user-data-dir=${data}`]);
  await until('closing the window closes the app', async () => !(await ping()), 60); console.log('The update works.');
} finally { shop.close(); }
process.exit(0);
